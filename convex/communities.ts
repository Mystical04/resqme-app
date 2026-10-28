import { internalMutation, mutation, query } from "./_generated/server";
import { ConvexError, v } from "convex/values";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { MAX_COMMUNITIES } from "./limits";
import { normalizePhone } from "./phone";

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

// ResQMe accounts (other than the owner) whose profile phone matches the contact.
async function findContactAccounts(ctx: QueryCtx, contact: Doc<"emergencyContacts">) {
  const normalizedPhone = normalizePhone(contact.phoneNumber);
  if (!normalizedPhone) return [];
  const profiles = await ctx.db
    .query("userProfiles")
    .withIndex("by_normalizedPhone", (q) => q.eq("normalizedPhone", normalizedPhone))
    .take(5);
  return profiles.map((p) => p.userId).filter((id) => id !== contact.userId);
}

// Create pending invites for a contact newly added to a community. Returns false if not on ResQMe.
async function inviteContact(ctx: MutationCtx, communityId: Id<"communities">, contact: Doc<"emergencyContacts">) {
  const accounts = await findContactAccounts(ctx, contact);
  for (const inviteeId of accounts) {
    await ctx.db.insert("communityInvites", { communityId, contactId: contact._id, inviteeId, status: "pending" });
  }
  return accounts.length > 0;
}

async function deleteContactInvites(ctx: MutationCtx, communityId: Id<"communities">, contactId: Id<"emergencyContacts">) {
  const invites = await ctx.db
    .query("communityInvites")
    .withIndex("by_contactId", (q) => q.eq("contactId", contactId))
    .take(20);
  for (const inv of invites) {
    if (inv.communityId === communityId) await ctx.db.delete(inv._id);
  }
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
    const communities = await ctx.db
      .query("communities")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .take(50);

    // Members whose invite has not been accepted yet
    return await Promise.all(
      communities.map(async (c) => {
        const invites = await ctx.db
          .query("communityInvites")
          .withIndex("by_communityId", (q) => q.eq("communityId", c._id))
          .take(100);
        const accepted = new Set(invites.filter((i) => i.status === "accepted").map((i) => i.contactId));
        return { ...c, pendingMemberIds: c.memberIds.filter((m) => !accepted.has(m)) };
      }),
    );
  },
});

export const create = mutation({
  args: {
    name:  v.string(),
    emoji: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await getAuthedUser(ctx);
    const existing = await ctx.db
      .query("communities")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .take(MAX_COMMUNITIES);
    if (existing.length >= MAX_COMMUNITIES) {
      throw new ConvexError(`You can have up to ${MAX_COMMUNITIES} communities. Delete one to create another.`);
    }
    if (!args.name.trim()) throw new ConvexError("Please give the community a name.");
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
    const invites = await ctx.db
      .query("communityInvites")
      .withIndex("by_communityId", (q) => q.eq("communityId", args.id))
      .take(100);
    for (const inv of invites) await ctx.db.delete(inv._id);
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
          throw new ConvexError(`A contact is already in the group "${other.name}". Remove them there first.`);
        }
      }
    }

    // Removed members lose their invites; added members get invited (must be on ResQMe)
    for (const mid of community.memberIds) {
      if (!args.memberIds.includes(mid)) await deleteContactInvites(ctx, args.id, mid);
    }
    for (const mid of args.memberIds) {
      if (community.memberIds.includes(mid)) continue;
      const contact = await ctx.db.get(mid);
      if (!contact || contact.userId !== user._id) throw new Error("Not authorized.");
      if (!(await inviteContact(ctx, args.id, contact))) {
        throw new ConvexError(`${contact.name} is not on ResQMe yet, so they can't be added to a group.`);
      }
    }

    await ctx.db.patch(args.id, { memberIds: args.memberIds });
  },
});

