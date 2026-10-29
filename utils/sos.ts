import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import * as SMS from "expo-sms";
import { Linking } from "react-native";

// Malaysia emergency services (police, ambulance, fire)
export const EMERGENCY_NUMBER = "999";

export function callEmergency() {
  Linking.openURL(`tel:${EMERGENCY_NUMBER}`).catch(() => {});
}

// Navigate by coordinates, not by the reverse-geocoded address (which is only approximate)
export function mapsUrl(latitude: number, longitude: number) {
  return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
}

// Reverse-geocoded house numbers are guessed along the street, so leave them out
export function approxAddress(r: Location.LocationGeocodedAddress | undefined) {
  if (!r) return "Unknown location";
  const area = r.district ?? r.city;
  if (r.street) return `Near ${r.street}${area ? `, ${area}` : ""}`;
  // A named place such as a building, but not a bare house number
  if (r.name && !/\d/.test(r.name)) return r.name;
  return area ?? "Unknown location";
}

export function formatAccuracy(metres: number | undefined) {
  return metres == null ? "" : `±${Math.round(metres)} m`;
}

// Best SOS position within timeoutMs: a fresh high-accuracy fix, else the phone's
// last known position. Returns null when location is off / denied — never a fake 0,0.
export async function getBestFix(timeoutMs = 6000): Promise<Location.LocationObject | null> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") return null;
    const fresh = Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).catch(() => null);
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs));
    return (await Promise.race([fresh, timeout])) ?? (await Location.getLastKnownPositionAsync());
  } catch {
    return null;
  }
}

// SMS fallback: needs only cellular signal, not mobile data.
// Opens the SMS composer pre-filled; the user presses send.
export async function sendSosSms(
  phoneNumbers: string[],
  fix: Location.LocationObject | null,
  emergency: string,
) {
  if (!(await SMS.isAvailableAsync())) return false;
  const where = fix
    ? `My location: ${mapsUrl(fix.coords.latitude, fix.coords.longitude)} (${formatAccuracy(fix.coords.accuracy ?? undefined)})`
    : "My location is unavailable — please call me.";
  await SMS.sendSMSAsync(phoneNumbers, `ResQMe SOS: I need help (${emergency}). ${where}`);
  return true;
}

// ── Offline outbox ────────────────────────────────────────────────────────────
// An SOS is saved on the phone before it is sent and removed once the server has it,
// so an SOS made without signal survives the app being closed. A retry reuses the
// same clientRequestId, which the server uses to avoid creating a duplicate alert.

export type PendingSos = {
  args: {
    type: "manual" | "fall_detected";
    category?: "medical" | "physical" | "security" | "fire_hazard" | "unsure";
    latitude: number;
    longitude: number;
    locationAccuracy?: number;
    clientRequestId: string;
    shareWithContacts: boolean;
    shareWithCommunityIds: string[];
  };
  share: string;   // audience chips, passed on to the broadcast screen
  savedAt: number;
};

const OUTBOX_KEY = "sos:pending";
export const OUTBOX_MAX_AGE_MS = 30 * 60 * 1000;

export async function savePendingSos(sos: PendingSos) {
  await AsyncStorage.setItem(OUTBOX_KEY, JSON.stringify(sos)).catch(() => {});
}

export async function loadPendingSos(): Promise<PendingSos | null> {
  try {
    const raw = await AsyncStorage.getItem(OUTBOX_KEY);
    return raw ? (JSON.parse(raw) as PendingSos) : null;
  } catch {
    return null;
  }
}

export async function clearPendingSos() {
  await AsyncStorage.removeItem(OUTBOX_KEY).catch(() => {});
}

// Removes everything this file and useCachedQuery keep on the phone (on sign-out)
export async function clearOfflineData() {
  try {
    const keys = await AsyncStorage.getAllKeys();
    await AsyncStorage.multiRemove(keys.filter((k) => k.startsWith("cache:") || k === OUTBOX_KEY));
  } catch {
    // ignore
  }
}
