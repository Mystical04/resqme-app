import { mutation, query, action, internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { normalizePhone } from "./phone";
import { MIN_ACCOUNT_AGE, MIN_RESPONDER_AGE, ageFromDob } from "./age";
import { credentialDetails, isVerified } from "./certifications";
import { RESPONDER_TERMS_VERSION } from "./responderTerms";

export const upsertUser = mutation({
  // phoneNumber / dateOfBirth: entered at sign-up (Clerk unsafeMetadata). Only fill empty profile fields.
  args: { phoneNumber: v.optional(v.string()), dateOfBirth: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("upsertUser called without an authenticated identity.");
    }

    const existing = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();

    const now = Date.now();

    const savePhone = async (userId: Id<"users">) => {
      const phoneNumber = args.phoneNumber?.trim().slice(0, 30);
      // The sign-up form already enforces the minimum age; never store an invalid one
      const age = ageFromDob(args.dateOfBirth);
      const dateOfBirth = age !== null && age >= MIN_ACCOUNT_AGE ? args.dateOfBirth : undefined;
      if (!phoneNumber && !dateOfBirth) return;
      const profile = await ctx.db
        .query("userProfiles")
        .withIndex("by_userId", (q) => q.eq("userId", userId))
        .unique();
      const fields = {
        ...(phoneNumber && !profile?.phoneNumber
          ? { phoneNumber, normalizedPhone: normalizePhone(phoneNumber) }
          : {}),
        ...(dateOfBirth && !profile?.dateOfBirth ? { dateOfBirth } : {}),
      };
      if (!profile) await ctx.db.insert("userProfiles", { userId, ...fields });
      else if (Object.keys(fields).length > 0) await ctx.db.patch(profile._id, fields);
    };

    if (existing !== null) {
      await ctx.db.patch(existing._id, {
        email:       identity.email ?? existing.email,
        lastLoginAt: now,
      });
      await savePhone(existing._id);
      return existing._id;
    }

    const userId = await ctx.db.insert("users", {
      tokenIdentifier: identity.tokenIdentifier,
      name:            identity.name ?? identity.email?.split("@")[0] ?? "Responder",
      email:           identity.email ?? "",
      isAdmin:         false,
      isActive:        true,
      isAvailable:     false,
      lastLoginAt:     now,
    });
    await savePhone(userId);

    return userId;
  },
});

export const getCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;

    return await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();
  },
});

/**
 * Returns tokenIdentifier + app settings for the current user.
 * Used by context providers (SosTimer, FallTimer, FallDetection) so they can
 * subscribe to settings changes without reading the full user document.
 */
export const getSettings = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;

    const user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();
    if (!user) return null;

    const settings = await ctx.db
      .query("userSettings")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .unique();

    return {
      tokenIdentifier:         user.tokenIdentifier,
      fallDetectionEnabled:    settings?.fallDetectionEnabled,
      appNotificationsEnabled: settings?.appNotificationsEnabled,
      sosTimer:                settings?.sosTimer,
      fallTimer:               settings?.fallTimer,
    };
  },
});

/**
 * Returns personal profile fields for the current user.
 * Used by the Account screen and Digital Medical ID screens.
 */
export const getProfile = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;

    const user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();
    if (!user) return null;

    return await ctx.db
      .query("userProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .unique();
  },
});

export const setAvailability = mutation({
  args: { isAvailable: v.boolean() },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated.");

    const user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();

    if (!user) throw new Error("User record not found.");

    if (args.isAvailable) {
      const profile = await ctx.db
        .query("userProfiles")
        .withIndex("by_userId", (q) => q.eq("userId", user._id))
        .unique();
      const age = ageFromDob(profile?.dateOfBirth);
      if (age === null) {
        throw new ConvexError("Add your date of birth in Account → Edit info before going on Responder Duty.");
      }
      if (age < MIN_RESPONDER_AGE) {
        throw new ConvexError(`Responder Duty is only for users aged ${MIN_RESPONDER_AGE} and above.`);
      }
      if ((user.responderAckVersion ?? 0) < RESPONDER_TERMS_VERSION) {
        throw new ConvexError("Read and accept the responder terms before going on Responder Duty.");
      }
    }

    await ctx.db.patch(user._id, { isAvailable: args.isAvailable });
  },
});