// Invitations to other users' communities: pending ones to accept/reject, accepted ones to leave.
export const listMyInvites = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];
    const user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
      .unique();
    if (!user) return [];

    const invites = [
      ...(await ctx.db
        .query("communityInvites")
        .withIndex("by_inviteeId_and_status", (q) => q.eq("inviteeId", user._id).eq("status", "pending"))
        .take(50)),
      ...(await ctx.db
        .query("communityInvites")
        .withIndex("by_inviteeId_and_status", (q) => q.eq("inviteeId", user._id).eq("status", "accepted"))
        .take(50)),
    ];

    const results = [];
    for (const inv of invites) {
      const community = await ctx.db.get(inv.communityId);
      if (!community) continue;
      const owner = await ctx.db.get(community.userId);
      const ownerName = !owner?.name || owner.name === "Unknown"
        ? (owner?.email?.split("@")[0] ?? "Unknown")
        : owner.name;
      results.push({
        _id:           inv._id,
        communityId:   inv.communityId,
        status:        inv.status,
        communityName: community.name,
        emoji:         community.emoji,
        ownerName,
      });
    }
    return results;
  },
});

// Owner + accepted members of a community. Only the owner and accepted members may view it.
// Names only — no phone numbers, and pending invitees are not listed.
export const getMembers = query({
  args: { communityId: v.id("communities") },
  handler: async (ctx, args) => {
    // Return null (not throw) when signed out: a throwing query would crash the screen
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;
    const user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
      .unique();
    if (!user) return null;
    const community = await ctx.db.get(args.communityId);
    if (!community) return null;

    const invites = await ctx.db
      .query("communityInvites")
      .withIndex("by_communityId", (q) => q.eq("communityId", args.communityId))
      .take(100);
    const acceptedIds = invites.filter((i) => i.status === "accepted").map((i) => i.inviteeId);
    if (community.userId !== user._id && !acceptedIds.includes(user._id)) return null;

    const displayName = (u: Doc<"users"> | null) =>
      !u?.name || u.name === "Unknown" ? (u?.email?.split("@")[0] ?? "Unknown") : u.name;

    const members = [{ userId: community.userId, name: displayName(await ctx.db.get(community.userId)), isOwner: true }];
    for (const id of new Set(acceptedIds)) {
      members.push({ userId: id, name: displayName(await ctx.db.get(id)), isOwner: false });
    }
    return {
      name:  community.name,
      emoji: community.emoji,
      members: members.map((m) => ({ ...m, isYou: m.userId === user._id })),
    };
  },
});

// Accept a pending invite, or reject / leave (removes you from the community).
export const respondToInvite = mutation({
  args: { inviteId: v.id("communityInvites"), accept: v.boolean() },
  handler: async (ctx, args) => {
    const user = await getAuthedUser(ctx);
    const invite = await ctx.db.get(args.inviteId);
    if (!invite || invite.inviteeId !== user._id) throw new Error("Not authorized.");

    if (args.accept) {
      await ctx.db.patch(invite._id, { status: "accepted" });
      return;
    }

    await ctx.db.delete(invite._id);
    // Drop the contact from the community unless another account with that number is still invited
    const others = await ctx.db
      .query("communityInvites")
      .withIndex("by_contactId", (q) => q.eq("contactId", invite.contactId))
      .take(20);
    if (others.some((o) => o.communityId === invite.communityId)) return;
    const community = await ctx.db.get(invite.communityId);
    if (community) {
      await ctx.db.patch(community._id, {
        memberIds: community.memberIds.filter((m) => m !== invite.contactId),
      });
    }
  },
});

// One-off: existing members (added before invites existed) become pending invites;
// members not on ResQMe are removed from the community (they stay emergency contacts).
// Run with: npx convex run communities:convertMembersToInvites
export const convertMembersToInvites = internalMutation({
  args: {},
  handler: async (ctx) => {
    let invited = 0;
    let removed = 0;
    for await (const community of ctx.db.query("communities")) {
      const existing = await ctx.db
        .query("communityInvites")
        .withIndex("by_communityId", (q) => q.eq("communityId", community._id))
        .take(100);
      const kept: Id<"emergencyContacts">[] = [];
      for (const mid of community.memberIds) {
        if (existing.some((i) => i.contactId === mid)) { kept.push(mid); continue; }
        const contact = await ctx.db.get(mid);
        if (contact && (await inviteContact(ctx, community._id, contact))) {
          kept.push(mid);
          invited++;
        } else {
          removed++;
        }
      }
      if (kept.length !== community.memberIds.length) {
        await ctx.db.patch(community._id, { memberIds: kept });
      }
    }
    return { invited, removed };
  },
});
