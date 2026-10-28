// Age rules, shared by the app (sign-up form, Responder Duty switch) and the server.

/** Accounts are for users aged 13 and above (children use a parent or guardian's account). */
export const MIN_ACCOUNT_AGE = 13;
/** Only adults may go on Responder Duty and help strangers. */
export const MIN_RESPONDER_AGE = 18;

/** Full years since dateOfBirth ("YYYY-MM-DD"), or null if missing or invalid. */
export function ageFromDob(dateOfBirth: string | undefined | null, now = new Date()): number | null {
  const m = dateOfBirth?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < mo || (now.getMonth() + 1 === mo && now.getDate() < d)) age--;
  return age;
}

/** "YYYY-MM-DD" for a Date, in local time. */
export function formatDob(date: Date): string {
  const mo = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${mo}-${d}`;
}
