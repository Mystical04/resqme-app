import { internal } from "./_generated/api";
import { mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { normalizePhone } from "./phone";
import { missingProfileFields } from "./profileCompletion";
import { MIN_RESPONDER_AGE, ageFromDob } from "./age";

// Manual SOS in SPAM_WINDOW_MS: the 3rd warns and goes to contacts only, the 5th locks the app
// for SPAM_LOCK_MS, and a second lock within SPAM_REPEAT_MS blocks the account.
const SPAM_WINDOW_MS = 10 * 60 * 1000;
const SPAM_LIMIT = 3;
const SPAM_LOCK_LIMIT = 5;
const SPAM_LOCK_MS = 5 * 60 * 1000;
const SPAM_REPEAT_MS = 24 * 60 * 60 * 1000;

export async function getUserPhone(ctx: QueryCtx, userId: Id<"users">) {
  const profile = await ctx.db
    .query("userProfiles")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .unique();
  return normalizePhone(profile?.phoneNumber);
}

async function assertOwnsCommunities(
  ctx: MutationCtx,
  userId: Id<"users">,
  communityIds: Id<"communities">[],
) {
  for (const id of communityIds) {
    const community = await ctx.db.get(id);
    if (!community || community.userId !== userId) throw new Error("Not authorized.");
  }
}

// Who may see a restricted alert, or null if it is public.
// - My Contacts: anyone whose profile phone matches one of the victim's emergency contacts.
// - Communities: only members who accepted the community invite.
// - Suspected spam: never public; always limited to contacts (plus any chosen communities).
type Audience = { phones: Set<string>; userIds: Set<Id<"users">> };

export async function getAlertAudience(
  ctx: QueryCtx,
  alert: Doc<"alerts">,
): Promise<Audience | null> {
  const communityIds = alert.shareWithCommunityIds ?? [];
  const shareWithContacts = alert.shareWithContacts || alert.suspectedSpam;
  if (!shareWithContacts && communityIds.length === 0) return null;

  const audience: Audience = { phones: new Set(), userIds: new Set() };

  if (shareWithContacts) {
    const contacts = await ctx.db
      .query("emergencyContacts")
      .withIndex("by_userId", (q) => q.eq("userId", alert.victimId))
      .take(50);
    for (const c of contacts) {
      const p = normalizePhone(c.phoneNumber);
      if (p) audience.phones.add(p);
    }
  }

  for (const id of communityIds) {
    const community = await ctx.db.get(id);
    if (community?.userId !== alert.victimId) continue;
    const invites = await ctx.db
      .query("communityInvites")
      .withIndex("by_communityId", (q) => q.eq("communityId", id))
      .take(100);
    for (const inv of invites) {
      if (inv.status === "accepted") audience.userIds.add(inv.inviteeId);
    }
  }
  return audience;
}

export function inAudience(audience: Audience, userId: Id<"users">, phone: string | undefined) {
  return audience.userIds.has(userId) || (!!phone && audience.phones.has(phone));
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export const getById = query({
  args: { id: v.id("alerts") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

export const listActive = query({
  args: {},
  handler: async (ctx) => {
    const alerts = await ctx.db
      .query("alerts")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .order("desc")
      .take(50);

    const identity = await ctx.auth.getUserIdentity();
    const viewer = identity
      ? await ctx.db
          .query("users")
          .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
          .unique()
      : null;
    const viewerPhone = viewer ? await getUserPhone(ctx, viewer._id) : undefined;

    const visible: Doc<"alerts">[] = [];
    for (const alert of alerts) {
      if (alert.victimId === viewer?._id) { visible.push(alert); continue; }
      const audience = await getAlertAudience(ctx, alert);
      if (!audience || (viewer && inAudience(audience, viewer._id, viewerPhone))) visible.push(alert);
    }

    return await Promise.all(
      visible.map(async (alert) => {
        const victim = await ctx.db.get(alert.victimId);
        const rawName = victim?.name;
        const victimName = (!rawName || rawName === "Unknown")
          ? (victim?.email?.split("@")[0] ?? "Unknown")
          : rawName;
        const responses = await ctx.db
          .query("alertResponses")
          .withIndex("by_alertId", (q) => q.eq("alertId", alert._id))
          .take(10);
        const hasAcceptedResponder = responses.some((r) => r.status === "accepted" || r.status === "arrived");
        return { ...alert, victimName, hasAcceptedResponder };
      }),
    );
  },
});

export const create = mutation({
  args: {
    type: v.union(v.literal("manual"), v.literal("fall_detected")),
    category: v.optional(
      v.union(
        v.literal("medical"),
        v.literal("physical"),
        v.literal("security"),
        v.literal("fire_hazard"),
        v.literal("unsure"),
      ),
    ),
    latitude:  v.number(),
    longitude: v.number(),
    locationAccuracy:      v.optional(v.number()),
    clientRequestId:       v.optional(v.string()),
    shareWithContacts:     v.optional(v.boolean()),
    shareWithCommunityIds: v.optional(v.array(v.id("communities"))),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated.");
    const user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier),
      )
      .unique();
    if (!user) throw new Error("User not found.");
    if (!user.isActive) {
      throw new ConvexError(
        "Your account has been suspended for misuse of SOS. Please call 999 or contact the ResQMe admin.",
      );
    }
    // Fall detection is exempt: the user may be unconscious
    const now = Date.now();
    if (args.type === "manual" && (user.spamLockedUntil ?? 0) > now) {
      const minutes = Math.ceil((user.spamLockedUntil! - now) / 60000);
      throw new ConvexError(
        `Too many SOS in a short time. Your account is locked for ${minutes} more min. In an emergency, call 999.`,
      );
    }
    await assertOwnsCommunities(ctx, user._id, args.shareWithCommunityIds ?? []);

    const recent = await ctx.db
      .query("alerts")
      .withIndex("by_victimId", (q) => q.eq("victimId", user._id))
      .order("desc")
      .take(10);

    // A retried SOS (offline outbox / reconnect) returns the alert it already created
    const duplicate = args.clientRequestId
      ? recent.find((a) => a.clientRequestId === args.clientRequestId)
      : undefined;
    if (duplicate) return duplicate._id;

    // Responders must get the victim's details. Fall detection is exempt: the user may be unconscious.
    if (args.type === "manual") {
      const profile = await ctx.db
        .query("userProfiles")
        .withIndex("by_userId", (q) => q.eq("userId", user._id))
        .unique();
      if (missingProfileFields(user, profile).length > 0) {
        throw new ConvexError(
          "Please complete your profile in Account before using SOS. In an emergency, call 999.",
        );
      }
    }

    // Counts this SOS too; after a lock only newer SOS count, so one SOS right after it isn't a repeat
    const since = Math.max(now - SPAM_WINDOW_MS, user.spamLockedUntil ?? 0);
    const sosCount = args.type === "manual"
      ? recent.filter((a) => a.type === "manual" && a.triggeredAt >= since).length + 1
      : 0;
    // Still sent, only narrowed to contacts: a real emergency must always go through
    const suspectedSpam = sosCount >= SPAM_LIMIT;
    if (sosCount >= SPAM_LOCK_LIMIT) {
      const repeat = user.lastSpamLockAt !== undefined && now - user.lastSpamLockAt < SPAM_REPEAT_MS;
      await ctx.db.patch(user._id, repeat
        ? { isActive: false }
        : { spamLockedUntil: now + SPAM_LOCK_MS, lastSpamLockAt: now });
    }

    // Cancel any existing active alert for this user
    for (const a of recent) {
      if (a.status === "active") {
        await ctx.db.patch(a._id, { status: "cancelled", cancelledAt: Date.now() });
        await ctx.scheduler.runAfter(0, internal.contactAlerts.syncStatus, { alertId: a._id });
      }
    }

    const alertId = await ctx.db.insert("alerts", {
      victimId:    user._id,
      type:        args.type,
      category:    args.category,
      status:      "active",
      latitude:    args.latitude,
      longitude:   args.longitude,
      triggeredAt: Date.now(),
      locationAccuracy:  args.locationAccuracy,
      locationUpdatedAt: Date.now(),
      clientRequestId:   args.clientRequestId,
      shareWithContacts:     args.shareWithContacts,
      shareWithCommunityIds: args.shareWithCommunityIds,
      ...(suspectedSpam ? { suspectedSpam: true } : {}),
    });
    // Emergency contacts on ResQMe are told wherever they are (scheduled: never delays the SOS)
    await ctx.scheduler.runAfter(0, internal.contactAlerts.fanOut, { alertId });
    return alertId;
  },
});

async function getVictimAlert(ctx: MutationCtx, alertId: Id<"alerts">) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Not authenticated.");
  const user = await ctx.db
    .query("users")
    .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();
  const alert = await ctx.db.get(alertId);
  if (!user || !alert || alert.victimId !== user._id) throw new Error("Not authorized.");
  return alert;
}

// Victim's phone reports its latest position (and a heartbeat while stationary).
// pinned: true  = the victim placed the pin by hand; later GPS updates (pinned omitted) only refresh the heartbeat.
// pinned: false = the victim switched back to GPS.
export const updateLocation = mutation({
  args: {
    id:        v.id("alerts"),
    latitude:  v.number(),
    longitude: v.number(),
    accuracy:  v.optional(v.number()),
    pinned:    v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const alert = await getVictimAlert(ctx, args.id);
    if (alert.status !== "active") return;

    if (alert.locationPinned && args.pinned === undefined) {
      await ctx.db.patch(args.id, { locationUpdatedAt: Date.now() });
      return;
    }
    await ctx.db.patch(args.id, {
      latitude:          args.latitude,
      longitude:         args.longitude,
      locationAccuracy:  args.pinned ? undefined : args.accuracy,
      locationPinned:    args.pinned ?? false,
      locationUpdatedAt: Date.now(),
    });
  },
});

// Victim's landmark / house details shown to responders, e.g. "House No. 90, blue gate".
export const setLocationNote = mutation({
  args: { id: v.id("alerts"), note: v.string() },
  handler: async (ctx, args) => {
    const alert = await getVictimAlert(ctx, args.id);
    if (alert.status !== "active") return;
    await ctx.db.patch(args.id, { locationNote: args.note.trim().slice(0, 200) || undefined });
  },
});

// The alert, only if the signed-in user is a responder who accepted it (else null).
async function getAlertForResponder(ctx: QueryCtx, alertId: Id<"alerts">) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  const user = await ctx.db
    .query("users")
    .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();
  if (!user) return null;

  const response = await ctx.db
    .query("alertResponses")
    .withIndex("by_alertId_and_responderId", (q) =>
      q.eq("alertId", alertId).eq("responderId", user._id),
    )
    .unique();
  if (!response || response.status === "declined") return null;
  return await ctx.db.get(alertId);
}

// Victim's phone number, only for a responder who accepted this alert (to confirm the exact spot).
export const getVictimPhone = query({
  args: { alertId: v.id("alerts") },
  handler: async (ctx, args) => {
    const alert = await getAlertForResponder(ctx, args.alertId);
    if (!alert) return null;
    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", alert.victimId))
      .unique();
    return profile?.phoneNumber ?? null;
  },
});

// Victim's profile picture, only for a responder who accepted this alert (to recognise them).
export const getVictimPhoto = query({
  args: { alertId: v.id("alerts") },
  handler: async (ctx, args) => {
    const alert = await getAlertForResponder(ctx, args.alertId);
    if (!alert) return null;
    const victim = await ctx.db.get(alert.victimId);
    return victim?.imageUrl ?? null;
  },
});

export const cancel = mutation({
  args: { id: v.id("alerts") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated.");
    const user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier),
      )
      .unique();
    if (!user) throw new Error("User not found.");

    const alert = await ctx.db.get(args.id);
    if (!alert || alert.victimId !== user._id) throw new Error("Not authorized.");
    if (alert.status !== "active") return;

    await ctx.db.patch(args.id, { status: "cancelled", cancelledAt: Date.now() });
    await ctx.scheduler.runAfter(0, internal.contactAlerts.syncStatus, { alertId: args.id });
  },
});

