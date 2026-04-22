import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import type { MutationCtx, QueryCtx } from "./_generated/server";

async function getAuthedUser(ctx: QueryCtx | MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Not authenticated.");
  const user = await ctx.db
    .query("users")
    .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();
  if (!user) throw new Error("User not found.");
  return user;
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];
    const user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
      .unique();
    if (!user) return [];
    return await ctx.db
      .query("communities")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .take(50);
  },
});

export const create = mutation({
  args: {
    name:  v.string(),
    emoji: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await getAuthedUser(ctx);
    return await ctx.db.insert("communities", {
      userId:    user._id,
      name:      args.name.trim().slice(0, 50),
      emoji:     args.emoji.slice(0, 8),
      memberIds: [],
    });
  },
});

export const rename = mutation({
  args: {
    id:    v.id("communities"),
    name:  v.string(),
    emoji: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await getAuthedUser(ctx);
    const community = await ctx.db.get(args.id);
    if (!community || community.userId !== user._id) throw new Error("Not authorized.");
    await ctx.db.patch(args.id, {
      name:  args.name.trim().slice(0, 50),
      emoji: args.emoji.slice(0, 8),
    });
  },
});

export const remove = mutation({
  args: { id: v.id("communities") },
  handler: async (ctx, args) => {
    const user = await getAuthedUser(ctx);
    const community = await ctx.db.get(args.id);
    if (!community || community.userId !== user._id) throw new Error("Not authorized.");
    await ctx.db.delete(args.id);
  },
});

export const setMembers = mutation({
  args: {
    id:        v.id("communities"),
    memberIds: v.array(v.id("emergencyContacts")),
  },
  handler: async (ctx, args) => {
    const user = await getAuthedUser(ctx);
    const community = await ctx.db.get(args.id);
    if (!community || community.userId !== user._id) throw new Error("Not authorized.");

    // Enforce one-group-per-contact rule
    const others = await ctx.db
      .query("communities")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .take(50);

    for (const other of others) {
      if (other._id === args.id) continue;
      for (const mid of args.memberIds) {
        if (other.memberIds.includes(mid)) {
          throw new Error(`A contact is already in group "${other.name}".`);
        }
      }
    }

    await ctx.db.patch(args.id, { memberIds: args.memberIds });
  },
});
