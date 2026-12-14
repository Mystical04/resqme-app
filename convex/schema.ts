import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const certType = v.union(
  // Registered professionals (checked against their registration body)
  v.literal("doctor"),
  v.literal("medical_assistant"),
  v.literal("nurse"),
  // Life support / training certificates
  v.literal("als"),
  v.literal("atls"),
  v.literal("pals"),
  v.literal("bls"),
  v.literal("btls"),
  v.literal("first_aid"),
  v.literal("other"),
);

export default defineSchema({
  /**
   * Core user record. Created on first sign-in via Clerk.
   * tokenIdentifier is the canonical Convex auth key
   * (identity.tokenIdentifier from ctx.auth.getUserIdentity()).
   */
  users: defineTable({
    tokenIdentifier: v.string(),
    name:            v.string(),
    email:           v.string(),
    isAdmin:         v.boolean(),
    isActive:        v.boolean(),
    isAvailable:     v.boolean(),
    lastLoginAt:     v.optional(v.number()),
    lastLogoutAt:    v.optional(v.number()),
    // Profile picture hosted by Clerk; shown to responders who accept this user's SOS
    imageUrl:        v.optional(v.string()),
    // SOS spam lock: app locked until this time. A second lock within 24 h of
    // lastSpamLockAt blocks the account (isActive = false) until an admin restores it.
    spamLockedUntil: v.optional(v.number()),
    lastSpamLockAt:  v.optional(v.number()),
    // Why/when isActive went false, and every spam lock ever triggered (kept as history for admins)
    blockedReason:   v.optional(v.union(v.literal("spam"), v.literal("admin"))),
    blockedAt:       v.optional(v.number()),
    spamLockCount:   v.optional(v.number()),
    // Latest expiry among the user's approved credentials (certifications table): verified while in the future.
    // Cached here for fast "is verified" checks; recomputed on every approve / revoke.
    verifiedUntil:   v.optional(v.number()),
    // Responder duty acknowledgement (helping is voluntary, no legal cover): version of the wording accepted
    responderAckVersion: v.optional(v.number()),
    responderAckAt:      v.optional(v.number()),
  })
    .index("by_tokenIdentifier", ["tokenIdentifier"]),

  /**
   * Pending admin invitations sent from the admin site (Clerk emails the link).
   * The invitee becomes an admin on first sign-in with this email; the row is then deleted.
   */
  adminInvites: defineTable({
    email:             v.string(), // lowercased
    invitedBy:         v.id("users"),
    clerkInvitationId: v.string(),
    expiresAt:         v.number(),
  }).index("by_email", ["email"]),

  /**
   * One row per (user, device). Allows multiple devices per account without
   * push token overwrite — the bug that occurred when a user logs in on a
   * second device and the first device stops receiving notifications.
   */
  userDevices: defineTable({
    userId:    v.id("users"),
    pushToken: v.string(),
    updatedAt: v.number(),
  })
    .index("by_userId",    ["userId"])
    .index("by_pushToken", ["pushToken"]),

  /**
   * Per-user app preferences. Separated from the core user record so
   * frequent preference writes don't contend with auth lookups.
   */
  userSettings: defineTable({
    userId:                  v.id("users"),
    fallDetectionEnabled:    v.optional(v.boolean()),
    appNotificationsEnabled: v.optional(v.boolean()),
    sosTimer:                v.optional(v.number()),
    fallTimer:               v.optional(v.number()),
  }).index("by_userId", ["userId"]),

  /**
   * Personal profile data. Kept separate from the auth-critical users table
   * so profile edits never touch identity fields.
   */
  userProfiles: defineTable({
    userId:      v.id("users"),
    citizenship: v.optional(v.string()),
    dateOfBirth: v.optional(v.string()),
    gender:      v.optional(v.string()),
    ethnicity:   v.optional(v.string()),
    address:     v.optional(v.string()),
    phoneNumber: v.optional(v.string()),
    // phoneNumber in national form (see convex/phone.ts) — matches users to emergency contacts
    normalizedPhone: v.optional(v.string()),
  })
    .index("by_userId", ["userId"])
    .index("by_normalizedPhone", ["normalizedPhone"]),

  /**
   * SOS alerts raised by a victim — either manually or via fall detection.
   * Indexed by status (active alerts are polled frequently) and by victim
   * (to show a user their own alert history).
   */
  alerts: defineTable({
    victimId:    v.id("users"),
    type:        v.union(v.literal("manual"), v.literal("fall_detected")),
    category:    v.optional(v.union(
      v.literal("medical"),
      v.literal("physical"),
      v.literal("security"),
      v.literal("fire_hazard"),
      v.literal("unsure")
    )),
    status:      v.union(
      v.literal("active"),
      v.literal("cancelled"),
      v.literal("resolved")
    ),
    latitude:    v.number(),
    longitude:   v.number(),
    triggeredAt: v.number(),
    cancelledAt: v.optional(v.number()),
    resolvedAt:  v.optional(v.number()),
    hiddenByVictim: v.optional(v.boolean()),
    // Location quality. latitude/longitude are the victim's latest position, updated live.
    locationAccuracy:  v.optional(v.number()),   // metres (GPS radius); absent when pinned by hand
    locationUpdatedAt: v.optional(v.number()),   // last update / heartbeat from the victim's phone
    locationPinned:    v.optional(v.boolean()),  // victim placed the pin manually; GPS no longer overrides it
    locationNote:      v.optional(v.string()),   // e.g. "House No. 90, blue gate"
    // A responder rang the victim's phone (siren + flashing screen) to find them; rings until then
    alarmUntil:        v.optional(v.number()),
    // Client-generated id so a retried SOS (offline outbox) never creates a duplicate
    clientRequestId:   v.optional(v.string()),
    // Audience. Neither set = public (everyone can see the alert).
    shareWithContacts:     v.optional(v.boolean()),
    shareWithCommunityIds: v.optional(v.array(v.id("communities"))),
    // Abuse controls. suspectedSpam = too many SOS in a short time; only contacts/communities see it.
    suspectedSpam: v.optional(v.boolean()),
    // Set by a responder who closed the case as a false alarm
    falseAlarm:    v.optional(v.boolean()),
    // Last time an admin re-pushed this SOS to nearby responders (cooldown)
    adminNotifiedAt: v.optional(v.number()),
  })
    .index("by_status", ["status"])
    .index("by_victimId", ["victimId"]),

  /**
   * Records a bystander's response to an alert.
   * - by_alertId: fetch all responders for a given alert (live map).
   * - by_responderId: fetch all alerts a user has responded to.
   * - by_alertId_and_responderId: guard against duplicate responses
   *   and look up a specific user's response to a specific alert.
   */
  alertResponses: defineTable({
    alertId:     v.id("alerts"),
    responderId: v.id("users"),
    status:      v.union(
      v.literal("accepted"),
      v.literal("arrived"),
      v.literal("declined")
    ),
    respondedAt: v.number(),
    arrivedAt:   v.optional(v.number()),
    hiddenByResponder: v.optional(v.boolean()),
  })
    .index("by_alertId", ["alertId"])
    .index("by_responderId", ["responderId"])
    .index("by_alertId_and_responderId", ["alertId", "responderId"]),

  /**
   * Live location for each user. Separated from `users` because it is
   * high-churn (updated on every location tick) — keeping it here avoids
   * contention on the stable user profile document.
   */
  locations: defineTable({
    userId:    v.id("users"),
    latitude:  v.number(),
    longitude: v.number(),
    updatedAt: v.number(),
  }).index("by_userId", ["userId"]),

  /**
   * Digital Medical ID — one record per user.
   * allergies and conditions are kept as bounded arrays; typical medical
   * profiles have a small, finite number of each.
   */
  medicalProfiles: defineTable({
    userId:                v.id("users"),
    // Clinical
    bloodType:             v.optional(v.string()),
    allergy:               v.optional(v.string()),
    medicalCondition:      v.optional(v.string()),
    currentMedications:    v.optional(v.string()),
    emergencyMedicalNotes: v.optional(v.string()),
    // Physical stats
    height:                v.optional(v.string()),
    weight:                v.optional(v.string()),
    // Emergency directives
    organDonor:            v.optional(v.boolean()),
    doNotResuscitate:      v.optional(v.boolean()),
    // Medical care
    primaryDoctorName:     v.optional(v.string()),
    primaryDoctorPhone:    v.optional(v.string()),
    preferredHospital:     v.optional(v.string()),
  }).index("by_userId", ["userId"]),

  /**
   * Emergency contacts saved by a user — imported from their phone contacts.
   * Kept separate from users so one user's list doesn't touch another's doc.
   */
  emergencyContacts: defineTable({
    userId:         v.id("users"),
    name:           v.string(),
    phoneNumber:    v.string(),
    phoneContactId: v.optional(v.string()),
  }).index("by_userId", ["userId"]),

  /**
   * Short videos (with sound) of the victim's surroundings, recorded right after an SOS,
   * so responders can spot the place. Private to the victim and accepted responders;
   * deleted 30 days after upload.
   */
  alertMedia: defineTable({
    alertId:    v.id("alerts"),
    fileId:     v.id("_storage"),
    uploadedAt: v.number(),
  })
    .index("by_alertId", ["alertId"])
    .index("by_uploadedAt", ["uploadedAt"]),

  /**
   * "Your contact needs help" notices — one row per (SOS, ResQMe user who is one of the
   * victim's emergency contacts). Written once per SOS (fan-out on write) so each
   * recipient's live query reads only their own few rows. Status is copied here and
   * patched only when it changes, so location heartbeats never wake these subscriptions.
   */
  contactAlerts: defineTable({
    recipientId: v.id("users"),
    alertId:     v.id("alerts"),
    victimName:  v.string(),
    type:        v.union(v.literal("manual"), v.literal("fall_detected")),
    category:    v.optional(v.string()),
    status: v.union(
      v.literal("active"),
      v.literal("responder_on_way"),
      v.literal("responder_arrived"),
      v.literal("resolved"),
      v.literal("cancelled"),
    ),
    updatedAt: v.number(),
  })
    .index("by_recipientId_and_updatedAt", ["recipientId", "updatedAt"])
    .index("by_alertId", ["alertId"])
    .index("by_updatedAt", ["updatedAt"]),

  /**
   * Training certificates uploaded by users who want the verified responder badge.
   * The file is private: only the owner and admins get its URL.
   */
  certifications: defineTable({
    userId:       v.id("users"),
    type:         certType,
    issuer:       v.string(),
    certNumber:   v.string(),
    expiresAt:    v.number(),
    fileId:       v.id("_storage"),
    status:       v.union(v.literal("pending"), v.literal("approved"), v.literal("rejected"), v.literal("revoked")),
    rejectReason: v.optional(v.string()),
    submittedAt:  v.number(),
    reviewedAt:   v.optional(v.number()),
    reviewedBy:   v.optional(v.id("users")),
    // Migrated from the old "Nurse / Paramedic" type: an admin should check it again
    needsRecheck: v.optional(v.boolean()),
  })
    .index("by_userId", ["userId"])
    .index("by_userId_and_status", ["userId", "status"])
    .index("by_status", ["status"])
    .index("by_status_and_expiresAt", ["status", "expiresAt"]),

  /**
   * Private contact groups created by a user.
   * Only the creator can see them — memberIds references their own emergencyContacts.
   */
  communities: defineTable({
    userId:    v.id("users"),
    name:      v.string(),
    emoji:     v.string(),
    memberIds: v.array(v.id("emergencyContacts")),
  }).index("by_userId", ["userId"]),

  /**
   * A community member's ResQMe account must accept before receiving that community's SOS alerts.
   * One row per (community, invited account). Reject / leave deletes the row.
   * contactId is the owner's emergency contact the invite was created from.
   */
  communityInvites: defineTable({
    communityId: v.id("communities"),
    contactId:   v.id("emergencyContacts"),
    inviteeId:   v.id("users"),
    status:      v.union(v.literal("pending"), v.literal("accepted")),
  })
    .index("by_communityId", ["communityId"])
    .index("by_contactId", ["contactId"])
    .index("by_inviteeId_and_status", ["inviteeId", "status"]),

  /**
   * Expert-validated first aid content, managed by admins.
   * Indexed by category so the client can filter without a full table scan.
   */
  firstAidGuidelines: defineTable({
    title:        v.string(),
    content:      v.string(),
    category:     v.string(),
    urgencyLevel: v.union(
      v.literal("low"),
      v.literal("medium"),
      v.literal("high"),
      v.literal("critical")
    ),
    createdBy:    v.id("users"),
    updatedAt:    v.number(),
  }).index("by_category", ["category"]),

  /**
   * Nearby health facilities from Google Places, cached per ~1 km area so each
   * area costs at most one Places lookup a day no matter how many users open the page.
   */
  facilityCache: defineTable({
    areaKey:    v.string(),   // rounded "lat,lon"
    fetchedAt:  v.number(),
    facilities: v.array(v.object({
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
    })),
  }).index("by_areaKey", ["areaKey"]),

  /**
   * Cached health news from MOH Malaysia RSS feed.
   * Refreshed every 6 hours via cron.
   * guid is the unique identifier from the RSS item.
   */
  healthNews: defineTable({
    guid:        v.string(),
    title:       v.string(),
    description: v.string(),
    link:        v.string(),
    pubDateMs:   v.number(),
    imageUrl:    v.optional(v.string()),
    fetchedAt:   v.number(),
  })
    .index("by_guid", ["guid"])
    .index("by_pubDateMs", ["pubDateMs"]),
});