/** Records that the user accepted the current responder terms (needed before Responder Duty). */
export const acceptResponderTerms = mutation({
  args: { version: v.number() },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated.");
    const user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
      .unique();
    if (!user) throw new Error("User record not found.");
    // Only the wording the app showed counts; an outdated app must show the new wording first
    if (args.version !== RESPONDER_TERMS_VERSION) throw new ConvexError("These terms have been updated. Update the app and try again.");
    await ctx.db.patch(user._id, { responderAckVersion: args.version, responderAckAt: Date.now() });
  },
});

export const updateProfile = mutation({
  args: {
    name:        v.optional(v.string()),
    phoneNumber: v.optional(v.string()),
    citizenship: v.optional(v.string()),
    dateOfBirth: v.optional(v.string()),
    gender:      v.optional(v.string()),
    ethnicity:   v.optional(v.string()),
    address:     v.optional(v.string()),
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

    if (!user) throw new Error("User record not found.");

    if (args.dateOfBirth !== undefined) {
      const age = ageFromDob(args.dateOfBirth);
      if (age === null || age > 120) throw new ConvexError("Please enter a valid date of birth.");
      if (age < MIN_ACCOUNT_AGE) {
        throw new ConvexError(
          `ResQMe accounts are for users aged ${MIN_ACCOUNT_AGE} and above. Please ask a parent or guardian.`,
        );
      }
      // Under-18s can't stay on Responder Duty
      if (age < MIN_RESPONDER_AGE && user.isAvailable) await ctx.db.patch(user._id, { isAvailable: false });
    }

    const { name, ...fields } = args;
    const profileFields = fields.phoneNumber !== undefined
      ? { ...fields, normalizedPhone: normalizePhone(fields.phoneNumber) }
      : fields;

    if (name !== undefined) {
      await ctx.db.patch(user._id, { name });
    }

    const hasProfileFields = Object.values(profileFields).some((v) => v !== undefined);
    if (hasProfileFields) {
      const existing = await ctx.db
        .query("userProfiles")
        .withIndex("by_userId", (q) => q.eq("userId", user._id))
        .unique();

      if (existing) {
        await ctx.db.patch(existing._id, profileFields);
      } else {
        await ctx.db.insert("userProfiles", { userId: user._id, ...profileFields });
      }
    }
  },
});

export const updateSettings = mutation({
  args: {
    fallDetectionEnabled:    v.optional(v.boolean()),
    appNotificationsEnabled: v.optional(v.boolean()),
    sosTimer:                v.optional(v.number()),
    fallTimer:               v.optional(v.number()),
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

    if (!user) throw new Error("User record not found.");

    const existing = await ctx.db
      .query("userSettings")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, args);
    } else {
      await ctx.db.insert("userSettings", { userId: user._id, ...args });
    }
  },
});

/**
 * Registers or updates the Expo push token for the calling device.
 * One row per (user, token) in userDevices — so a user logged in on two
 * devices keeps both tokens and receives notifications on both.
 * If the same token reappears (e.g. reinstall on same device), we update
 * the userId in case the user switched accounts on that device.
 */
export const updatePushToken = mutation({
  args: { pushToken: v.string() },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated.");

    const user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();

    if (!user) throw new Error("User record not found.");

    const existingDevice = await ctx.db
      .query("userDevices")
      .withIndex("by_pushToken", (q) => q.eq("pushToken", args.pushToken))
      .unique();

    if (existingDevice) {
      await ctx.db.patch(existingDevice._id, { userId: user._id, updatedAt: Date.now() });
    } else {
      await ctx.db.insert("userDevices", {
        userId:    user._id,
        pushToken: args.pushToken,
        updatedAt: Date.now(),
      });
    }
  },
});

/** Saves (or clears) the link to the user's profile picture, which Clerk hosts. */
export const setProfileImage = mutation({
  args: { imageUrl: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated.");
    const user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
      .unique();
    if (!user) throw new Error("User record not found.");
    // Only images uploaded through Clerk, never arbitrary links
    if (args.imageUrl !== undefined && !args.imageUrl.startsWith("https://img.clerk.com/")) {
      throw new ConvexError("This picture can't be used. Please choose another one.");
    }
    await ctx.db.patch(user._id, { imageUrl: args.imageUrl });
  },
});

/**
 * Called on sign-out so a shared or handed-over phone stops receiving this account's
 * notifications. No auth needed (the session is already gone); the token itself is the secret.
 */
export const removePushToken = mutation({
  args: { pushToken: v.string() },
  handler: async (ctx, args) => {
    const devices = await ctx.db
      .query("userDevices")
      .withIndex("by_pushToken", (q) => q.eq("pushToken", args.pushToken))
      .take(5);
    for (const d of devices) await ctx.db.delete(d._id);
  },
});

