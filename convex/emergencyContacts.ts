import { mutation, query } from "./_generated/server";
import { ConvexError, v } from "convex/values";
import { MAX_EMERGENCY_CONTACTS } from "./limits";
import { normalizePhone } from "./phone";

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

    const contacts = await ctx.db
      .query("emergencyContacts")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .take(50);

    // onResQMe: another account has this number on its profile, so it can receive shared SOS alerts
    return await Promise.all(
      contacts.map(async (contact) => {
        const normalizedPhone = normalizePhone(contact.phoneNumber);
        const matches = normalizedPhone
          ? await ctx.db
              .query("userProfiles")
              .withIndex("by_normalizedPhone", (q) => q.eq("normalizedPhone", normalizedPhone))
              .take(5)
          : [];
        return { ...contact, onResQMe: matches.some((p) => p.userId !== user._id) };
      }),
    );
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

    const existing = await ctx.db
      .query("emergencyContacts")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .take(MAX_EMERGENCY_CONTACTS);
    if (existing.length >= MAX_EMERGENCY_CONTACTS) {
      throw new ConvexError(`You can have up to ${MAX_EMERGENCY_CONTACTS} emergency contacts. Remove one to add another.`);
    }
    if (args.phoneContactId && existing.some((c) => c.phoneContactId === args.phoneContactId)) {
      throw new ConvexError("This contact is already in your emergency contacts.");
    }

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

    // Also take them out of any community (and its invites) so they lose access to community SOS alerts
    const invites = await ctx.db
      .query("communityInvites")
      .withIndex("by_contactId", (q) => q.eq("contactId", args.id))
      .take(20);
    for (const inv of invites) await ctx.db.delete(inv._id);
    const communities = await ctx.db
      .query("communities")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .take(50);
    for (const c of communities) {
      if (c.memberIds.includes(args.id)) {
        await ctx.db.patch(c._id, { memberIds: c.memberIds.filter((m) => m !== args.id) });
      }
    }

    await ctx.db.delete(args.id);
  },
});
