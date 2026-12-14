import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { certType } from "./schema";
import { MIN_RESPONDER_AGE, ageFromDob } from "./age";
import { queuePush } from "./contactAlerts";
import { CERT_LABELS, REGISTRATION_BODY, sortCredentials, type CertType } from "./certLabels";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const DAY_MS = 24 * 60 * 60 * 1000;
const REMIND_DAYS = 30;
const MAX_CREDENTIALS = 20;

/** True while the user holds at least one approved, unexpired credential (cheap: no extra reads). */
export function isVerified(user: Doc<"users"> | null) {
  return (user?.verifiedUntil ?? 0) > Date.now();
}

/** The user's approved, unexpired credentials with their expiry, professions first. */
export async function credentialDetails(ctx: QueryCtx, userId: Id<"users">) {
  const now = Date.now();
  const rows = await ctx.db
    .query("certifications")
    .withIndex("by_userId_and_status", (q) => q.eq("userId", userId).eq("status", "approved"))
    .take(MAX_CREDENTIALS);
  const latest = new Map<CertType, number>();
  for (const r of rows) {
    if (r.expiresAt > now && r.expiresAt > (latest.get(r.type) ?? 0)) latest.set(r.type, r.expiresAt);
  }
  return sortCredentials([...latest.keys()]).map((type) => ({ type, expiresAt: latest.get(type)! }));
}

/** Just the credential types, for badges. Empty when the user isn't verified. */
export async function activeCredentials(ctx: QueryCtx, user: Doc<"users"> | null): Promise<CertType[]> {
  if (!user || !isVerified(user)) return [];
  return (await credentialDetails(ctx, user._id)).map((c) => c.type);
}

/** Re-cache users.verifiedUntil as the latest expiry among the user's approved credentials. */
async function refreshVerifiedUntil(ctx: MutationCtx, userId: Id<"users">) {
  const rows = await ctx.db
    .query("certifications")
    .withIndex("by_userId_and_status", (q) => q.eq("userId", userId).eq("status", "approved"))
    .take(MAX_CREDENTIALS);
  const until = Math.max(0, ...rows.map((r) => r.expiresAt));
  await ctx.db.patch(userId, { verifiedUntil: until > Date.now() ? until : undefined });
}

async function getUser(ctx: QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Not authenticated.");
  const user = await ctx.db
    .query("users")
    .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();
  if (!user) throw new Error("User not found.");
  return user;
}

