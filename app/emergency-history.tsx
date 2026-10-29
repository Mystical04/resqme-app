import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useMutation, useQuery } from "convex/react";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { ScreenHeader } from "@/components/screen-header";
import { TourButton, useTour } from "@/components/tour";
import { Palette as P } from "@/constants/theme";
import { approxAddress } from "@/utils/sos";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

type VictimItem = {
  _id: Id<"alerts">;
  category: string | null;
  type: string;
  status: string;
  latitude: number;
  longitude: number;
  triggeredAt: number;
  resolvedAt: number | null;
  cancelledAt: number | null;
};

type ResponderItem = {
  _id: Id<"alerts">;
  category: string | null;
  type: string;
  status: string;
  latitude: number;
  longitude: number;
  triggeredAt: number;
  resolvedAt: number | null;
  respondedAt: number;
  arrivedAt: number | null;
};

const CATEGORY_LABEL: Record<string, string> = {
  medical:     "Medical Emergency",
  physical:    "Physical Assault",
  security:    "Security Threat",
  fire_hazard: "Fire Hazard",
  unsure:      "Emergency (Unsure)",
};

const CATEGORY_ICON = {
  medical:     require("@/assets/images/ambulance_icon.png"),
  physical:    require("@/assets/images/physical_icon.png"),
  security:    require("@/assets/images/security_icon.png"),
  fire_hazard: require("@/assets/images/fire_icon.png"),
  unsure:      require("@/assets/images/unsure_icon.png"),
} as const;

type StatusTone = "green" | "neutral";

function relativeTime(ts: number): string {
  const diff = Math.floor((Date.now() - ts) / 1000);
  if (diff < 60) return "Just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function formatDate(ts: number): string {
  const d = new Date(ts);
  return (
    d.toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric" }) +
    ", " +
    d.toLocaleTimeString("en-MY", { hour: "2-digit", minute: "2-digit", hour12: true })
  );
}

function useLocationName(lat: number, lon: number): string {
  const [name, setName] = useState("Loading…");
  useEffect(() => {
    Location.reverseGeocodeAsync({ latitude: lat, longitude: lon })
      .then((r) => {
        if (r.length > 0) {
          const x = r[0];
          setName(approxAddress(x));
        }
      })
      .catch(() => setName("Unknown location"));
  }, [lat, lon]);
  return name;
}

function HistoryCard({
  category,
  type,
  latitude,
  longitude,
  triggeredAt,
  statusText,
  statusTone,
  dateTs,
  onDetail,
  onDelete,
}: {
  category: string | null;
  type: string;
  latitude: number;
  longitude: number;
  triggeredAt: number;
  statusText: string;
  statusTone: StatusTone;
  dateTs: number;
  onDetail: () => void;
  onDelete: () => void;
}) {
  const locationName = useLocationName(latitude, longitude);
  const catKey  = type === "fall_detected" ? "unsure" : (category ?? "unsure");
  const iconSrc = CATEGORY_ICON[catKey as keyof typeof CATEGORY_ICON] ?? CATEGORY_ICON.unsure;
  const label   = type === "fall_detected"
    ? "Fall Detected SOS"
    : (CATEGORY_LABEL[catKey] ?? "Emergency");
  const green = statusTone === "green";

  return (
    <TouchableOpacity style={cardStyles.card} onPress={onDetail} activeOpacity={0.7}>
      <View style={cardStyles.top}>
        <View style={cardStyles.iconBox}>
          <Image source={iconSrc} style={cardStyles.categoryIcon} resizeMode="contain" />
        </View>
        <View style={cardStyles.content}>
          <Text style={cardStyles.title} numberOfLines={1}>{label}</Text>
          <Text style={cardStyles.location} numberOfLines={1}>{locationName}</Text>
        </View>
        <TouchableOpacity onPress={onDelete} hitSlop={8} style={cardStyles.deleteBtn} accessibilityLabel="Delete record">
          <Ionicons name="trash-outline" size={18} color={P.textTertiary} />
        </TouchableOpacity>
      </View>

      <View style={cardStyles.metaRow}>
        <View style={[cardStyles.tag, green && { backgroundColor: P.greenTint }]}>
          <Text style={[cardStyles.tagText, green && { color: P.green }]}>{statusText}</Text>
        </View>
        <Text style={cardStyles.metaText} numberOfLines={1}>
          {relativeTime(triggeredAt)} · {formatDate(dateTs)}
        </Text>
        <Ionicons name="chevron-forward" size={16} color={P.textTertiary} />
      </View>
    </TouchableOpacity>
  );
}

type Tab = "victim" | "responder";