export const listAll = query({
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

    const users = await ctx.db.query("users").order("desc").take(200);

    const activeAlerts = await ctx.db
      .query("alerts")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .take(100);

    const victimIds = new Set(activeAlerts.map((a) => a.victimId));

    const respondingIds = new Set<string>();
    for (const alert of activeAlerts) {
      const responses = await ctx.db
        .query("alertResponses")
        .withIndex("by_alertId", (q) => q.eq("alertId", alert._id))
        .take(50);
      for (const r of responses) {
        if (r.status === "accepted" || r.status === "arrived") {
          respondingIds.add(r.responderId);
        }
      }
    }

    return await Promise.all(
      users.map(async (user) => {
        const profile = await ctx.db
          .query("userProfiles")
          .withIndex("by_userId", (q) => q.eq("userId", user._id))
          .unique();
        const ownAlerts = await ctx.db
          .query("alerts")
          .withIndex("by_victimId", (q) => q.eq("victimId", user._id))
          .order("desc")
          .take(50);

        return {
          _id:          user._id,
          name:         user.name,
          email:        user.email,
          isAdmin:      user.isAdmin,
          isActive:     user.isActive,
          isAvailable:  user.isAvailable,
          lastLoginAt:  user.lastLoginAt ?? null,
          spamLockedUntil: user.spamLockedUntil ?? null,
          blockedReason:   user.blockedReason ?? null,
          blockedAt:       user.blockedAt ?? null,
          spamLockCount:   user.spamLockCount ?? 0,
          // Every valid credential with its expiry, professions first
          credentials:     isVerified(user) ? await credentialDetails(ctx, user._id) : [],
          isVictim:     victimIds.has(user._id),
          isResponding: respondingIds.has(user._id),
          address:      profile?.address     ?? null,
          phoneNumber:  profile?.phoneNumber ?? null,
          falseAlarmCount: ownAlerts.filter((a) => a.falseAlarm).length,
          spamCount:       ownAlerts.filter((a) => a.suspectedSpam).length,
        };
      })
    );
  },
});

export const adminUpdateUser = mutation({
  args: {
    userId:      v.id("users"),
    name:        v.string(),
    email:       v.string(),
    isAdmin:     v.boolean(),
    // false = suspended/blocked: the user can't use the app. true also clears any SOS spam lock.
    isActive:    v.optional(v.boolean()),
    phoneNumber: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated.");

    const caller = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();
    if (!caller?.isAdmin) throw new Error("Not authorised.");

    const { userId, phoneNumber, isActive, ...userUpdates } = args;
    if (isActive === false && userId === caller._id) throw new Error("You cannot suspend yourself.");
    const target = await ctx.db.get(userId);
    if (!target) throw new Error("User not found.");
    await ctx.db.patch(userId, {
      ...userUpdates,
      ...(isActive !== undefined ? { isActive } : {}),
      // Blocked by hand (an already-blocked user keeps its original reason)
      ...(isActive === false && target.isActive ? { blockedReason: "admin" as const, blockedAt: Date.now() } : {}),
      // Restored by the admin: start the spam rules fresh (spamLockCount stays as history)
      ...(isActive
        ? { spamLockedUntil: undefined, lastSpamLockAt: undefined, blockedReason: undefined, blockedAt: undefined }
        : {}),
    });

    if (phoneNumber !== undefined) {
      const profile = await ctx.db
        .query("userProfiles")
        .withIndex("by_userId", (q) => q.eq("userId", userId))
        .unique();
      const normalizedPhone = normalizePhone(phoneNumber);
      if (profile) {
        await ctx.db.patch(profile._id, { phoneNumber, normalizedPhone });
      } else {
        await ctx.db.insert("userProfiles", { userId, phoneNumber, normalizedPhone });
      }
    }
  },
});

// Admin: a user's last 50 SOS, so spam can be told apart from real emergencies
export const adminUserSosHistory = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated.");

    const caller = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();
    if (!caller?.isAdmin) throw new Error("Not authorised.");

    const alerts = await ctx.db
      .query("alerts")
      .withIndex("by_victimId", (q) => q.eq("victimId", args.userId))
      .order("desc")
      .take(50);

    return await Promise.all(
      alerts.map(async (a) => {
        const responses = await ctx.db
          .query("alertResponses")
          .withIndex("by_alertId", (q) => q.eq("alertId", a._id))
          .take(50);
        return {
          _id:           a._id,
          triggeredAt:   a.triggeredAt,
          type:          a.type,
          status:        a.status,
          endedAt:       a.cancelledAt ?? a.resolvedAt ?? null,
          suspectedSpam: a.suspectedSpam ?? false,
          falseAlarm:    a.falseAlarm ?? false,
          accepted:      responses.some((r) => r.status === "accepted" || r.status === "arrived"),
        };
      })
    );
  },
});

