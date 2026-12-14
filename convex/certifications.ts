import { internalMutation, mutation, query, type QueryCtx } from "./_generated/server";
import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { certType } from "./schema";
import { MIN_RESPONDER_AGE, ageFromDob } from "./age";
import { queuePush } from "./contactAlerts";
import { CERT_LABELS } from "./certLabels";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const DAY_MS = 24 * 60 * 60 * 1000;
const REMIND_DAYS = 30;

/** The user's badge type while their approved certificate is still valid, else null. */
export function activeVerification(user: Doc<"users"> | null) {
  return user?.verifiedType && (user.verifiedUntil ?? 0) > Date.now() ? user.verifiedType : null;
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
    const issuer = args.issuer.trim().slice(0, 100);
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

    // One request at a time: a new upload replaces the one still waiting for review
    const pending = await ctx.db
      .query("certifications")
      .withIndex("by_userId_and_status", (q) => q.eq("userId", user._id).eq("status", "pending"))
      .take(5);
    for (const p of pending) {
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

/** The signed-in user's badge and latest request, for the Verified responder page. */
export const getMine = query({
  args: {},
  handler: async (ctx) => {
    // Signed out (e.g. mid sign-out while the tab is still mounted): nothing to show, don't throw
    if (!(await ctx.auth.getUserIdentity())) return null;
    const user = await getUser(ctx);
    const latest = await ctx.db
      .query("certifications")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .order("desc")
      .first();
    return {
      verifiedType:  activeVerification(user),
      verifiedUntil: user.verifiedUntil ?? null,
      latest: latest && {
        type:         latest.type,
        issuer:       latest.issuer,
        certNumber:   latest.certNumber,
        expiresAt:    latest.expiresAt,
        status:       latest.status,
        rejectReason: latest.rejectReason ?? null,
        submittedAt:  latest.submittedAt,
        fileUrl:      await ctx.storage.getUrl(latest.fileId),
      },
    };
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
          fileUrl:      await ctx.storage.getUrl(c.fileId),
        };
      }),
    );
  },
});

/** Approve (gives the badge until the certificate expires), reject a pending request, or revoke an approved one. */
export const adminReview = mutation({
  args: {
    certificationId: v.id("certifications"),
    decision:        v.union(v.literal("approve"), v.literal("reject"), v.literal("revoke")),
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
      await ctx.db.patch(cert.userId, { verifiedType: cert.type, verifiedUntil: cert.expiresAt });
      await queuePush(ctx, [cert.userId], {
        title: "You're a verified responder",
        body: `Your ${label} certificate was approved. Victims will now see your badge.`,
      });
      return;
    }

    if (!reason) throw new Error("Give a reason so the user knows what to fix.");
    if (args.decision === "reject") {
      if (cert.status !== "pending") throw new Error("Only pending requests can be rejected.");
      await ctx.db.patch(cert._id, { status: "rejected", rejectReason: reason, ...reviewed });
      await queuePush(ctx, [cert.userId], {
        title: "Certificate not approved",
        body: `Reason: ${reason}. Open Verified responder in Account to upload it again.`,
      });
      return;
    }

    if (cert.status !== "approved") throw new Error("Only approved certificates can be revoked.");
    await ctx.db.patch(cert._id, { status: "revoked", rejectReason: reason, ...reviewed });
    const user = await ctx.db.get(cert.userId);
    // Only remove the badge this certificate gave (a newer approved one keeps its own)
    if (user && user.verifiedType === cert.type && user.verifiedUntil === cert.expiresAt) {
      await ctx.db.patch(user._id, { verifiedType: undefined, verifiedUntil: undefined });
    }
    await queuePush(ctx, [cert.userId], {
      title: "Verified badge removed",
      body: `Reason: ${reason}`,
    });
  },
});

/** Daily: tell verified responders their certificate expires in 30 days (one day's window = one reminder each). */
export const remindExpiring = internalMutation({
  args: {},
  handler: async (ctx) => {
    const from = Date.now() + (REMIND_DAYS - 1) * DAY_MS;
    const users = await ctx.db
      .query("users")
      .withIndex("by_verifiedUntil", (q) => q.gte("verifiedUntil", from).lt("verifiedUntil", from + DAY_MS))
      .take(500);
    for (const u of users) {
      if (!u.verifiedType) continue;
      await queuePush(ctx, [u._id], {
        title: "Your certificate expires soon",
        body: `Your ${CERT_LABELS[u.verifiedType]} badge ends in ${REMIND_DAYS} days. Upload your renewed certificate in Account → Verified responder.`,
      });
    }
  },
});