export default function EmergencyHistoryScreen() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("victim");

  const victimHistory    = useQuery(api.alerts.getVictimHistory);
  const responderHistory = useQuery(api.alerts.getResponderHistory);
  const deleteVictim     = useMutation(api.alerts.deleteVictimHistory);
  const deleteResponder  = useMutation(api.alerts.deleteResponderHistory);

  const loading = tab === "victim" ? victimHistory === undefined : responderHistory === undefined;

  const tour = useTour([
    { key: "tabs", title: "My SOS or Responded", text: "My SOS lists the alerts you sent. Responded lists the people you helped." },
    { key: "record", title: "Record", text: "Each record shows the emergency type, place, status and time. Tap it to see the full case report." },
    { key: "record", title: "Delete", text: "Tap the bin icon to remove a record from your history." },
  ]);

  function confirmDelete(onConfirm: () => Promise<unknown>) {
    Alert.alert(
      "Delete Record",
      "Remove this emergency record from your history?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            Promise.resolve(onConfirm()).catch(() =>
              Alert.alert("Could not delete record", "Please check your connection and try again."),
            );
          },
        },
      ]
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <ScreenHeader title="Emergency History" onBack={() => router.back()} right={<TourButton onPress={tour.start} />} />

      <ScrollView
        {...tour.scrollProps}
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Tab switcher */}
        <View ref={tour.target("tabs")} collapsable={false} style={styles.segment}>
          {(["victim", "responder"] as const).map((t) => (
            <TouchableOpacity
              key={t}
              style={[styles.segmentBtn, tab === t && styles.segmentBtnActive]}
              onPress={() => setTab(t)}
              activeOpacity={0.8}
            >
              <Text style={[styles.segmentText, tab === t && styles.segmentTextActive]}>
                {t === "victim" ? "My SOS" : "Responded"}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View ref={tour.target("record")} collapsable={false}>
        {loading ? (
          <ActivityIndicator color={P.ink} style={styles.loader} />
        ) : tab === "victim" ? (
          !victimHistory || victimHistory.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="time-outline" size={40} color={P.textTertiary} />
              <Text style={styles.emptyText}>No SOS history yet</Text>
            </View>
          ) : (
            (victimHistory as VictimItem[]).map((item) => (
              <HistoryCard
                key={String(item._id)}
                category={item.category}
                type={item.type}
                latitude={item.latitude}
                longitude={item.longitude}
                triggeredAt={item.triggeredAt}
                statusText={item.status === "resolved" ? "Resolved" : "Cancelled"}
                statusTone={item.status === "resolved" ? "green" : "neutral"}
                dateTs={item.resolvedAt ?? item.cancelledAt ?? item.triggeredAt}
                onDetail={() =>
                  router.push({
                    pathname: "/case-report",
                    params: { alertId: String(item._id), back: "1" },
                  } as any)
                }
                onDelete={() => confirmDelete(() => deleteVictim({ alertId: item._id }))}
              />
            ))
          )
        ) : (
          !responderHistory || responderHistory.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="time-outline" size={40} color={P.textTertiary} />
              <Text style={styles.emptyText}>No responder history yet</Text>
            </View>
          ) : (
            (responderHistory as ResponderItem[]).map((item) => (
              <HistoryCard
                key={String(item._id)}
                category={item.category}
                type={item.type}
                latitude={item.latitude}
                longitude={item.longitude}
                triggeredAt={item.triggeredAt}
                statusText={item.arrivedAt ? "Arrived" : "Responded"}
                statusTone={item.arrivedAt ? "green" : "neutral"}
                dateTs={item.resolvedAt ?? item.triggeredAt}
                onDetail={() =>
                  router.push({
                    pathname: "/responder-report",
                    params: { alertId: String(item._id), back: "1" },
                  } as any)
                }
                onDelete={() => confirmDelete(() => deleteResponder({ alertId: item._id }))}
              />
            ))
          )
        )}
        </View>
      </ScrollView>
      {tour.overlay}
    </View>
  );
}

const cardStyles = StyleSheet.create({
  card: {
    backgroundColor: P.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: P.border,
    padding: 14,
    marginBottom: 10,
  },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: P.background,
    alignItems: "center",
    justifyContent: "center",
  },
  categoryIcon: { width: 26, height: 26 },
  content: { flex: 1 },
  title: { fontSize: 15, fontWeight: "700", color: P.ink, marginBottom: 2 },
  location: { fontSize: 13, color: P.textSecondary },
  deleteBtn: { padding: 4 },

  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: P.border,
  },
  tag: {
    backgroundColor: P.background,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  tagText: { fontSize: 11, fontWeight: "700", color: P.textSecondary },
  metaText: { flex: 1, fontSize: 12, color: P.textTertiary },
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: P.background },

  scroll:        { flex: 1 },
  scrollContent: { padding: 20, paddingBottom: 40 },

  segment: {
    flexDirection: "row",
    backgroundColor: P.border,
    borderRadius: 12,
    padding: 3,
    marginBottom: 16,
  },
  segmentBtn: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentBtnActive: { backgroundColor: P.surface },
  segmentText:       { fontSize: 14, fontWeight: "600", color: P.textSecondary },
  segmentTextActive: { color: P.ink },

  loader:    { marginTop: 48 },
  emptyBox:  { alignItems: "center", paddingVertical: 60, gap: 10 },
  emptyText: { fontSize: 14, color: P.textTertiary },
});
