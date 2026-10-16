import * as SecureStore from "expo-secure-store";

/*
 * Opt-in (Account → "Fast SOS contacts"): the emergency contacts' phone numbers are kept on
 * this phone so the login page's Fast SOS can pre-fill them in the SMS, even when signed out.
 * Only numbers are stored (no names or other data), encrypted by the OS keystore, never
 * backed up or moved to another device, and wiped if a different account signs in here.
 */

const KEY = "fastSosContacts";
const MAX_NUMBERS = 20;
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

type Stored = { userId: string; numbers: string[] };

async function load(): Promise<Stored | null> {
  try {
    const raw = await SecureStore.getItemAsync(KEY, OPTIONS);
    return raw ? (JSON.parse(raw) as Stored) : null;
  } catch {
    return null;
  }
}

/** Numbers for the signed-out Fast SOS screen; empty when the option is off. */
export async function loadFastSosNumbers(): Promise<string[]> {
  return (await load())?.numbers ?? [];
}

export async function isFastSosEnabled(userId: string) {
  return (await load())?.userId === userId;
}

export async function enableFastSos(userId: string, numbers: string[]) {
  const stored: Stored = { userId, numbers: [...new Set(numbers)].slice(0, MAX_NUMBERS) };
  await SecureStore.setItemAsync(KEY, JSON.stringify(stored), OPTIONS);
}

export async function disableFastSos() {
  await SecureStore.deleteItemAsync(KEY, OPTIONS).catch(() => {});
}

/** While signed in: keep the stored numbers matching the contact list (only if enabled). */
export async function syncFastSosNumbers(userId: string, numbers: string[]) {
  const stored = await load();
  if (!stored) return;
  if (stored.userId !== userId) {
    await disableFastSos(); // another account's numbers must not stay on this phone
    return;
  }
  const next = [...new Set(numbers)].slice(0, MAX_NUMBERS);
  if (next.join(",") !== stored.numbers.join(",")) await enableFastSos(userId, next);
}