// Victim chooses who can see their active alert. No contacts and no communities = public.
export const setAudience = mutation({
  args: {
    id:                    v.id("alerts"),
    shareWithContacts:     v.boolean(),
    shareWithCommunityIds: v.array(v.id("communities")),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated.");
    const user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier),
      )
      .unique();
    if (!user) throw new Error("User not found.");

    const alert = await ctx.db.get(args.id);
    if (!alert || alert.victimId !== user._id) throw new Error("Not authorized.");
    if (alert.status !== "active") return;

    await assertOwnsCommunities(ctx, user._id, args.shareWithCommunityIds);

    await ctx.db.patch(args.id, {
      shareWithContacts:     args.shareWithContacts,
      shareWithCommunityIds: args.shareWithCommunityIds,
    });
  },
});

// Returns all non-declined responders for a given alert, with name + distance from victim.
export const getResponders = query({
  args: { alertId: v.id("alerts") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];

    const alert = await ctx.db.get(args.alertId);
    if (!alert) return [];

    const responses = await ctx.db
      .query("alertResponses")
      .withIndex("by_alertId", (q) => q.eq("alertId", args.alertId))
      .take(50);

    const results: { responderId: string; name: string; status: string; distanceKm: number | null }[] = [];
    for (const resp of responses) {
      if (resp.status === "declined") continue;
      const user = await ctx.db.get(resp.responderId);
      if (!user) continue;
      const loc = await ctx.db
        .query("locations")
        .withIndex("by_userId", (q) => q.eq("userId", resp.responderId))
        .unique();
      const distanceKm = loc
        ? haversineKm(alert.latitude, alert.longitude, loc.latitude, loc.longitude)
        : null;
      const respName = (!user.name || user.name === "Unknown")
        ? (user.email?.split("@")[0] ?? "Unknown")
        : user.name;
      results.push({ responderId: resp.responderId, name: respName, status: resp.status, distanceKm });
    }
    return results;
  },
});

