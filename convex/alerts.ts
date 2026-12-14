import { internal } from "./_generated/api";
import { internalMutation, mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { normalizePhone } from "./phone";
import { missingProfileFields } from "./profileCompletion";
import { queuePush } from "./contactAlerts";
import { MIN_RESPONDER_AGE, ageFromDob } from "./age";
import { activeCredentials, isVerified } from "./certifications";
import { responderTier } from "./certLabels";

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

// The alert if the caller is its victim or an admin, or (when allowResponders) a responder
// who hasn't declined it; otherwise null. Stops anyone with an alert id reading a victim's location.
async function getAlertIfAllowed(ctx: QueryCtx, alertId: Id<"alerts">, allowResponders: boolean) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  const user = await ctx.db
    .query("users")
    .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();
  const alert = await ctx.db.get(alertId);
  if (!user || !alert) return null;
  if (alert.victimId === user._id || user.isAdmin) return alert;
  if (!allowResponders) return null;

  const response = await ctx.db
    .query("alertResponses")
    .withIndex("by_alertId_and_responderId", (q) =>
      q.eq("alertId", alertId).eq("responderId", user._id),
    )
    .unique();
  return response && response.status !== "declined" ? alert : null;
}

export const getById = query({
  args: { id: v.id("alerts") },
  handler: async (ctx, args) => {
    return await getAlertIfAllowed(ctx, args.id, true);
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
      const spamLockCount = (user.spamLockCount ?? 0) + 1;
      await ctx.db.patch(user._id, repeat
        ? { isActive: false, blockedReason: "spam", blockedAt: now, spamLockCount }
        : { spamLockedUntil: now + SPAM_LOCK_MS, lastSpamLockAt: now, spamLockCount });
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
    // Trained responders get pushed straight away when first aid is likely needed
    // (no category = the victim didn't pick one, same as unsure)
    if (args.type === "fall_detected" || !args.category || FIRST_AID_CATEGORIES.includes(args.category)) {
      await ctx.scheduler.runAfter(0, internal.alerts.notifyVerifiedResponders, { alertId, tier: 1 });
    }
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
export async function getAlertForResponder(ctx: QueryCtx, alertId: Id<"alerts">) {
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

// Victim's Medical ID plus age/gender, only for a responder who accepted this alert (to prepare first aid).
// Always returns an object, so the responder sees "Not provided" instead of nothing.
// Every accepted responder gets the critical part; the rest (medication, body, doctor, hospital)
// only goes to verified (trained) responders, to keep private details to those who need them.
export const getVictimMedical = query({
  args: { alertId: v.id("alerts") },
  handler: async (ctx, args) => {
    const alert = await getAlertForResponder(ctx, args.alertId);
    if (!alert) return null;
    const identity = await ctx.auth.getUserIdentity();
    const caller = identity
      ? await ctx.db.query("users").withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier)).unique()
      : null;
    const full = isVerified(caller);
    const [profile, medical] = await Promise.all([
      ctx.db.query("userProfiles").withIndex("by_userId", (q) => q.eq("userId", alert.victimId)).unique(),
      ctx.db.query("medicalProfiles").withIndex("by_userId", (q) => q.eq("userId", alert.victimId)).unique(),
    ]);
    const extra = full ? medical : null;
    return {
      filled:                medical !== null,
      full,
      age:                   ageFromDob(profile?.dateOfBirth),
      gender:                profile?.gender ?? null,
      bloodType:             medical?.bloodType ?? null,
      allergy:               medical?.allergy ?? null,
      medicalCondition:      medical?.medicalCondition ?? null,
      emergencyMedicalNotes: medical?.emergencyMedicalNotes ?? null,
      doNotResuscitate:      medical?.doNotResuscitate ?? null,
      currentMedications:    extra?.currentMedications ?? null,
      height:                extra?.height ?? null,
      weight:                extra?.weight ?? null,
      organDonor:            extra?.organDonor ?? null,
      primaryDoctorName:     extra?.primaryDoctorName ?? null,
      primaryDoctorPhone:    extra?.primaryDoctorPhone ?? null,
      preferredHospital:     extra?.preferredHospital ?? null,
    };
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
  const accepted = responses.filter((r) => r.status === "accepted" || r.status === "arrived");
  // A verified (trained) responder is shown first when several accepted
  for (const r of accepted) {
    if (isVerified(await ctx.db.get(r.responderId))) return r;
  }
  return accepted[0] ?? null;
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
      // Badge so the victim knows the responder is trained, e.g. ["nurse", "bls", "pals"]
      credentials: await activeCredentials(ctx, user),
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

const ALARM_MS = 30_000;

// Responder near the spot but can't see the victim (e.g. unconscious, nobody around): make the
// victim's phone play a siren and flash for 30 s, so they can follow the sound. ring=false stops it.
export const ringVictim = mutation({
  args: { alertId: v.id("alerts"), ring: v.boolean() },
  handler: async (ctx, args) => {
    const alert = await getAlertForResponder(ctx, args.alertId);
    if (!alert) throw new ConvexError("Only a responder who accepted this SOS can ring the victim's phone.");
    if (alert.status !== "active") throw new ConvexError("This SOS has already ended.");

    await ctx.db.patch(args.alertId, { alarmUntil: args.ring ? Date.now() + ALARM_MS : undefined });
    // Phone locked or the app closed: the push is the only thing that still makes a sound
    if (args.ring) {
      await queuePush(ctx, [alert.victimId], {
        title: "A responder is looking for you",
        body: "Open ResQMe so your phone rings and they can find you.",
      });
    }
  },
});

// Returns all data needed to render the victim's post-resolution case report.
export const getCaseReport = query({
  args: { alertId: v.id("alerts") },
  handler: async (ctx, args) => {
    // Victim's own report (responders use getResponderReport)
    const alert = await getAlertIfAllowed(ctx, args.alertId, false);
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
    const audience = await getAlertAudience(ctx, alert);
    if (audience && !inAudience(audience, user._id, await getUserPhone(ctx, user._id))) {
      throw new ConvexError("This SOS is only shared with selected people.");
    }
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
        phoneNumber: victimProfile?.phoneNumber ?? null,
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

// ── Admin: live map + analytics ───────────────────────────────────────────────

const DAY_MS = 24 * 60 * 60 * 1000;
const MYT_OFFSET_MS = 8 * 60 * 60 * 1000; // Malaysia time (no DST) for day/hour buckets
const ANALYTICS_ALERT_LIMIT = 1000;

async function assertAdmin(ctx: QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Not authenticated.");
  const caller = await ctx.db
    .query("users")
    .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();
  if (!caller?.isAdmin) throw new Error("Not authorised.");
}

function displayName(u: Doc<"users"> | null) {
  if (!u) return "Unknown";
  return !u.name || u.name === "Unknown" ? u.email.split("@")[0] : u.name;
}

// Active SOS alerts + available/responding responders with their last known location.
export const adminLiveMap = query({
  args: {},
  handler: async (ctx) => {
    await assertAdmin(ctx);
    const now = Date.now();

    const activeAlerts = await ctx.db
      .query("alerts")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .order("desc")
      .take(50);

    const respondingTo: Record<string, string> = {};
    const alerts = await Promise.all(
      activeAlerts.map(async (alert) => {
        const victim = await ctx.db.get(alert.victimId);
        const responses = await ctx.db
          .query("alertResponses")
          .withIndex("by_alertId", (q) => q.eq("alertId", alert._id))
          .take(20);
        const active = responses.filter((r) => r.status === "accepted" || r.status === "arrived");
        for (const r of active) respondingTo[r.responderId] ??= alert._id;
        let responderStatus: "waiting" | "en_route" | "arrived" = "waiting";
        if (active.some((r) => r.status === "arrived")) responderStatus = "arrived";
        else if (active.length > 0) responderStatus = "en_route";
        return {
          _id:              alert._id as string,
          victimName:       displayName(victim),
          category:         alert.category ?? null,
          type:             alert.type,
          latitude:         alert.latitude,
          longitude:        alert.longitude,
          locationAccuracy: alert.locationAccuracy ?? null,
          locationNote:     alert.locationNote ?? null,
          triggeredAt:      alert.triggeredAt,
          elapsedMs:        now - alert.triggeredAt,
          responderStatus,
          responderCount:   active.length,
          adminNotifiedAt:  alert.adminNotifiedAt ?? null,
        };
      })
    );

    const victimIds = new Set(activeAlerts.map((a) => a.victimId as string));
    const users = await ctx.db.query("users").take(1000);
    const responders = [];
    for (const u of users) {
      if (u.isAdmin || victimIds.has(u._id)) continue;
      if (!u.isAvailable && !respondingTo[u._id]) continue;
      const loc = await ctx.db
        .query("locations")
        .withIndex("by_userId", (q) => q.eq("userId", u._id))
        .unique();
      if (!loc) continue;
      responders.push({
        _id:       u._id as string,
        name:      displayName(u),
        latitude:  loc.latitude,
        longitude: loc.longitude,
        updatedAt: loc.updatedAt,
        alertId:   respondingTo[u._id] ?? null,
      });
    }

    return { alerts, responders };
  },
});

// Alert + responder statistics over the last `days` days (max 90).
export const adminAnalytics = query({
  args: { days: v.number() },
  handler: async (ctx, args) => {
    await assertAdmin(ctx);
    const days = Math.min(Math.max(Math.round(args.days), 1), 90);
    const now = Date.now();
    const since = now - days * DAY_MS;

    const alerts = await ctx.db
      .query("alerts")
      .withIndex("by_creation_time", (q) => q.gte("_creationTime", since))
      .order("desc")
      .take(ANALYTICS_ALERT_LIMIT);

    const dayKey = (ms: number) => new Date(ms + MYT_OFFSET_MS).toISOString().slice(0, 10);
    const daily = Array.from({ length: days }, (_, i) => ({
      day: dayKey(now - (days - 1 - i) * DAY_MS),
      resolved: 0,
      cancelled: 0,
      active: 0,
    }));
    const dayIndex = new Map(daily.map((d, i) => [d.day, i]));

    const byStatus   = { active: 0, resolved: 0, cancelled: 0 };
    const byType     = { manual: 0, fall_detected: 0 };
    const byCategory = { medical: 0, physical: 0, security: 0, fire_hazard: 0, unsure: 0 };
    const byHour     = Array.from({ length: 24 }, () => 0);
    let falseAlarms = 0;
    let suspectedSpam = 0;
    const triggeredAt = new Map<Id<"alerts">, number>();

    for (const a of alerts) {
      byStatus[a.status]++;
      byType[a.type]++;
      byCategory[a.category ?? "unsure"]++;
      byHour[new Date(a.triggeredAt + MYT_OFFSET_MS).getUTCHours()]++;
      const i = dayIndex.get(dayKey(a.triggeredAt));
      if (i !== undefined) daily[i][a.status]++;
      if (a.falseAlarm) falseAlarms++;
      if (a.suspectedSpam) suspectedSpam++;
      triggeredAt.set(a._id, a.triggeredAt);
    }

    const responses = await ctx.db
      .query("alertResponses")
      .withIndex("by_creation_time", (q) => q.gte("_creationTime", since))
      .take(ANALYTICS_ALERT_LIMIT * 2);

    const firstAccept = new Map<Id<"alerts">, number>();
    const firstArrive = new Map<Id<"alerts">, number>();
    const perResponder = new Map<Id<"users">, { accepted: number; arrived: number; backedOut: number }>();

    for (const r of responses) {
      const s = perResponder.get(r.responderId) ?? { accepted: 0, arrived: 0, backedOut: 0 };
      s.accepted++;
      if (r.status === "arrived") s.arrived++;
      if (r.status === "declined") s.backedOut++;
      perResponder.set(r.responderId, s);

      if (!triggeredAt.has(r.alertId)) continue;
      firstAccept.set(r.alertId, Math.min(firstAccept.get(r.alertId) ?? Infinity, r.respondedAt));
      if (r.arrivedAt !== undefined) {
        firstArrive.set(r.alertId, Math.min(firstArrive.get(r.alertId) ?? Infinity, r.arrivedAt));
      }
    }

    // Same sanity windows as adminDashboard: drop negative or stale outliers
    const avgMinutes = (firsts: Map<Id<"alerts">, number>, maxMins: number) => {
      const mins = [...firsts]
        .map(([id, t]) => (t - triggeredAt.get(id)!) / 60000)
        .filter((m) => m > 0 && m <= maxMins);
      return mins.length > 0
        ? Math.round((mins.reduce((s, m) => s + m, 0) / mins.length) * 10) / 10
        : null;
    };

    const topResponders = await Promise.all(
      [...perResponder]
        .sort(([, a], [, b]) => b.arrived - a.arrived || b.accepted - a.accepted)
        .slice(0, 10)
        .map(async ([id, s]) => {
          const u = await ctx.db.get(id);
          return { _id: id as string, name: displayName(u), email: u?.email ?? "", ...s };
        })
    );

    return {
      days,
      truncated: alerts.length === ANALYTICS_ALERT_LIMIT,
      total: alerts.length,
      byStatus,
      byType,
      byCategory,
      byHour,
      daily,
      falseAlarms,
      suspectedSpam,
      answered: firstAccept.size,
      avgAcceptMinutes: avgMinutes(firstAccept, 120),
      avgArriveMinutes: avgMinutes(firstArrive, 240),
      topResponders,
    };
  },
});

const NOTIFY_RADIUS_KM = 5;               // same as the app's "nearby emergencies" radius
const NOTIFY_FRESH_MS = 30 * 60 * 1000;   // location shared recently, as in countRespondersNearby
const NOTIFY_COOLDOWN_MS = 2 * 60 * 1000;

// Admin re-pushes an active SOS to on-duty responders who haven't responded yet: within 5 km
// (default), 10 km, or "all" on-duty responders anywhere. Respects the alert's audience
// (contacts / communities / suspected spam).
export const adminNotifyNearby = mutation({
  args: {
    alertId: v.id("alerts"),
    reach: v.optional(v.union(v.literal(5), v.literal(10), v.literal("all"))),
  },
  handler: async (ctx, { alertId, reach = NOTIFY_RADIUS_KM }) => {
    await assertAdmin(ctx);
    const alert = await ctx.db.get(alertId);
    if (!alert || alert.status !== "active") throw new ConvexError("This emergency has already ended.");
    const now = Date.now();
    if (alert.adminNotifiedAt && now - alert.adminNotifiedAt < NOTIFY_COOLDOWN_MS) {
      throw new ConvexError("Responders were just notified. Try again in a couple of minutes.");
    }

    const responses = await ctx.db
      .query("alertResponses")
      .withIndex("by_alertId", (q) => q.eq("alertId", alertId))
      .take(50);
    const responded = new Set(responses.map((r) => r.responderId as string));
    const audience = await getAlertAudience(ctx, alert);

    const recipients: Id<"users">[] = [];
    const locations = await ctx.db.query("locations").take(500);
    for (const loc of locations) {
      if (loc.userId === alert.victimId || responded.has(loc.userId)) continue;
      // Distance only counts with a recent location; "all" reaches on-duty responders anywhere
      if (reach !== "all") {
        if (loc.updatedAt < now - NOTIFY_FRESH_MS) continue;
        if (haversineKm(alert.latitude, alert.longitude, loc.latitude, loc.longitude) > reach) continue;
      }
      const user = await ctx.db.get(loc.userId);
      if (!user?.isAvailable || !user.isActive || user.isAdmin) continue;
      if (audience && !inAudience(audience, user._id, await getUserPhone(ctx, user._id))) continue;
      recipients.push(user._id);
    }

    await ctx.db.patch(alertId, { adminNotifiedAt: now });
    const kind = alert.category && alert.category !== "unsure"
      ? `a ${alert.category.replace("_hazard", "")} emergency`
      : "an emergency";
    await queuePush(ctx, recipients, {
      title: reach === "all" ? "SOS still needs help" : "SOS nearby still needs help",
      body:  reach === "all"
        ? `Someone needs help with ${kind}. Open ResQMe to see if you can respond.`
        : `Someone within ${reach} km needs help with ${kind}. Open ResQMe to respond.`,
      kind:  "sos",
    });
    return { notified: recipients.length };
  },
});

// Wider than the usual 5 km: a trained responder is worth a slightly longer trip
const VERIFIED_NOTIFY_RADIUS_KM = 10;
// SOS types where first aid is likely needed (fall detection too); fire and security are left out
const FIRST_AID_CATEGORIES: string[] = ["medical", "physical", "unsure"];
const PUSH_TITLES: Record<string, string> = {
  medical:  "Medical SOS nearby",
  physical: "Physical assault SOS nearby",
  unsure:   "SOS nearby",
};

// Tier 2 waits this long after tier 1, and is skipped if someone has accepted by then
const TIER_2_DELAY_MS = 30 * 1000;

// Pushes a new SOS that likely needs first aid to on-duty verified responders nearby, in two waves
// (see responderTier): tier 1 (professionals, ALS / ATLS / PALS) straight away, tier 2 (BLS, BTLS,
// first aid) 30 s later only if nobody has accepted. Other responders still find it on their map as
// usual; this only gets trained help moving sooner. Respects the alert's audience.
export const notifyVerifiedResponders = internalMutation({
  args: { alertId: v.id("alerts"), tier: v.union(v.literal(1), v.literal(2)) },
  handler: async (ctx, { alertId, tier }) => {
    const alert = await ctx.db.get(alertId);
    if (!alert || alert.status !== "active") return;
    if (tier === 2) {
      const responses = await ctx.db
        .query("alertResponses")
        .withIndex("by_alertId", (q) => q.eq("alertId", alertId))
        .take(50);
      if (responses.some((r) => r.status === "accepted" || r.status === "arrived")) return;
    }
    const now = Date.now();
    const audience = await getAlertAudience(ctx, alert);

    const recipients: Id<"users">[] = [];
    const locations = await ctx.db.query("locations").take(500);
    for (const loc of locations) {
      if (loc.updatedAt < now - NOTIFY_FRESH_MS || loc.userId === alert.victimId) continue;
      const km = haversineKm(alert.latitude, alert.longitude, loc.latitude, loc.longitude);
      if (km > VERIFIED_NOTIFY_RADIUS_KM) continue;
      const user = await ctx.db.get(loc.userId);
      if (!user?.isAvailable || !user.isActive || !isVerified(user)) continue;
      const credentials = await activeCredentials(ctx, user);
      if (credentials.length === 0 || responderTier(credentials) !== tier) continue;
      if (audience && !inAudience(audience, user._id, await getUserPhone(ctx, user._id))) continue;
      recipients.push(user._id);
    }

    // No tier 1 responder nearby: don't make tier 2 wait for nothing
    if (tier === 1) {
      await ctx.scheduler.runAfter(recipients.length ? TIER_2_DELAY_MS : 0, internal.alerts.notifyVerifiedResponders, { alertId, tier: 2 });
    }
    await queuePush(ctx, recipients, {
      title: alert.type === "fall_detected" ? "Fall detected nearby" : PUSH_TITLES[alert.category ?? "unsure"] ?? "SOS nearby",
      body:  `You're a verified responder within ${VERIFIED_NOTIFY_RADIUS_KM} km. Open ResQMe to respond.`,
      kind:  "sos",
    });
  },
});

const HOTSPOT_ALERT_LIMIT = 2000;

// Where real SOS happened (false alarms and suspected spam left out), for the hotspot map.
export const adminHotspots = query({
  args: { days: v.number() },
  handler: async (ctx, args) => {
    await assertAdmin(ctx);
    const days = Math.min(Math.max(Math.round(args.days), 1), 365);
    const alerts = await ctx.db
      .query("alerts")
      .withIndex("by_creation_time", (q) => q.gte("_creationTime", Date.now() - days * DAY_MS))
      .order("desc")
      .take(HOTSPOT_ALERT_LIMIT);
    return {
      truncated: alerts.length === HOTSPOT_ALERT_LIMIT,
      points: alerts
        .filter((a) => !a.falseAlarm && !a.suspectedSpam)
        .map((a) => ({ lat: a.latitude, lng: a.longitude, category: a.category ?? "unsure" })),
    };
  },
});

// Active SOS with what an admin needs to triage them: stage timings, nearby / nearest responders,
// location quality and flags. Priority is worked out client-side so it updates as time passes.
export const adminActiveAlerts = query({
  args: {},
  handler: async (ctx) => {
    await assertAdmin(ctx);
    const now = Date.now();

    const activeAlerts = await ctx.db
      .query("alerts")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .order("desc")
      .take(50);

    // On-duty responders with a recent location, loaded once and shared by every alert
    const candidates: { userId: Id<"users">; name: string; lat: number; lng: number }[] = [];
    for (const loc of await ctx.db.query("locations").take(500)) {
      if (loc.updatedAt < now - NOTIFY_FRESH_MS) continue;
      const u = await ctx.db.get(loc.userId);
      if (!u?.isAvailable || !u.isActive || u.isAdmin) continue;
      candidates.push({ userId: u._id, name: displayName(u), lat: loc.latitude, lng: loc.longitude });
    }
    const phones = new Map<Id<"users">, string | undefined>();
    const phoneOf = async (id: Id<"users">) => {
      if (!phones.has(id)) phones.set(id, await getUserPhone(ctx, id));
      return phones.get(id);
    };
    const round = (km: number) => Math.round(km * 100) / 100;
    const earliest = (times: (number | undefined)[]) => {
      const t = times.filter((x): x is number => x !== undefined);
      return t.length > 0 ? Math.min(...t) : null;
    };

    const rows = [];
    for (const alert of activeAlerts) {
      const victim = await ctx.db.get(alert.victimId);
      const responses = await ctx.db
        .query("alertResponses")
        .withIndex("by_alertId", (q) => q.eq("alertId", alert._id))
        .take(50);
      const active = responses.filter((r) => r.status === "accepted" || r.status === "arrived");
      const responded = new Set(responses.map((r) => r.responderId as string));

      const firstAcceptAt = earliest(active.map((r) => r.respondedAt));
      const firstArriveAt = earliest(active.map((r) => r.arrivedAt));
      const stage: "waiting" | "en_route" | "arrived" =
        firstArriveAt !== null ? "arrived" : active.length > 0 ? "en_route" : "waiting";

      // Who could still help: on duty, within range, in the alert's audience, not already responded
      const audience = await getAlertAudience(ctx, alert);
      let nearbyCount = 0;
      let nearestAvailable: { name: string; distanceKm: number } | null = null;
      for (const c of candidates) {
        if (c.userId === alert.victimId || responded.has(c.userId)) continue;
        const d = haversineKm(alert.latitude, alert.longitude, c.lat, c.lng);
        if (d > NOTIFY_RADIUS_KM) continue;
        if (audience && !inAudience(audience, c.userId, await phoneOf(c.userId))) continue;
        nearbyCount++;
        if (!nearestAvailable || d < nearestAvailable.distanceKm) nearestAvailable = { name: c.name, distanceKm: d };
      }

      // Closest responder already on this case
      let nearestResponder: { name: string; distanceKm: number; arrived: boolean } | null = null;
      for (const r of active) {
        const loc = await ctx.db
          .query("locations")
          .withIndex("by_userId", (q) => q.eq("userId", r.responderId))
          .unique();
        if (!loc) continue;
        const d = haversineKm(alert.latitude, alert.longitude, loc.latitude, loc.longitude);
        if (nearestResponder && d >= nearestResponder.distanceKm) continue;
        nearestResponder = { name: displayName(await ctx.db.get(r.responderId)), distanceKm: d, arrived: r.status === "arrived" };
      }

      const contactRows = await ctx.db
        .query("contactAlerts")
        .withIndex("by_alertId", (q) => q.eq("alertId", alert._id))
        .take(50);

      rows.push({
        _id:               alert._id as string,
        victimName:        displayName(victim),
        victimEmail:       victim?.email ?? "",
        category:          alert.category ?? null,
        type:              alert.type,
        triggeredAt:       alert.triggeredAt,
        stage,
        stageSince:        stage === "arrived" ? firstArriveAt! : stage === "en_route" ? firstAcceptAt! : alert.triggeredAt,
        firstResponseAt:   earliest(responses.map((r) => r.respondedAt)),
        responderCount:    active.length,
        backedOut:         responses.filter((r) => r.status === "declined").length,
        nearbyCount,
        nearestAvailable:  nearestAvailable && { ...nearestAvailable, distanceKm: round(nearestAvailable.distanceKm) },
        nearestResponder:  nearestResponder && { ...nearestResponder, distanceKm: round(nearestResponder.distanceKm) },
        latitude:          alert.latitude,
        longitude:         alert.longitude,
        locationAccuracy:  alert.locationAccuracy ?? null,
        locationPinned:    alert.locationPinned ?? false,
        locationUpdatedAt: alert.locationUpdatedAt ?? alert.triggeredAt,
        locationNote:      alert.locationNote ?? null,
        suspectedSpam:     alert.suspectedSpam ?? false,
        restricted:        !!(alert.shareWithContacts || alert.shareWithCommunityIds?.length),
        adminNotifiedAt:   alert.adminNotifiedAt ?? null,
        contactsNotified:  contactRows.length,
      });
    }
    return rows;
  },
});

const HISTORY_ALERT_LIMIT = 1000;

// Ended SOS (resolved / cancelled) over the last `days` days, for the alerts History tab.
// Search, filters and paging run client-side over this bounded set.
export const adminAlertHistory = query({
  args: { days: v.number() },
  handler: async (ctx, args) => {
    await assertAdmin(ctx);
    const days = Math.min(Math.max(Math.round(args.days), 1), 365);
    const since = Date.now() - days * DAY_MS;

    const alerts = await ctx.db
      .query("alerts")
      .withIndex("by_creation_time", (q) => q.gte("_creationTime", since))
      .order("desc")
      .take(HISTORY_ALERT_LIMIT);

    // One range read for all responses instead of a query per alert
    const responses = await ctx.db
      .query("alertResponses")
      .withIndex("by_creation_time", (q) => q.gte("_creationTime", since))
      .order("desc")
      .take(HISTORY_ALERT_LIMIT * 3);
    const byAlert = new Map<Id<"alerts">, Doc<"alertResponses">[]>();
    for (const r of responses) byAlert.set(r.alertId, [...(byAlert.get(r.alertId) ?? []), r]);

    const victims = new Map<Id<"users">, Doc<"users"> | null>();
    const rows = [];
    for (const a of alerts) {
      if (a.status === "active") continue;
      if (!victims.has(a.victimId)) victims.set(a.victimId, await ctx.db.get(a.victimId));
      const victim = victims.get(a.victimId) ?? null;
      const rs = byAlert.get(a._id) ?? [];
      const helped = rs.filter((r) => r.status !== "declined");
      const arrivals = helped.map((r) => r.arrivedAt).filter((t): t is number => t !== undefined);
      rows.push({
        _id:            a._id as string,
        victimName:     displayName(victim),
        victimEmail:    victim?.email ?? "",
        category:       a.category ?? null,
        type:           a.type,
        status:         a.status,
        falseAlarm:     a.falseAlarm ?? false,
        suspectedSpam:  a.suspectedSpam ?? false,
        triggeredAt:    a.triggeredAt,
        endedAt:        a.resolvedAt ?? a.cancelledAt ?? null,
        firstAcceptMs:  helped.length > 0 ? Math.min(...helped.map((r) => r.respondedAt)) - a.triggeredAt : null,
        firstArriveMs:  arrivals.length > 0 ? Math.min(...arrivals) - a.triggeredAt : null,
        responderCount: helped.length,
        backedOut:      rs.length - helped.length,
        adminNotified:  a.adminNotifiedAt !== undefined,
      });
    }
    return { truncated: alerts.length === HISTORY_ALERT_LIMIT, rows };
  },
});
