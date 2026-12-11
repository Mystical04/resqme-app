import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { contactAlertText, type ContactAlertStatus } from "./contactAlertText";
import { normalizePhone } from "./phone";

/*
 * Tells a victim's emergency contacts who are on ResQMe about their SOS, wherever they are
 * (the map only covers nearby alerts). Built to stay cheap as the app grows:
 * - Fan-out runs in a scheduled function, so sending an SOS never waits on (or fails because of) it.
 * - Every read is an indexed lookup with a fixed cap; nothing scans a whole table.
 * - Each recipient's live query reads only their own few rows; rows change only on a real status
 *   change (not on location heartbeats), so subscriptions rarely re-run.
 * - Push goes out in batches of 100 per request; tokens Expo reports as dead are deleted.
 * - Old rows are removed by a daily cron in batches.
 */

const MAX_CONTACTS = 50;          // emergency contacts read per SOS
const MAX_RECIPIENTS = 50;        // ResQMe accounts notified per SOS
const MAX_DEVICES_PER_USER = 5;
const PUSH_BATCH = 100;           // Expo's limit per request
const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const ENDED_VISIBLE_MS = 60 * 60 * 1000;       // resolved / cancelled cards stay for 1 hour
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;       // rows deleted after 7 days
const CLEANUP_BATCH = 500;

function displayName(u: Doc<"users"> | null) {
  return !u?.name || u.name === "Unknown" ? (u?.email?.split("@")[0] ?? "Your contact") : u.name;
}

async function currentUser(ctx: QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  return await ctx.db
    .query("users")
    .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();
}

// The status contacts see, derived from the alert and its responders (single source of truth)
async function deriveStatus(ctx: QueryCtx, alert: Doc<"alerts">): Promise<ContactAlertStatus> {
  if (alert.status === "resolved") return "resolved";
  if (alert.status === "cancelled") return "cancelled";
  const responses = await ctx.db
    .query("alertResponses")
    .withIndex("by_alertId", (q) => q.eq("alertId", alert._id))
    .take(50);
  if (responses.some((r) => r.status === "arrived")) return "responder_arrived";
  if (responses.some((r) => r.status === "accepted")) return "responder_on_way";
  return "active";
}

// Schedules one push per device of each recipient (skips users who turned notifications off)
export async function queuePush(
  ctx: MutationCtx,
  recipientIds: Id<"users">[],
  text: { title: string; body: string; kind?: "sos" }, // kind "sos": tapping opens the Alerts tab
) {
  const messages: { to: string; title: string; body: string; kind?: "sos" }[] = [];
  for (const userId of recipientIds) {
    const settings = await ctx.db
      .query("userSettings")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .unique();
    if (settings?.appNotificationsEnabled === false) continue;
    const devices = await ctx.db
      .query("userDevices")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .take(MAX_DEVICES_PER_USER);
    for (const d of devices) messages.push({ to: d.pushToken, ...text });
  }
  if (messages.length > 0) {
    await ctx.scheduler.runAfter(0, internal.contactAlerts.sendPush, { messages });
  }
}

/** Called (scheduled) right after an SOS is created. */
export const fanOut = internalMutation({
  args: { alertId: v.id("alerts") },
  handler: async (ctx, args) => {
    const alert = await ctx.db.get(args.alertId);
    if (!alert) return;
    const status = await deriveStatus(ctx, alert);
    if (status === "resolved" || status === "cancelled") return; // ended before we got here

    const contacts = await ctx.db
      .query("emergencyContacts")
      .withIndex("by_userId", (q) => q.eq("userId", alert.victimId))
      .take(MAX_CONTACTS);
    const phones = new Set(contacts.map((c) => normalizePhone(c.phoneNumber)).filter((p): p is string => !!p));

    const recipients = new Set<Id<"users">>();
    for (const phone of phones) {
      const profiles = await ctx.db
        .query("userProfiles")
        .withIndex("by_normalizedPhone", (q) => q.eq("normalizedPhone", phone))
        .take(5);
      for (const p of profiles) if (p.userId !== alert.victimId) recipients.add(p.userId);
      if (recipients.size >= MAX_RECIPIENTS) break;
    }
    if (recipients.size === 0) return;

    const row = {
      alertId:    alert._id,
      victimName: displayName(await ctx.db.get(alert.victimId)),
      type:       alert.type,
      category:   alert.category,
      status,
      updatedAt:  Date.now(),
    };
    const recipientIds = [...recipients].slice(0, MAX_RECIPIENTS);
    for (const recipientId of recipientIds) {
      await ctx.db.insert("contactAlerts", { recipientId, ...row });
    }
    await queuePush(ctx, recipientIds, contactAlertText(row));
  },
});