async function getAdmin(ctx: QueryCtx) {
  const user = await getUser(ctx);
  if (!user.isAdmin) throw new Error("Not authorised.");
  return user;
}

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await getUser(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

export const submit = mutation({
  args: {
    type:       certType,
    issuer:     v.string(),
    certNumber: v.string(),
    expiresAt:  v.number(),
    fileId:     v.id("_storage"),
  },
  handler: async (ctx, args) => {
    const user = await getUser(ctx);
    // Professions are always registered with their own body; training certificates name their issuer
    const issuer = REGISTRATION_BODY[args.type] ?? args.issuer.trim().slice(0, 100);
    const certNumber = args.certNumber.trim().slice(0, 60);
    if (!issuer || !certNumber) throw new ConvexError("Enter the issuer and the certificate number.");
    if (args.expiresAt <= Date.now()) throw new ConvexError("This certificate has already expired.");

    const profile = await ctx.db.query("userProfiles").withIndex("by_userId", (q) => q.eq("userId", user._id)).unique();
    const age = ageFromDob(profile?.dateOfBirth);
    if (age === null || age < MIN_RESPONDER_AGE) {
      throw new ConvexError(`Only responders aged ${MIN_RESPONDER_AGE} and above can be verified.`);
    }

    const file = await ctx.db.system.get("_storage", args.fileId);
    if (!file || !file.contentType?.startsWith("image/") || file.size > MAX_FILE_BYTES) {
      throw new ConvexError("Upload a photo of the certificate under 10 MB.");
    }

    // One request per type at a time: a new upload replaces the same type still waiting for review
    const pending = await ctx.db
      .query("certifications")
      .withIndex("by_userId_and_status", (q) => q.eq("userId", user._id).eq("status", "pending"))
      .take(MAX_CREDENTIALS);
    for (const p of pending) {
      if (p.type !== args.type) continue;
      await ctx.storage.delete(p.fileId);
      await ctx.db.delete(p._id);
    }

    await ctx.db.insert("certifications", {
      userId: user._id,
      type: args.type,
      issuer,
      certNumber,
      expiresAt: args.expiresAt,
      fileId: args.fileId,
      status: "pending",
      submittedAt: Date.now(),
    });
  },
});

/**
 * The signed-in user's valid credentials, plus the latest request of each type that still
 * needs their attention (waiting for review, rejected, revoked or expired).
 */
export const getMine = query({
  args: {},
  handler: async (ctx) => {
    // Signed out (e.g. mid sign-out while the tab is still mounted): nothing to show, don't throw
    if (!(await ctx.auth.getUserIdentity())) return null;
    const user = await getUser(ctx);
    const credentials = await credentialDetails(ctx, user._id);
    const valid = new Set(credentials.map((c) => c.type));

    const rows = await ctx.db
      .query("certifications")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .order("desc")
      .take(50);
    const seen = new Set<CertType>();
    const requests = [];
    for (const r of rows) {
      if (seen.has(r.type)) continue; // only the latest of each type
      seen.add(r.type);
      if (r.status === "approved" && valid.has(r.type)) continue; // shown as a credential
      requests.push({
        _id:          r._id,
        type:         r.type,
        issuer:       r.issuer,
        certNumber:   r.certNumber,
        expiresAt:    r.expiresAt,
        status:       r.status === "approved" ? ("expired" as const) : r.status,
        rejectReason: r.rejectReason ?? null,
        submittedAt:  r.submittedAt,
      });
    }
    return { credentials, requests };
  },
});

// ── Admin ─────────────────────────────────────────────────────────────────────

export const adminList = query({
  args: { status: v.union(v.literal("pending"), v.literal("approved"), v.literal("rejected"), v.literal("revoked")) },
  handler: async (ctx, args) => {
    await getAdmin(ctx);
    const rows = await ctx.db
      .query("certifications")
      .withIndex("by_status", (q) => q.eq("status", args.status))
      .order("desc")
      .take(100);
    return await Promise.all(
      rows.map(async (c) => {
        const u = await ctx.db.get(c.userId);
        return {
          _id:          c._id,
          userName:     u ? (!u.name || u.name === "Unknown" ? u.email.split("@")[0] : u.name) : "Deleted user",
          userEmail:    u?.email ?? "",
          type:         c.type,
          issuer:       c.issuer,
          certNumber:   c.certNumber,
          expiresAt:    c.expiresAt,
          status:       c.status,
          rejectReason: c.rejectReason ?? null,
          submittedAt:  c.submittedAt,
          reviewedAt:   c.reviewedAt ?? null,
          needsRecheck: c.needsRecheck ?? false,
          fileUrl:      await ctx.storage.getUrl(c.fileId),
        };
      }),
    );
  },
});

/**
 * Approve (the credential counts until it expires), reject a pending request, revoke an approved
 * one, or mark a migrated approved one as re-checked.
 */
export const adminReview = mutation({
  args: {
    certificationId: v.id("certifications"),
    decision:        v.union(v.literal("approve"), v.literal("reject"), v.literal("revoke"), v.literal("recheck")),
    reason:          v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const admin = await getAdmin(ctx);
    const cert = await ctx.db.get(args.certificationId);
    if (!cert) throw new Error("Request not found.");
    const reason = args.reason?.trim().slice(0, 300) || undefined;
    const label = CERT_LABELS[cert.type];
    const reviewed = { reviewedAt: Date.now(), reviewedBy: admin._id };

    if (args.decision === "approve") {
      if (cert.status !== "pending") throw new Error("Only pending requests can be approved.");
      await ctx.db.patch(cert._id, { status: "approved", ...reviewed });
      await refreshVerifiedUntil(ctx, cert.userId);
      await queuePush(ctx, [cert.userId], {
        title: "You're a verified responder",
        body: `Your ${label} was approved. Victims will now see it on your badge.`,
      });
      return;
    }

    if (args.decision === "recheck") {
      if (cert.status !== "approved") throw new Error("Only approved credentials can be marked as re-checked.");
      await ctx.db.patch(cert._id, { needsRecheck: false, ...reviewed });
      return;
    }

    if (!reason) throw new Error("Give a reason so the user knows what to fix.");
    if (args.decision === "reject") {
      if (cert.status !== "pending") throw new Error("Only pending requests can be rejected.");
      await ctx.db.patch(cert._id, { status: "rejected", rejectReason: reason, ...reviewed });
      await queuePush(ctx, [cert.userId], {
        title: `${label} not approved`,
        body: `Reason: ${reason}. Open Verified responder in Account to upload it again.`,
      });
      return;
    }

    if (cert.status !== "approved") throw new Error("Only approved credentials can be revoked.");
    await ctx.db.patch(cert._id, { status: "revoked", rejectReason: reason, ...reviewed });
    await refreshVerifiedUntil(ctx, cert.userId);
    await queuePush(ctx, [cert.userId], {
      title: `${label} removed from your badge`,
      body: `Reason: ${reason}`,
    });
  },
});

/** Daily: tell responders a credential expires in 30 days (one day's window = one reminder each). */
export const remindExpiring = internalMutation({
  args: {},
  handler: async (ctx) => {
    const from = Date.now() + (REMIND_DAYS - 1) * DAY_MS;
    const certs = await ctx.db
      .query("certifications")
      .withIndex("by_status_and_expiresAt", (q) =>
        q.eq("status", "approved").gte("expiresAt", from).lt("expiresAt", from + DAY_MS))
      .take(500);
    for (const c of certs) {
      await queuePush(ctx, [c.userId], {
        title: "Your certificate expires soon",
        body: `Your ${CERT_LABELS[c.type]} ends in ${REMIND_DAYS} days. Upload the renewed one in Account → Verified responder.`,
      });
    }
  },
});
