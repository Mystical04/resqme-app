import { useQuery } from "convex/react";
import { useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import { Platform } from "react-native";

import { useFallDetection } from "@/context/fall-detection-context";
import { api } from "@/convex/_generated/api";
import { contactAlertText } from "@/convex/contactAlertText";
import { Notifications } from "@/utils/notifications";
import { isPushActive } from "@/utils/push";

/**
 * Watches the user's contacts' SOS (one small live query). When this device has no push token
 * it shows the same notification locally while ResQMe is running. On Android Expo Go there are
 * no notifications at all; the Home contact alert card still shows the live status.
 * Tapping any contact-alert notification opens Home, where the contact alert card is shown.
 */
export function ContactAlertNotifier() {
  const router = useRouter();
  const rows = useQuery(api.contactAlerts.listMine);
  const { appNotificationsEnabled } = useFallDetection();
  const seenRef = useRef<Map<string, string> | null>(null);

  useEffect(() => {
    if (!rows) return;
    const prev = seenRef.current;
    seenRef.current = new Map(rows.map((r) => [r._id, r.status]));
    // First load: already shown on the Home card. Push devices got a system notification.
    if (!prev || !Notifications || isPushActive() || !appNotificationsEnabled) return;

    for (const r of rows) {
      if (prev.get(r._id) === r.status) continue;
      if (prev.has(r._id) && r.status === "active") continue; // responder dropped out: silent
      Notifications.scheduleNotificationAsync({
        content: {
          ...contactAlertText(r),
          sound: true,
          data: { kind: "contact_alert" },
          ...(Platform.OS === "android" && { channelId: "contact_alerts" }),
        },
        trigger: null,
      }).catch(() => {});
    }
  }, [rows, appNotificationsEnabled]);

  useEffect(() => {
    if (!Notifications) return;
    const open = (response: import("expo-notifications").NotificationResponse) => {
      const kind = response.notification.request.content.data?.kind;
      if (kind === "contact_alert") router.navigate("/(tabs)");
      else if (kind === "sos") router.navigate("/(tabs)/alerts"); // SOS pushes to responders
    };
    // A tap that launched the app arrives before this mounts (it waits for sign-in)
    const last = Notifications.getLastNotificationResponse();
    if (last) {
      open(last);
      Notifications.clearLastNotificationResponseAsync().catch(() => {});
    }
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [router]);

  return null;
}