export const getUserLocation = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated.");

    const caller = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();
    if (!caller?.isAdmin) throw new Error("Not authorised.");

    return await ctx.db
      .query("locations")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .order("desc")
      .first();
  },
});

export const getById = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => ctx.db.get(userId),
});

export const deleteAllUserData = internalMutation({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const del = async (q: { _id: string }[]) => {
      for (const doc of q) await ctx.db.delete(doc._id as never);
    };

    await del(await ctx.db.query("userDevices").withIndex("by_userId", (q) => q.eq("userId", userId)).collect());
    await del(await ctx.db.query("userSettings").withIndex("by_userId", (q) => q.eq("userId", userId)).collect());
    await del(await ctx.db.query("userProfiles").withIndex("by_userId", (q) => q.eq("userId", userId)).collect());
    await del(await ctx.db.query("locations").withIndex("by_userId", (q) => q.eq("userId", userId)).collect());
    await del(await ctx.db.query("medicalProfiles").withIndex("by_userId", (q) => q.eq("userId", userId)).collect());
    await del(await ctx.db.query("emergencyContacts").withIndex("by_userId", (q) => q.eq("userId", userId)).collect());
    await del(await ctx.db.query("communities").withIndex("by_userId", (q) => q.eq("userId", userId)).collect());
    await del(await ctx.db.query("alertResponses").withIndex("by_responderId", (q) => q.eq("responderId", userId)).collect());
    const ownAlerts = await ctx.db.query("alerts").withIndex("by_victimId", (q) => q.eq("victimId", userId)).collect();
    // Surroundings recordings are private footage: remove the files too
    for (const a of ownAlerts) {
      for (const m of await ctx.db.query("alertMedia").withIndex("by_alertId", (q) => q.eq("alertId", a._id)).collect()) {
        await ctx.storage.delete(m.fileId);
        await ctx.db.delete(m._id);
      }
    }
    await del(ownAlerts);
    // Certificates are private documents: remove the files too
    for (const c of await ctx.db.query("certifications").withIndex("by_userId", (q) => q.eq("userId", userId)).collect()) {
      await ctx.storage.delete(c.fileId);
      await ctx.db.delete(c._id);
    }
    await ctx.db.delete(userId);
  },
});

export const adminDeleteUser = action({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated.");

    const target = await ctx.runQuery(internal.users.getById, { userId });
    if (!target) throw new Error("User not found.");
    if (target.tokenIdentifier === identity.tokenIdentifier) {
      throw new Error("Cannot delete your own account.");
    }

    const caller = await ctx.runQuery(internal.users.getById, {
      userId: (await ctx.runQuery(internal.users.getByToken, { token: identity.tokenIdentifier }))!._id,
    });
    if (!caller?.isAdmin) throw new Error("Not authorised.");

    await ctx.runMutation(internal.users.deleteAllUserData, { userId });

    const clerkUserId = target.tokenIdentifier.split("|").pop();
    if (clerkUserId?.startsWith("user_")) {
      const secret = process.env.CLERK_SECRET_KEY;
      if (!secret) throw new Error("CLERK_SECRET_KEY not set in Convex environment.");
      const res = await fetch(`https://api.clerk.com/v1/users/${clerkUserId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${secret}` },
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Clerk deletion failed: ${text}`);
      }
    }
  },
});

// Admin: lift the lock Clerk puts on an account after too many wrong passwords.
// Returns false if the account wasn't locked.
export const adminUnlockUser = action({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }): Promise<boolean> => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated.");
    const caller = await ctx.runQuery(internal.users.getByToken, { token: identity.tokenIdentifier });
    if (!caller?.isAdmin) throw new Error("Not authorised.");

    const target = await ctx.runQuery(internal.users.getById, { userId });
    const clerkUserId = target?.tokenIdentifier.split("|").pop();
    if (!clerkUserId?.startsWith("user_")) throw new Error("User not found.");
    const secret = process.env.CLERK_SECRET_KEY;
    if (!secret) throw new Error("CLERK_SECRET_KEY not set in Convex environment.");

    const url = `https://api.clerk.com/v1/users/${clerkUserId}`;
    const headers = { Authorization: `Bearer ${secret}` };
    const res = await fetch(url, { headers });
    if (!res.ok) throw new Error(`Clerk lookup failed: ${await res.text()}`);
    const { locked } = (await res.json()) as { locked: boolean };
    if (!locked) return false;

    const unlock = await fetch(`${url}/unlock`, { method: "POST", headers });
    if (!unlock.ok) throw new Error(`Clerk unlock failed: ${await unlock.text()}`);
    return true;
  },
});

