import { isRunningInExpoGo } from "expo";
import { Platform } from "react-native";

type NotificationsModule = typeof import("expo-notifications");

/**
 * expo-notifications, or null where it can't be loaded. On Android Expo Go (SDK 53+) the
 * library throws as soon as it is imported (remote push was removed from Expo Go), which
 * crashed the whole app on start. Development/production builds and iOS get the real module.
 * Callers treat null as "no system notifications" — the in-app UI (fall detection countdown,
 * Home contact alert cards) still works.
 */
export const Notifications: NotificationsModule | null =
  Platform.OS === "android" && isRunningInExpoGo()
    ? null
    : // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require("expo-notifications") as NotificationsModule);
