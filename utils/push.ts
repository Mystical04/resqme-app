import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";

import { Notifications } from "@/utils/notifications";

const PUSH_TOKEN_KEY = "pushToken";

// True once this device has a push token on the server. Local popups are only
// needed when it doesn't (e.g. iOS Expo Go without a token).
let pushActive = false;
export const isPushActive = () => pushActive;

/** Gets this device's Expo push token and saves it for the signed-in user. */
export async function registerForPush(save: (args: { pushToken: string }) => Promise<unknown>) {
  if (!Notifications) return; // Android Expo Go: no remote push
  try {
    const { granted } = await Notifications.requestPermissionsAsync();
    if (!granted) return;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    const { data: pushToken } = await Notifications.getExpoPushTokenAsync({ projectId });
    await save({ pushToken });
    await AsyncStorage.setItem(PUSH_TOKEN_KEY, pushToken);
    pushActive = true;
  } catch {
    // No remote push here (Expo Go on Android, emulator, no network) — in-app popups cover it
    pushActive = false;
  }
}

/** On sign-out: stop this device receiving the previous account's notifications. */
export async function unregisterPush(remove: (args: { pushToken: string }) => Promise<unknown>) {
  pushActive = false;
  try {
    const pushToken = await AsyncStorage.getItem(PUSH_TOKEN_KEY);
    if (!pushToken) return;
    await remove({ pushToken });
    await AsyncStorage.removeItem(PUSH_TOKEN_KEY);
  } catch {
    // Retried on the next sign-out; the server also drops dead tokens
  }
}