export const cancelResponse = mutation({
  args: { alertId: v.id("alerts") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated.");
    const user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier),
      )
      .unique();
    if (!user) throw new Error("User not found.");

    const response = await ctx.db
      .query("alertResponses")
      .withIndex("by_alertId_and_responderId", (q) =>
        q.eq("alertId", args.alertId).eq("responderId", user._id),
      )
      .unique();
    if (response) {
      await ctx.db.patch(response._id, { status: "declined" });
      await ctx.scheduler.runAfter(0, internal.contactAlerts.syncStatus, { alertId: args.alertId });
    }
  },
});

// The first accepted/arrived response, only for the victim of this alert while it is active,
// so nobody else can follow a responder's location or get their number.
async function getAcceptedResponseForVictim(ctx: QueryCtx, alertId: Id<"alerts">) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  const user = await ctx.db
    .query("users")
    .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();
  const alert = await ctx.db.get(alertId);
  if (!user || alert?.victimId !== user._id || alert.status !== "active") return null;

  const responses = await ctx.db
    .query("alertResponses")
    .withIndex("by_alertId", (q) => q.eq("alertId", alertId))
    .take(50);
  return responses.find((r) => r.status === "accepted" || r.status === "arrived") ?? null;
}

// Returns the first accepted/arrived responder's name + real-time location for the victim's accepted screen.
export const getAcceptedResponder = query({
  args: { alertId: v.id("alerts") },
  handler: async (ctx, args) => {
    const resp = await getAcceptedResponseForVictim(ctx, args.alertId);
    if (!resp) return null;

    const user = await ctx.db.get(resp.responderId);
    if (!user) return null;

    const loc = await ctx.db
      .query("locations")
      .withIndex("by_userId", (q) => q.eq("userId", resp.responderId))
      .unique();

    const name = (!user.name || user.name === "Unknown")
      ? (user.email?.split("@")[0] ?? "Unknown")
      : user.name;

    return {
      name,
      latitude:  loc?.latitude  ?? null,
      longitude: loc?.longitude ?? null,
    };
  },
});

