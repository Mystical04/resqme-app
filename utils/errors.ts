import { ConvexError } from "convex/values";

const GENERIC = "Something went wrong. Please try again.";

/**
 * Text that is safe to show for a failed Convex call.
 * Server code throws `new ConvexError("<friendly message>")` for problems the user
 * can act on; only that text is shown. Anything else (bugs, auth, validation, network)
 * gets the fallback, so internal details such as function names, request ids or
 * stack traces never reach the screen.
 */
export function userMessage(err: unknown, fallback = GENERIC): string {
  if (err instanceof ConvexError && typeof err.data === "string") return err.data;
  return fallback;
}

// Friendly text for the Clerk error codes users can actually hit
const AUTH_MESSAGES: Record<string, string> = {
  form_code_incorrect:       "That code is incorrect. Please check it and try again.",
  verification_expired:      "This code has expired. Please request a new one.",
  verification_failed:       "Verification failed. Please request a new code.",
  too_many_requests:         "Too many attempts. Please wait a moment and try again.",
  user_locked:               "Too many failed attempts. Your account is locked, please try again later.",
  form_identifier_exists:    "This email is already registered. Try logging in instead.",
  form_identifier_not_found: "No account found with this email.",
  form_password_incorrect:   "Wrong password. Please try again.",
  form_password_pwned:       "Password is weak: it is commonly used or was found in a data leak. Please choose a stronger one.",
  form_password_not_strong_enough: "Password is weak. Please choose a stronger one.",
};

/** Text that is safe to show for a failed Clerk (sign-in / sign-up) call. */
export function authMessage(err: unknown, fallback = GENERIC): string {
  const code = (err as { errors?: { code?: string }[] } | null)?.errors?.[0]?.code;
  return (code && AUTH_MESSAGES[code]) || fallback;
}
