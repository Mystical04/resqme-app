import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { getAlertAudience, getUserPhone, inAudience } from "./alerts";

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

export const upsert = mutation({
  args: {
    latitude:  v.number(),
    longitude: v.number(),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return;
    const user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier),
      )
      .unique();
    if (!user) throw new Error("User not found.");

    const existing = await ctx.db
      .query("locations")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        latitude:  args.latitude,
        longitude: args.longitude,
        updatedAt: Date.now(),
      });
    } else {
      await ctx.db.insert("locations", {
        userId:    user._id,
        latitude:  args.latitude,
        longitude: args.longitude,
        updatedAt: Date.now(),
      });
    }
  },
});

export const getNearby = query({
  args: {
    latitude:  v.number(),
    longitude: v.number(),
    radiusKm:  v.number(),
    alertId:   v.optional(v.id("alerts")),
  },
  handler: async (ctx, { latitude, longitude, radiusKm, alertId }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];

    const me = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier),
      )
      .unique();

    // When showing responders for an alert, only include its audience
    const alert = alertId ? await ctx.db.get(alertId) : null;
    const audience = alert ? await getAlertAudience(ctx, alert) : null;

    const allLocations = await ctx.db.query("locations").take(200);
    const staleThreshold = Date.now() - 5 * 60 * 1000;

    const results: { userId: string; name: string; distanceKm: number }[] = [];

    for (const loc of allLocations) {
      if (me && loc.userId === me._id) continue;
      if (loc.updatedAt < staleThreshold) continue;

      const dist = haversineKm(latitude, longitude, loc.latitude, loc.longitude);
      if (dist > radiusKm) continue;

      const user = await ctx.db.get(loc.userId);
      if (!user) continue;
      if (audience && !inAudience(audience, user._id, await getUserPhone(ctx, user._id))) continue;

      const displayName = (!user.name || user.name === "Unknown")
        ? (user.email?.split("@")[0] ?? "Unknown")
        : user.name;
      results.push({ userId: loc.userId, name: displayName, distanceKm: dist });
    }

    return results.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 20);
  },
});

// On-duty responders near a point, for the home screen. Counts users who turned on
// Responder Duty and shared their location in the last 30 minutes (excluding you).
export const countRespondersNearby = query({
  args: {
    latitude:  v.number(),
    longitude: v.number(),
    radiusKm:  v.number(),
  },
  handler: async (ctx, { latitude, longitude, radiusKm }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return 0;
    const me = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
      .unique();

    const since = Date.now() - 30 * 60 * 1000;
    const allLocations = await ctx.db.query("locations").take(200);

    let count = 0;
    for (const loc of allLocations) {
      if (me && loc.userId === me._id) continue;
      if (loc.updatedAt < since) continue;
      if (haversineKm(latitude, longitude, loc.latitude, loc.longitude) > radiusKm) continue;
      const user = await ctx.db.get(loc.userId);
      if (user?.isAvailable && !user.isAdmin) count++;
    }
    return count;
  },
});