// Accepted responder's phone number, only for the victim of this alert (to call them).
export const getResponderPhone = query({
  args: { alertId: v.id("alerts") },
  handler: async (ctx, args) => {
    const resp = await getAcceptedResponseForVictim(ctx, args.alertId);
    if (!resp) return null;

    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", resp.responderId))
      .unique();
    return profile?.phoneNumber ?? null;
  },
});

// Responder calls this to mark an alert as resolved (case complete).
// falseAlarm: the responder found no real emergency. Only counted from someone who responded to it.
export const resolve = mutation({
  args: { id: v.id("alerts"), falseAlarm: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated.");
    const alert = await ctx.db.get(args.id);
    if (!alert || alert.status !== "active") return;

    let falseAlarm = false;
    if (args.falseAlarm) {
      const user = await ctx.db
        .query("users")
        .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
        .unique();
      const response = user
        ? await ctx.db
            .query("alertResponses")
            .withIndex("by_alertId_and_responderId", (q) =>
              q.eq("alertId", args.id).eq("responderId", user._id),
            )
            .unique()
        : null;
      falseAlarm = response?.status === "accepted" || response?.status === "arrived";
    }

    await ctx.db.patch(args.id, {
      status: "resolved",
      resolvedAt: Date.now(),
      ...(falseAlarm ? { falseAlarm: true } : {}),
    });
    await ctx.scheduler.runAfter(0, internal.contactAlerts.syncStatus, { alertId: args.id });
  },
});

