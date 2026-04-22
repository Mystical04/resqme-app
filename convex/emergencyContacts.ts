import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const list = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];

    const user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();
    if (!user) return [];

    return await ctx.db
      .query("emergencyContacts")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .take(50);
  },
});

export const add = mutation({
  args: {
    name:           v.string(),
    phoneNumber:    v.string(),
    phoneContactId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated.");

    const user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();
    if (!user) throw new Error("User not found.");

    return await ctx.db.insert("emergencyContacts", {
      userId:         user._id,
      name:           args.name.trim().slice(0, 100),
      phoneNumber:    args.phoneNumber.trim().slice(0, 30),
      phoneContactId: args.phoneContactId,
    });
  },
});

export const remove = mutation({
  args: { id: v.id("emergencyContacts") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated.");

    const user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();
    if (!user) throw new Error("User not found.");

    const contact = await ctx.db.get(args.id);
    if (!contact || contact.userId !== user._id) throw new Error("Not authorized.");

    await ctx.db.delete(args.id);
  },
});