export const getByToken = internalQuery({
  args: { token: v.string() },
  handler: async (ctx, { token }) =>
    ctx.db.query("users").withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", token)).unique(),
});

// One-time migration: strips fields removed from users table, populates new tables.
// Call once via Convex dashboard: Functions → users.migrateUsersSchema → Run.
export const migrateUsersSchema = internalMutation({
  args: {},
  handler: async (ctx) => {
    const users = await ctx.db.query("users").collect();
    let migrated = 0;

    for (const user of users) {
      const old = user as any;

      // Migrate settings fields → userSettings (only if row doesn't exist yet)
      const hasSettings =
        old.fallDetectionEnabled !== undefined ||
        old.appNotificationsEnabled !== undefined ||
        old.sosTimer !== undefined ||
        old.fallTimer !== undefined;

      if (hasSettings) {
        const existingSettings = await ctx.db
          .query("userSettings")
          .withIndex("by_userId", (q) => q.eq("userId", user._id))
          .unique();
        if (!existingSettings) {
          await ctx.db.insert("userSettings", {
            userId:                  user._id,
            fallDetectionEnabled:    old.fallDetectionEnabled,
            appNotificationsEnabled: old.appNotificationsEnabled,
            sosTimer:                old.sosTimer,
            fallTimer:               old.fallTimer,
          });
        }
      }

      // Migrate profile fields → userProfiles (only if row doesn't exist yet)
      const hasProfile =
        old.citizenship !== undefined ||
        old.dateOfBirth !== undefined ||
        old.gender !== undefined ||
        old.ethnicity !== undefined ||
        old.address !== undefined ||
        old.phoneNumber !== undefined;

      if (hasProfile) {
        const existingProfile = await ctx.db
          .query("userProfiles")
          .withIndex("by_userId", (q) => q.eq("userId", user._id))
          .unique();
        if (!existingProfile) {
          await ctx.db.insert("userProfiles", {
            userId:      user._id,
            citizenship: old.citizenship,
            dateOfBirth: old.dateOfBirth,
            gender:      old.gender,
            ethnicity:   old.ethnicity,
            address:     old.address,
            phoneNumber: old.phoneNumber,
          });
        }
      }

      // Migrate pushToken → userDevices (only if row doesn't exist for this token)
      if (old.pushToken) {
        const existingDevice = await ctx.db
          .query("userDevices")
          .withIndex("by_pushToken", (q) => q.eq("pushToken", old.pushToken))
          .unique();
        if (!existingDevice) {
          await ctx.db.insert("userDevices", {
            userId:    user._id,
            pushToken: old.pushToken,
            updatedAt: Date.now(),
          });
        }
      }

      // Replace doc with only the fields the new schema allows
      await ctx.db.replace(user._id, {
        tokenIdentifier: user.tokenIdentifier,
        name:            user.name,
        email:           user.email,
        isAdmin:         user.isAdmin,
        isActive:        user.isActive,
        isAvailable:     user.isAvailable,
        ...(user.lastLoginAt  !== undefined && { lastLoginAt:  user.lastLoginAt }),
        ...(user.lastLogoutAt !== undefined && { lastLogoutAt: user.lastLogoutAt }),
      });

      migrated++;
    }

    return { migrated };
  },
});

// One-off: fill userProfiles.normalizedPhone for profiles saved before the field existed.
// Run with: npx convex run users:backfillNormalizedPhone
export const backfillNormalizedPhone = internalMutation({
  args: {},
  handler: async (ctx) => {
    let updated = 0;
    for await (const profile of ctx.db.query("userProfiles")) {
      const normalizedPhone = normalizePhone(profile.phoneNumber);
      if (normalizedPhone !== profile.normalizedPhone) {
        await ctx.db.patch(profile._id, { normalizedPhone });
        updated++;
      }
    }
    return { updated };
  },
});