// Responder calls this when they physically arrive at the victim's location.
export const markArrived = mutation({
  args: { alertId: v.id("alerts") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated.");
    const user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier),
      )
      .unique();
    if (!user) throw new Error("User not found.");

    const response = await ctx.db
      .query("alertResponses")
      .withIndex("by_alertId_and_responderId", (q) =>
        q.eq("alertId", args.alertId).eq("responderId", user._id),
      )
      .unique();

    if (response && response.status === "accepted") {
      await ctx.db.patch(response._id, { status: "arrived", arrivedAt: Date.now() });
      await ctx.scheduler.runAfter(0, internal.contactAlerts.syncStatus, { alertId: args.alertId });
    }
  },
});

// Returns all data needed to render the victim's post-resolution case report.
export const getCaseReport = query({
  args: { alertId: v.id("alerts") },
  handler: async (ctx, args) => {
    const alert = await ctx.db.get(args.alertId);
    if (!alert) return null;

    const responses = await ctx.db
      .query("alertResponses")
      .withIndex("by_alertId", (q) => q.eq("alertId", args.alertId))
      .take(50);

    const response = responses.find(
      (r) => r.status === "accepted" || r.status === "arrived",
    );

    let responderName: string | null = null;
    let respondedAt: number | null = null;
    let arrivedAt: number | null = null;

    if (response) {
      const responder = await ctx.db.get(response.responderId);
      if (responder) {
        responderName =
          !responder.name || responder.name === "Unknown"
            ? (responder.email?.split("@")[0] ?? null)
            : responder.name;
      }
      respondedAt = response.respondedAt;
      arrivedAt = response.arrivedAt ?? null;
    }

    return {
      type:       alert.type,
      category:   alert.category ?? null,
      status:     alert.status,
      latitude:   alert.latitude,
      longitude:  alert.longitude,
      triggeredAt: alert.triggeredAt,
      resolvedAt:  alert.resolvedAt ?? null,
      cancelledAt: alert.cancelledAt ?? null,
      responderName,
      respondedAt,
      arrivedAt,
    };
  },
});

// Returns all data needed to render the responder's post-resolution case report.
export const getResponderReport = query({
  args: { alertId: v.id("alerts") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;

    const responder = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier),
      )
      .unique();
    if (!responder) return null;

    const alert = await ctx.db.get(args.alertId);
    if (!alert) return null;

    const victim = await ctx.db.get(alert.victimId);
    const victimName =
      !victim?.name || victim.name === "Unknown"
        ? (victim?.email?.split("@")[0] ?? "Unknown")
        : victim.name;

    const response = await ctx.db
      .query("alertResponses")
      .withIndex("by_alertId_and_responderId", (q) =>
        q.eq("alertId", args.alertId).eq("responderId", responder._id),
      )
      .unique();

    // All non-declined responses by this responder for record stats
    const allResponses = await ctx.db
      .query("alertResponses")
      .withIndex("by_responderId", (q) => q.eq("responderId", responder._id))
      .take(200);

    const activeResponses = allResponses.filter(
      (r) => r.status === "accepted" || r.status === "arrived",
    );
    const totalCases = activeResponses.length;

    const responseTimes: number[] = [];
    for (const r of activeResponses) {
      const a = await ctx.db.get(r.alertId);
      if (a) responseTimes.push(r.respondedAt - a.triggeredAt);
    }
    const avgResponseMs =
      responseTimes.length > 0
        ? responseTimes.reduce((s, v) => s + v, 0) / responseTimes.length
        : null;

    return {
      type:        alert.type,
      category:    alert.category ?? null,
      status:      alert.status,
      latitude:    alert.latitude,
      longitude:   alert.longitude,
      triggeredAt: alert.triggeredAt,
      resolvedAt:  alert.resolvedAt ?? null,
      victimName,
      respondedAt: response?.respondedAt ?? null,
      arrivedAt:   response?.arrivedAt ?? null,
      totalCases,
      avgResponseMs,
    };
  },
});

