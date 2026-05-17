import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

const VALID_BLOOD_TYPES = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const MAX_FIELD_CHARS = 300;
const MAX_NOTES_CHARS = 250;

// Strip control characters (null bytes, unprintable ASCII) except tab/newline.
function sanitize(value: string | undefined, maxChars: number): string | undefined {
  if (value === undefined) return undefined;
  const cleaned = value
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .trim();
  return cleaned.slice(0, maxChars) || undefined;
}


export const getMedicalProfile = query({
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
      .query("medicalProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .unique();
  },
});

export const upsertMedicalProfile = mutation({
  args: {
    bloodType:             v.optional(v.string()),
    allergy:               v.optional(v.string()),
    medicalCondition:      v.optional(v.string()),
    currentMedications:    v.optional(v.string()),
    emergencyMedicalNotes: v.optional(v.string()),
    height:                v.optional(v.string()),
    weight:                v.optional(v.string()),
    organDonor:            v.optional(v.boolean()),
    doNotResuscitate:      v.optional(v.boolean()),
    primaryDoctorName:     v.optional(v.string()),
    primaryDoctorPhone:    v.optional(v.string()),
    preferredHospital:     v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated.");

    // Validate blood type against allowed enum.
    if (args.bloodType !== undefined && !VALID_BLOOD_TYPES.includes(args.bloodType)) {
      throw new Error("Invalid blood type.");
    }

    const notes = sanitize(args.emergencyMedicalNotes, MAX_NOTES_CHARS);
    if (notes && notes.length > MAX_NOTES_CHARS) {
      throw new Error(`Emergency medical notes must not exceed ${MAX_NOTES_CHARS} characters.`);
    }

    const sanitized = {
      bloodType:             args.bloodType,
      allergy:               sanitize(args.allergy, MAX_FIELD_CHARS),
      medicalCondition:      sanitize(args.medicalCondition, MAX_FIELD_CHARS),
      currentMedications:    sanitize(args.currentMedications, MAX_FIELD_CHARS),
      emergencyMedicalNotes: notes,
      height:                sanitize(args.height, 20),
      weight:                sanitize(args.weight, 20),
      organDonor:            args.organDonor,
      doNotResuscitate:      args.doNotResuscitate,
      primaryDoctorName:     sanitize(args.primaryDoctorName, MAX_FIELD_CHARS),
      primaryDoctorPhone:    sanitize(args.primaryDoctorPhone, 30),
      preferredHospital:     sanitize(args.preferredHospital, MAX_FIELD_CHARS),
    };

    const user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();
    if (!user) throw new Error("User record not found.");

    const existing = await ctx.db
      .query("medicalProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, sanitized);
    } else {
      await ctx.db.insert("medicalProfiles", { userId: user._id, ...sanitized });
    }
  },
});
