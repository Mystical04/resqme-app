// Reduce a phone number to its Malaysian national form so "+60 12-345 6789",
// "60123456789" and "012-345 6789" all compare equal.
export function normalizePhone(phone: string | undefined): string | undefined {
  let digits = (phone ?? "").replace(/\D/g, "");
  if (digits.startsWith("60")) digits = digits.slice(2);
  else if (digits.startsWith("0")) digits = digits.slice(1);
  return digits || undefined;
}