// Responder calls this to accept an alert. Saves their location at time of response.
export const respond = mutation({
  args: {
    alertId:   v.id("alerts"),
    latitude:  v.number(),
    longitude: v.number(),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated.");
    const user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier),
      )
      .unique();
    if (!user) throw new Error("User not found.");

    const alert = await ctx.db.get(args.alertId);
    if (!alert || alert.status !== "active") throw new ConvexError("This emergency has already ended.");
    if (alert.victimId === user._id) throw new ConvexError("You can't respond to your own SOS.");
    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .unique();
    const age = ageFromDob(profile?.dateOfBirth);
    if (age === null || age < MIN_RESPONDER_AGE) {
      throw new ConvexError(`Only responders aged ${MIN_RESPONDER_AGE} and above can respond to an SOS.`);
    }

    const existing = await ctx.db
      .query("alertResponses")
      .withIndex("by_alertId_and_responderId", (q) =>
        q.eq("alertId", args.alertId).eq("responderId", user._id),
      )
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, { status: "accepted", respondedAt: Date.now() });
    } else {
      await ctx.db.insert("alertResponses", {
        alertId:     args.alertId,
        responderId: user._id,
        status:      "accepted",
        respondedAt: Date.now(),
      });
    }
    await ctx.scheduler.runAfter(0, internal.contactAlerts.syncStatus, { alertId: args.alertId });

    // Upsert responder location so victim's getNearby picks them up immediately
    const existingLoc = await ctx.db
      .query("locations")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .unique();
    if (existingLoc) {
      await ctx.db.patch(existingLoc._id, { latitude: args.latitude, longitude: args.longitude, updatedAt: Date.now() });
    } else {
      await ctx.db.insert("locations", { userId: user._id, latitude: args.latitude, longitude: args.longitude, updatedAt: Date.now() });
    }
  },
});

export const adminDashboard = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated.");

    const caller = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();
    if (!caller?.isAdmin) throw new Error("Not authorised.");

    const now = Date.now();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const todayMs = todayStart.getTime();
    const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;

    const activeAlerts = await ctx.db
      .query("alerts")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .order("desc")
      .take(50);

    const recentAlerts = await ctx.db.query("alerts").order("desc").take(200);
    const last7dAlerts = recentAlerts.filter((a) => a.triggeredAt >= sevenDaysAgo);

    const resolvedToday = recentAlerts.filter(
      (a) => a.status === "resolved" && (a.resolvedAt ?? 0) >= todayMs
    ).length;
    const totalAlertsToday = recentAlerts.filter((a) => a.triggeredAt >= todayMs).length;

    const categoryCount = { medical: 0, physical: 0, security: 0, fire_hazard: 0, unsure: 0 };
    for (const a of last7dAlerts) {
      const cat = (a.category ?? "unsure") as keyof typeof categoryCount;
      if (cat in categoryCount) categoryCount[cat]++;
    }

    const acceptTimes: number[] = [];
    const arriveTimes: number[] = [];
    for (const alert of last7dAlerts.slice(0, 40)) {
      const responses = await ctx.db
        .query("alertResponses")
        .withIndex("by_alertId", (q) => q.eq("alertId", alert._id))
        .take(10);
      const first = responses
        .filter((r) => r.status !== "declined")
        .sort((a, b) => a.respondedAt - b.respondedAt)[0];
      if (!first) continue;
      const mins = (first.respondedAt - alert.triggeredAt) / 60000;
      if (mins > 0 && mins <= 120) acceptTimes.push(mins);
      const arrivals = responses
        .map((r) => r.arrivedAt)
        .filter((t): t is number => t !== undefined);
      if (arrivals.length > 0) {
        const arriveMins = (Math.min(...arrivals) - alert.triggeredAt) / 60000;
        if (arriveMins > 0 && arriveMins <= 240) arriveTimes.push(arriveMins);
      }
    }

    const avgOf = (times: number[]) =>
      times.length > 0
        ? Math.round((times.reduce((s, v) => s + v, 0) / times.length) * 10) / 10
        : null;
    const avgResponseMinutes = avgOf(acceptTimes);
    const avgArriveMinutes = avgOf(arriveTimes);

    const dayKey = (ms: number) =>
      new Date(ms).toLocaleDateString("en-MY", { month: "short", day: "numeric" });
    const volumeTrend = Array.from({ length: 7 }, (_, i) => ({
      day: dayKey(now - (6 - i) * 86400000),
      resolved: 0,
      cancelled: 0,
      active: 0,
    }));
    for (const a of last7dAlerts) {
      const bucket = volumeTrend.find((d) => d.day === dayKey(a.triggeredAt));
      if (bucket) bucket[a.status]++;
    }

    const respondingMap: Record<string, string> = {};
    for (const alert of activeAlerts) {
      const responses = await ctx.db
        .query("alertResponses")
        .withIndex("by_alertId", (q) => q.eq("alertId", alert._id))
        .take(20);
      for (const r of responses) {
        if ((r.status === "accepted" || r.status === "arrived") && !respondingMap[r.responderId]) {
          respondingMap[r.responderId] = alert._id;
        }
      }
    }

    const liveAlerts = await Promise.all(
      activeAlerts.map(async (alert) => {
        const victim = await ctx.db.get(alert.victimId);
        const victimName =
          !victim?.name || victim.name === "Unknown"
            ? (victim?.email?.split("@")[0] ?? "Unknown")
            : victim.name;
        const responses = await ctx.db
          .query("alertResponses")
          .withIndex("by_alertId", (q) => q.eq("alertId", alert._id))
          .take(20);
        const active = responses.filter((r) => r.status === "accepted" || r.status === "arrived");
        let responderStatus: "waiting" | "en_route" | "arrived" = "waiting";
        if (active.some((r) => r.status === "arrived")) responderStatus = "arrived";
        else if (active.length > 0) responderStatus = "en_route";
        return {
          _id: alert._id as string,
          victimName,
          victimEmail: victim?.email ?? "",
          category: alert.category ?? null,
          type: alert.type,
          triggeredAt: alert.triggeredAt,
          elapsedMs: now - alert.triggeredAt,
          responderStatus,
          responderCount: active.length,
          suspectedSpam: alert.suspectedSpam ?? false,
        };
      })
    );

    const allUsers = await ctx.db.query("users").take(1000);
    const allNonAdminUsers = allUsers.filter((u) => !u.isAdmin);
    const totalNonAdminUsers = allNonAdminUsers.length;
    const activeVictimIds = new Set(activeAlerts.map((a) => a.victimId as string));
    const activeVictims = activeVictimIds.size;
    const totalResponders = totalNonAdminUsers - activeVictims;

    const availableUsers = allUsers.filter((u) => u.isAvailable && !u.isAdmin);

    const responderAvailability = availableUsers.slice(0, 8).map((u) => ({
      _id: u._id as string,
      name: !u.name || u.name === "Unknown" ? u.email.split("@")[0] : u.name,
      email: u.email,
      status: (respondingMap[u._id] ? "responding" : "available") as "responding" | "available",
      caseId: respondingMap[u._id]
        ? (respondingMap[u._id] as string).slice(-5).toUpperCase()
        : null,
    }));

    const historyAlerts = recentAlerts
      .filter((a) => a.status === "resolved" || a.status === "cancelled")
      .slice(0, 5);

    const recentHistory = await Promise.all(
      historyAlerts.map(async (alert) => {
        const victim = await ctx.db.get(alert.victimId);
        const victimName =
          !victim?.name || victim.name === "Unknown"
            ? (victim?.email?.split("@")[0] ?? "Unknown")
            : victim.name;
        const responses = await ctx.db
          .query("alertResponses")
          .withIndex("by_alertId", (q) => q.eq("alertId", alert._id))
          .take(10);
        return {
          _id: alert._id as string,
          category: alert.category ?? null,
          type: alert.type,
          status: alert.status as "resolved" | "cancelled",
          triggeredAt: alert.triggeredAt,
          resolvedAt: alert.resolvedAt ?? null,
          victimName,
          victimEmail: victim?.email ?? "",
          responderCount: responses.filter((r) => r.status !== "declined").length,
          falseAlarm: alert.falseAlarm ?? false,
        };
      })
    );

    return {
      stats: {
        activeEmergencies: activeAlerts.length,
        activeResponders: Object.keys(respondingMap).length,
        totalAvailable: availableUsers.length,
        totalResponders,
        activeVictims,
        avgResponseMinutes,
        avgArriveMinutes,
        resolvedToday,
        totalAlertsToday,
      },
      categoryCount,
      volumeTrend,
      liveAlerts,
      responderAvailability,
      recentHistory,
    };
  },
});

