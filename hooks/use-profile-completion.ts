import { api } from "@/convex/_generated/api";
import { PROFILE_FIELDS, missingProfileFields } from "@/convex/profileCompletion";
import { useCachedQuery } from "@/hooks/use-cached-query";

/**
 * How complete the user's account details are. A manual SOS is locked until all are filled.
 * Returns null while unknown (loading, or offline with nothing cached) — callers must not
 * block SOS in that case.
 */
export function useProfileCompletion() {
  const user = useCachedQuery("currentUser", api.users.getCurrentUser);
  const profile = useCachedQuery("profile", api.users.getProfile);
  if (user === undefined || profile === undefined) return null;
  const missing = missingProfileFields(user, profile);
  return { missing, done: PROFILE_FIELDS.length - missing.length, total: PROFILE_FIELDS.length };
}
