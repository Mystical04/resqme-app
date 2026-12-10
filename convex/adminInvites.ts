import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { action, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";

const INVITE_DAYS = 7;
const CLERK_API = "https://api.clerk.com/v1";

async function getAdmin(ctx: QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Not authenticated.");
  const caller = await ctx.db
    .query("users")
    .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();
  if (!caller?.isAdmin) throw new Error("Not authorised.");
  return caller;
}

function clerkSecret() {
  const secret = process.env.CLERK_SECRET_KEY;
  if (!secret) throw new Error("CLERK_SECRET_KEY not set in Convex environment.");
  return secret;
}

// Pending invitations, newest first
export const list = query({
  args: {},
  handler: async (ctx) => {
    await getAdmin(ctx);
    const invites = await ctx.db.query("adminInvites").order("desc").take(50);
    return await Promise.all(
      invites.map(async (i) => {
        const by = await ctx.db.get(i.invitedBy);
        return {
          _id: i._id,
          email: i.email,
          sentAt: i._creationTime,
          expiresAt: i.expiresAt,
          invitedByName: by?.name || by?.email || "Unknown",
        };
      }),
    );
  },
});

export const callerAdminId = internalQuery({
  args: {},
  handler: async (ctx): Promise<Id<"users">> => (await getAdmin(ctx))._id,
});

export const getInvite = internalQuery({
  args: { inviteId: v.id("adminInvites") },
  handler: async (ctx, { inviteId }) => {
    await getAdmin(ctx);
    return await ctx.db.get(inviteId);
  },
});

export const record = internalMutation({
  args: { email: v.string(), invitedBy: v.id("users"), clerkInvitationId: v.string(), expiresAt: v.number() },
  handler: async (ctx, args) => {
    // One pending invite per email: a resend replaces the old row
    const old = await ctx.db
      .query("adminInvites")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .take(10);
    for (const o of old) await ctx.db.delete(o._id);
    await ctx.db.insert("adminInvites", args);
  },
});

export const remove = internalMutation({
  args: { inviteId: v.id("adminInvites") },
  handler: async (ctx, { inviteId }) => {
    if (await ctx.db.get(inviteId)) await ctx.db.delete(inviteId);
  },
});

// Emails a Clerk invitation; the link opens the admin site's sign-up page (redirectUrl)
export const create = action({
  args: { email: v.string(), redirectUrl: v.string() },
  handler: async (ctx, args) => {
    const invitedBy: Id<"users"> = await ctx.runQuery(internal.adminInvites.callerAdminId, {});
    const email = args.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ConvexError("Enter a valid email address.");
    if (!/^https?:\/\//.test(args.redirectUrl)) throw new Error("Invalid redirect URL.");

    const res = await fetch(`${CLERK_API}/invitations`, {
      method: "POST",
      headers: { Authorization: `Bearer ${clerkSecret()}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        email_address: email,
        redirect_url: args.redirectUrl,
        expires_in_days: INVITE_DAYS,
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      if (text.includes("form_identifier_exists")) {
        throw new ConvexError("This email already has a ResQMe account. Make it an admin from the Users list instead.");
      }
      if (text.includes("duplicate_record")) {
        throw new ConvexError("An invitation is already pending for this email. Cancel it to send a new one.");
      }
      console.error("Clerk invitation failed:", text);
      throw new ConvexError("Couldn't send the invitation. Please try again.");
    }
    const invitation = (await res.json()) as { id: string };

    await ctx.runMutation(internal.adminInvites.record, {
      email,
      invitedBy,
      clerkInvitationId: invitation.id,
      expiresAt: Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000,
    });
  },
});

// Cancels the emailed link and the pending admin grant
export const revoke = action({
  args: { inviteId: v.id("adminInvites") },
  handler: async (ctx, { inviteId }) => {
    const invite = await ctx.runQuery(internal.adminInvites.getInvite, { inviteId });
    if (!invite) return;
    // Fails if the link was already used or expired; the row is removed either way
    await fetch(`${CLERK_API}/invitations/${invite.clerkInvitationId}/revoke`, {
      method: "POST",
      headers: { Authorization: `Bearer ${clerkSecret()}` },
    });
    await ctx.runMutation(internal.adminInvites.remove, { inviteId });
  },
});

// Called by the admin site when a signed-in account isn't an admin yet: if this email has a
// pending invite, make the account an admin. Clerk verified the email through the invitation link.
export const claim = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity?.email || identity.emailVerified === false) return false;
    const email = identity.email.toLowerCase();

    const invite = await ctx.db
      .query("adminInvites")
      .withIndex("by_email", (q) => q.eq("email", email))
      .first();
    if (!invite || invite.expiresAt < Date.now()) return false;

    const existing = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, { isAdmin: true, lastLoginAt: Date.now() });
    } else {
      await ctx.db.insert("users", {
        tokenIdentifier: identity.tokenIdentifier,
        name:            identity.name ?? email.split("@")[0],
        email,
        isAdmin:         true,
        isActive:        true,
        isAvailable:     false,
        lastLoginAt:     Date.now(),
      });
    }
    await ctx.db.delete(invite._id);
    return true;
  },
});
