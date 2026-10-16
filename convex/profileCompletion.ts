import type { Doc } from "./_generated/dataModel";

// Details responders need about the victim. All must be filled before a manual SOS can be sent.
// Shared by the app (progress bar, SOS button) and the server (alerts.create).
export const PROFILE_FIELDS = [
  { key: "name",        label: "Name" },
  { key: "phoneNumber", label: "Phone number" },
  { key: "citizenship", label: "Citizenship" },
  { key: "dateOfBirth", label: "Date of birth" },
  { key: "gender",      label: "Gender" },
  { key: "ethnicity",   label: "Ethnicity" },
  { key: "address",     label: "Address" },
] as const;

/** Labels of the profile fields that are still empty. */
export function missingProfileFields(
  user: Pick<Doc<"users">, "name"> | null | undefined,
  profile: Partial<Doc<"userProfiles">> | null | undefined,
): string[] {
  // "Unknown" is the placeholder name given at sign-up when none was entered
  const values: Record<string, string | undefined> = {
    name:        user?.name === "Unknown" ? undefined : user?.name,
    phoneNumber: profile?.phoneNumber,
    citizenship: profile?.citizenship,
    dateOfBirth: profile?.dateOfBirth,
    gender:      profile?.gender,
    ethnicity:   profile?.ethnicity,
    address:     profile?.address,
  };
  return PROFILE_FIELDS.filter((f) => !values[f.key]?.trim()).map((f) => f.label);
}