/** Scheduled after anything that may change an alert's status. Idempotent. */
export const syncStatus = internalMutation({
  args: { alertId: v.id("alerts") },
  handler: async (ctx, args) => {
    const alert = await ctx.db.get(args.alertId);
    if (!alert) return;
    const rows = await ctx.db
      .query("contactAlerts")
      .withIndex("by_alertId", (q) => q.eq("alertId", args.alertId))
      .take(MAX_RECIPIENTS);
    if (rows.length === 0) return;

    const status = await deriveStatus(ctx, alert);
    const changed = rows.filter((r) => r.status !== status);
    if (changed.length === 0) return;

    const now = Date.now();
    for (const r of changed) await ctx.db.patch(r._id, { status, updatedAt: now });
    // A responder dropping out (back to "active") updates the card silently
    if (status !== "active") {
      await queuePush(ctx, changed.map((r) => r.recipientId), contactAlertText({ ...changed[0], status }));
    }
  },
});

export const sendPush = internalAction({
  args: {
    messages: v.array(v.object({
      to: v.string(), title: v.string(), body: v.string(), kind: v.optional(v.literal("sos")),
    })),
  },
  handler: async (ctx, args) => {
    const dead: string[] = [];
    for (let i = 0; i < args.messages.length; i += PUSH_BATCH) {
      const batch = args.messages.slice(i, i + PUSH_BATCH);
      try {
        const res = await fetch(EXPO_PUSH_URL, {
          method: "POST",
          headers: { Accept: "application/json", "Content-Type": "application/json" },
          body: JSON.stringify(
            batch.map(({ kind, ...m }) => ({
              ...m,
              sound: "default",
              priority: "high",
              channelId: "contact_alerts",
              data: { kind: kind ?? "contact_alert" },
            })),
          ),
        });
        const json = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
        json.data?.forEach((ticket, j) => {
          if (ticket.details?.error === "DeviceNotRegistered") dead.push(batch[j].to);
        });
      } catch (err) {
        console.error("Contact alert push batch failed", err);
      }
    }
    if (dead.length > 0) {
      await ctx.runMutation(internal.contactAlerts.removeDevices, { pushTokens: dead });
    }
  },
});

export const removeDevices = internalMutation({
  args: { pushTokens: v.array(v.string()) },
  handler: async (ctx, args) => {
    for (const pushToken of args.pushTokens) {
      const devices = await ctx.db
        .query("userDevices")
        .withIndex("by_pushToken", (q) => q.eq("pushToken", pushToken))
        .take(5);
      for (const d of devices) await ctx.db.delete(d._id);
    }
  },
});

/** The signed-in user's contacts' SOS: ongoing ones, plus ended ones for an hour. */
export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    if (!user) return [];
    const rows = await ctx.db
      .query("contactAlerts")
      .withIndex("by_recipientId_and_updatedAt", (q) => q.eq("recipientId", user._id))
      .order("desc")
      .take(10);
    const endedCutoff = Date.now() - ENDED_VISIBLE_MS;
    return rows
      .filter((r) => !(r.status === "resolved" || r.status === "cancelled") || r.updatedAt >= endedCutoff)
      .map((r) => ({
        _id:        r._id,
        victimName: r.victimName,
        type:       r.type,
        category:   r.category,
        status:     r.status,
        updatedAt:  r.updatedAt,
      }));
  },
});

/** Live location + phone, fetched on demand (not subscribed) so heartbeats cost nothing. */
export const getDetails = query({
  args: { id: v.id("contactAlerts") },
  handler: async (ctx, args) => {
    const user = await currentUser(ctx);
    const row = await ctx.db.get(args.id);
    if (!user || !row || row.recipientId !== user._id) return null;
    const alert = await ctx.db.get(row.alertId);
    if (!alert) return null;
    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", alert.victimId))
      .unique();
    return {
      latitude:     alert.latitude,
      longitude:    alert.longitude,
      locationNote: alert.locationNote ?? null,
      victimPhone:  profile?.phoneNumber ?? null,
    };
  },
});

export const dismiss = mutation({
  args: { id: v.id("contactAlerts") },
  handler: async (ctx, args) => {
    const user = await currentUser(ctx);
    const row = await ctx.db.get(args.id);
    if (user && row && row.recipientId === user._id) await ctx.db.delete(row._id);
  },
});

/** Daily: delete rows older than 7 days, in batches. */
export const cleanup = internalMutation({
  args: {},
  handler: async (ctx) => {
    const old = await ctx.db
      .query("contactAlerts")
      .withIndex("by_updatedAt", (q) => q.lt("updatedAt", Date.now() - KEEP_MS))
      .take(CLEANUP_BATCH);
    for (const r of old) await ctx.db.delete(r._id);
    if (old.length === CLEANUP_BATCH) {
      await ctx.scheduler.runAfter(0, internal.contactAlerts.cleanup, {});
    }
  },
});
