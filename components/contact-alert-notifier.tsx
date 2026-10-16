import { useQuery } from "convex/react";
import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import { Platform } from "react-native";

import { useFallDetection } from "@/context/fall-detection-context";
import { api } from "@/convex/_generated/api";
import { contactAlertText } from "@/convex/contactAlertText";
import { isPushActive } from "@/utils/push";

/**
 * Watches the user's contacts' SOS (one small live query). When this device can't receive
 * push (e.g. Android Expo Go) it shows the same notification locally while ResQMe is running.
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
    if (!prev || isPushActive() || !appNotificationsEnabled) return;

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
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      if (response.notification.request.content.data?.kind === "contact_alert") {
        router.navigate("/(tabs)");
      }
    });
    return () => sub.remove();
  }, [router]);

  return null;
}
