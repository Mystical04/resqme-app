import { ConvexError, Infer, v } from "convex/values";
import { action, internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";

// Google Places (New). The key lives only in the Convex environment (GOOGLE_PLACES_API_KEY),
// never in the app, and photo links are resolved here so the key is never sent to phones.
const SEARCH_URL = "https://places.googleapis.com/v1/places:searchNearby";
const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.location",
  "places.types",
  "places.nationalPhoneNumber",
  "places.rating",
  "places.userRatingCount",
  "places.currentOpeningHours.openNow",
  "places.googleMapsUri",
  "places.photos",
].join(",");

const RADIUS_M = 10000;
const MAX_RESULTS = 15;
const CACHE_MS = 24 * 60 * 60 * 1000;

const facilityValidator = v.object({
  id:          v.string(),
  name:        v.string(),
  type:        v.union(v.literal("hospital"), v.literal("clinic")),
  address:     v.string(),
  lat:         v.number(),
  lon:         v.number(),
  phone:       v.optional(v.string()),
  rating:      v.optional(v.number()),
  ratingCount: v.optional(v.number()),
  openNow:     v.optional(v.boolean()),
  mapsUrl:     v.optional(v.string()),
  photoUrl:    v.optional(v.string()),
  photoBy:     v.optional(v.string()),
});
type Facility = Infer<typeof facilityValidator>;

// ~1.1 km grid, so nearby users share one cached result
function areaKeyFor(lat: number, lon: number) {
  return `${lat.toFixed(2)},${lon.toFixed(2)}`;
}

async function photoUrlFor(name: string, key: string): Promise<string | undefined> {
  const res = await fetch(
    `https://places.googleapis.com/v1/${name}/media?maxWidthPx=640&skipHttpRedirect=true&key=${key}`,
  );
  if (!res.ok) return undefined;
  const json = await res.json();
  return typeof json.photoUri === "string" ? json.photoUri : undefined;
}

async function searchPlaces(lat: number, lon: number, key: string): Promise<Facility[]> {
  const res = await fetch(SEARCH_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": key,
      "X-Goog-FieldMask": FIELD_MASK,
    },
    body: JSON.stringify({
      includedTypes: ["hospital", "doctor"],
      maxResultCount: MAX_RESULTS,
      rankPreference: "DISTANCE",
      locationRestriction: {
        circle: { center: { latitude: lat, longitude: lon }, radius: RADIUS_M },
      },
    }),
  });
  if (!res.ok) {
    console.error(`[facilities] Places HTTP ${res.status}: ${await res.text()}`);
    throw new ConvexError("Could not load facilities. Try again later.");
  }
  const json = await res.json();
  const places: any[] = json.places ?? [];

  return Promise.all(
    places
      .filter((p) => p.displayName?.text && p.location)
      .map(async (p): Promise<Facility> => {
        const photo = p.photos?.[0];
        const photoUrl = photo?.name ? await photoUrlFor(photo.name, key).catch(() => undefined) : undefined;
        return {
          id: p.id,
          name: p.displayName.text,
          type: (p.types ?? []).includes("hospital") ? "hospital" : "clinic",
          address: p.formattedAddress ?? "",
          lat: p.location.latitude,
          lon: p.location.longitude,
          phone: p.nationalPhoneNumber,
          rating: p.rating,
          ratingCount: p.userRatingCount,
          openNow: p.currentOpeningHours?.openNow,
          mapsUrl: p.googleMapsUri,
          photoUrl,
          photoBy: photoUrl ? photo?.authorAttributions?.[0]?.displayName : undefined,
        };
      }),
  );
}

export const getCached = internalQuery({
  args: { areaKey: v.string() },
  handler: async (ctx, { areaKey }) => {
    return await ctx.db
      .query("facilityCache")
      .withIndex("by_areaKey", (q) => q.eq("areaKey", areaKey))
      .unique();
  },
});

export const storeCache = internalMutation({
  args: { areaKey: v.string(), facilities: v.array(facilityValidator) },
  handler: async (ctx, { areaKey, facilities }) => {
    const existing = await ctx.db
      .query("facilityCache")
      .withIndex("by_areaKey", (q) => q.eq("areaKey", areaKey))
      .unique();
    const doc = { areaKey, facilities, fetchedAt: Date.now() };
    if (existing) await ctx.db.replace(existing._id, doc);
    else await ctx.db.insert("facilityCache", doc);
    return null;
  },
});

/** Hospitals and clinics within 10 km. Distance is worked out on the phone. */
export const nearby = action({
  args: { lat: v.number(), lon: v.number() },
  handler: async (ctx, { lat, lon }): Promise<Facility[]> => {
    if (!(await ctx.auth.getUserIdentity())) throw new ConvexError("Please log in again.");

    const areaKey = areaKeyFor(lat, lon);
    const cached = await ctx.runQuery(internal.facilities.getCached, { areaKey });
    if (cached && Date.now() - cached.fetchedAt < CACHE_MS) return cached.facilities;

    const key = process.env.GOOGLE_PLACES_API_KEY;
    if (!key) {
      console.error("[facilities] GOOGLE_PLACES_API_KEY is not set");
      throw new ConvexError("Health facilities are not set up yet.");
    }

    try {
      const facilities = await searchPlaces(lat, lon, key);
      await ctx.runMutation(internal.facilities.storeCache, { areaKey, facilities });
      return facilities;
    } catch (err) {
      // Better an older list than none in an emergency
      if (cached) return cached.facilities;
      throw err;
    }
  },
});
