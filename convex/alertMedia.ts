import { internalMutation, mutation, query, type QueryCtx } from "./_generated/server";
import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { getAlertForResponder } from "./alerts";
import { queuePush } from "./contactAlerts";

export const MAX_CLIPS = 3;
const MAX_FILE_BYTES = 100 * 1024 * 1024;
const KEEP_MS = 30 * 24 * 60 * 60 * 1000;

/** The alert, if the signed-in user is its victim (else null). */
async function getOwnAlert(ctx: QueryCtx, alertId: Id<"alerts">) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  const user = await ctx.db
    .query("users")
    .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();
  const alert = await ctx.db.get(alertId);
  return user && alert?.victimId === user._id ? alert : null;
}

export const generateUploadUrl = mutation({
  args: { alertId: v.id("alerts") },
  handler: async (ctx, args) => {
    if (!(await getOwnAlert(ctx, args.alertId))) throw new Error("Not authorised.");
    return await ctx.storage.generateUploadUrl();
  },
});

/** Victim attaches a recorded clip to their active SOS; accepted responders are told. */
export const addRecording = mutation({
  args: { alertId: v.id("alerts"), fileId: v.id("_storage") },
  handler: async (ctx, args) => {
    const alert = await getOwnAlert(ctx, args.alertId);
    const file = await ctx.db.system.get("_storage", args.fileId);
    const existing = await ctx.db
      .query("alertMedia")
      .withIndex("by_alertId", (q) => q.eq("alertId", args.alertId))
      .take(MAX_CLIPS);
    // Anything we won't keep is removed straight away, so no stray files stay in storage
    const problem =
      !alert ? "Not authorised."
      : alert.status !== "active" ? "This SOS has already ended."
      : existing.length >= MAX_CLIPS ? `You can send up to ${MAX_CLIPS} recordings.`
      : !file || !file.contentType?.startsWith("video/") || file.size > MAX_FILE_BYTES ? "The recording could not be used."
      : null;
    if (problem) {
      if (file) await ctx.storage.delete(args.fileId);
      throw new ConvexError(problem);
    }

    await ctx.db.insert("alertMedia", { alertId: args.alertId, fileId: args.fileId, uploadedAt: Date.now() });

    const responses = await ctx.db
      .query("alertResponses")
      .withIndex("by_alertId", (q) => q.eq("alertId", args.alertId))
      .take(50);
    const responderIds = responses.filter((r) => r.status === "accepted" || r.status === "arrived").map((r) => r.responderId);
    await queuePush(ctx, responderIds, {
      title: "New video from the victim",
      body: "Open Victim details to see and hear their surroundings.",
    });
  },
});

/** Clips for the victim or an accepted responder, oldest first (empty for anyone else). */
export const list = query({
  args: { alertId: v.id("alerts") },
  handler: async (ctx, args) => {
    const allowed = (await getOwnAlert(ctx, args.alertId)) ?? (await getAlertForResponder(ctx, args.alertId));
    if (!allowed) return [];
    const clips = await ctx.db
      .query("alertMedia")
      .withIndex("by_alertId", (q) => q.eq("alertId", args.alertId))
      .take(MAX_CLIPS);
    return await Promise.all(
      clips.map(async (c) => ({ _id: c._id, uploadedAt: c.uploadedAt, url: await ctx.storage.getUrl(c.fileId) })),
    );
  },
});

/** Daily: delete recordings older than 30 days (bystanders appear in them). */
export const cleanup = internalMutation({
  args: {},
  handler: async (ctx) => {
    const old = await ctx.db
      .query("alertMedia")
      .withIndex("by_uploadedAt", (q) => q.lt("uploadedAt", Date.now() - KEEP_MS))
      .take(200);
    for (const c of old) {
      await ctx.storage.delete(c.fileId);
      await ctx.db.delete(c._id);
    }
  },
});