export const getVictimHistory = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];
    const user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
      .unique();
    if (!user) return [];

    const alerts = await ctx.db
      .query("alerts")
      .withIndex("by_victimId", (q) => q.eq("victimId", user._id))
      .order("desc")
      .take(50);

    return alerts
      .filter((a) => a.status !== "active" && !a.hiddenByVictim)
      .map((a) => ({
        _id: a._id as Id<"alerts">,
        category: a.category ?? null,
        type: a.type,
        status: a.status,
        latitude: a.latitude,
        longitude: a.longitude,
        triggeredAt: a.triggeredAt,
        resolvedAt: a.resolvedAt ?? null,
        cancelledAt: a.cancelledAt ?? null,
      }));
  },
});

export const getResponderHistory = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];
    const user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
      .unique();
    if (!user) return [];

    const responses = await ctx.db
      .query("alertResponses")
      .withIndex("by_responderId", (q) => q.eq("responderId", user._id))
      .order("desc")
      .take(50);

    const results: Array<{
      _id: Id<"alerts">;
      category: string | null;
      type: string;
      status: string;
      latitude: number;
      longitude: number;
      triggeredAt: number;
      resolvedAt: number | null;
      respondedAt: number;
      arrivedAt: number | null;
    }> = [];

    for (const resp of responses) {
      if (resp.status === "declined") continue;
      if (resp.hiddenByResponder) continue;
      const alert = await ctx.db.get(resp.alertId);
      if (!alert || alert.status === "active") continue;
      results.push({
        _id: alert._id,
        category: alert.category ?? null,
        type: alert.type,
        status: alert.status,
        latitude: alert.latitude,
        longitude: alert.longitude,
        triggeredAt: alert.triggeredAt,
        resolvedAt: alert.resolvedAt ?? null,
        respondedAt: resp.respondedAt,
        arrivedAt: resp.arrivedAt ?? null,
      });
    }
    return results;
  },
});

export const getAlertDetails = query({
  args: { alertId: v.id("alerts") },
  handler: async (ctx, { alertId }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated.");
    const caller = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
      .unique();
    if (!caller?.isAdmin) throw new Error("Not authorised.");

    const alert = await ctx.db.get(alertId);
    if (!alert) return null;

    const victim = await ctx.db.get(alert.victimId);
    const victimProfile = victim
      ? await ctx.db.query("userProfiles").withIndex("by_userId", (q) => q.eq("userId", victim._id)).unique()
      : null;
    const medical = victim
      ? await ctx.db.query("medicalProfiles").withIndex("by_userId", (q) => q.eq("userId", victim._id)).unique()
      : null;
    const contacts = victim
      ? await ctx.db.query("emergencyContacts").withIndex("by_userId", (q) => q.eq("userId", victim._id)).take(10)
      : [];

    const rawResponses = await ctx.db
      .query("alertResponses")
      .withIndex("by_alertId", (q) => q.eq("alertId", alertId))
      .collect();

    const responders = await Promise.all(
      rawResponses.map(async (r) => {
        const u = await ctx.db.get(r.responderId);
        const name = u ? (!u.name || u.name === "Unknown" ? u.email.split("@")[0] : u.name) : "Unknown";
        return {
          _id:         r._id as string,
          name,
          email:       u?.email ?? "",
          status:      r.status,
          respondedAt: r.respondedAt,
          arrivedAt:   r.arrivedAt ?? null,
        };
      })
    );

    return {
      _id:         alert._id as string,
      type:        alert.type,
      category:    alert.category ?? null,
      status:      alert.status,
      latitude:    alert.latitude,
      longitude:   alert.longitude,
      triggeredAt: alert.triggeredAt,
      resolvedAt:  alert.resolvedAt ?? null,
      cancelledAt: alert.cancelledAt ?? null,
      victim: victim ? {
        name:        victim.name,
        email:       victim.email,
        address:     victimProfile?.address     ?? null,
        gender:      victimProfile?.gender      ?? null,
        dateOfBirth: victimProfile?.dateOfBirth ?? null,
        citizenship: victimProfile?.citizenship ?? null,
      } : null,
      medical: medical ? {
        bloodType:             medical.bloodType             ?? null,
        allergy:               medical.allergy               ?? null,
        medicalCondition:      medical.medicalCondition      ?? null,
        currentMedications:    medical.currentMedications    ?? null,
        emergencyMedicalNotes: medical.emergencyMedicalNotes ?? null,
      } : null,
      emergencyContacts: contacts.map((c) => ({ name: c.name, phoneNumber: c.phoneNumber })),
      responders,
    };
  },
});

export const deleteVictimHistory = mutation({
  args: { alertId: v.id("alerts") },
  handler: async (ctx, { alertId }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated.");
    const user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
      .unique();
    if (!user) throw new Error("User not found.");
    const alert = await ctx.db.get(alertId);
    if (!alert) throw new Error("Alert not found.");
    if (alert.victimId !== user._id) throw new Error("Not authorised.");
    await ctx.db.patch(alertId, { hiddenByVictim: true });
  },
});

export const deleteResponderHistory = mutation({
  args: { alertId: v.id("alerts") },
  handler: async (ctx, { alertId }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated.");
    const user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
      .unique();
    if (!user) throw new Error("User not found.");
    const response = await ctx.db
      .query("alertResponses")
      .withIndex("by_alertId_and_responderId", (q) =>
        q.eq("alertId", alertId).eq("responderId", user._id)
      )
      .unique();
    if (!response) throw new Error("Response not found.");
    await ctx.db.patch(response._id, { hiddenByResponder: true });
  },
});
