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
import { SafeAreaView } from "react-native-safe-area-context";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

const RED  = "#DE2B2B";
const CREAM = "#FFEDED";
const DARK  = "#070707";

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

const CATEGORY_BG: Record<string, string> = {
  medical:     "#FFDED0",
  physical:    "#FFE8D0",
  security:    "#D0DEFF",
  fire_hazard: "#FFD0D0",
  unsure:      "#E0E0E0",
};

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
          setName(x.name ?? x.street ?? x.district ?? x.city ?? "Unknown location");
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
  dateTs,
  role,
  onDetail,
  onDelete,
}: {
  category: string | null;
  type: string;
  latitude: number;
  longitude: number;
  triggeredAt: number;
  statusText: string;
  dateTs: number;
  role: "victim" | "responder";
  onDetail: () => void;
  onDelete: () => void;
}) {
  const locationName = useLocationName(latitude, longitude);
  const catKey  = type === "fall_detected" ? "unsure" : (category ?? "unsure");
  const iconSrc = CATEGORY_ICON[catKey as keyof typeof CATEGORY_ICON] ?? CATEGORY_ICON.unsure;
  const iconBg  = CATEGORY_BG[catKey] ?? "#E0E0E0";
  const label   = type === "fall_detected"
    ? "Fall Detected SOS"
    : (CATEGORY_LABEL[catKey] ?? "Emergency");

  return (
    <View style={cardStyles.card}>
      <View style={cardStyles.top}>
        <View style={[cardStyles.iconBox, { backgroundColor: iconBg }]}>
          <Image source={iconSrc} style={cardStyles.categoryIcon} resizeMode="contain" />
        </View>
        <View style={cardStyles.content}>
          <View style={cardStyles.titleRow}>
            <Text style={cardStyles.title} numberOfLines={1}>{label}</Text>
            {role === "victim" ? (
              <View style={cardStyles.victimBadge}>
                <Text style={cardStyles.victimBadgeText}>Victim</Text>
              </View>
            ) : (
              <View style={cardStyles.responderBadge}>
                <Text style={cardStyles.responderBadgeText}>Responder</Text>
              </View>
            )}
          </View>
          <Text style={cardStyles.location} numberOfLines={2}>Location: {locationName}</Text>
        </View>
      </View>

      <View style={cardStyles.metaRow}>
        <Text style={cardStyles.metaTime}>{relativeTime(triggeredAt)}</Text>
        <Text style={cardStyles.metaDot}> • </Text>
        <Text style={cardStyles.metaStatus} numberOfLines={1}>{statusText}</Text>
        <Text style={cardStyles.metaDate} numberOfLines={1}>{formatDate(dateTs)}</Text>
      </View>

      <View style={cardStyles.detailRow}>
        <TouchableOpacity onPress={onDelete} activeOpacity={0.7} style={cardStyles.deleteBtn}>
          <Ionicons name="trash-outline" size={18} color={RED} />
        </TouchableOpacity>
        <TouchableOpacity onPress={onDetail} activeOpacity={0.7} style={cardStyles.detailBtn}>
          <Text style={cardStyles.detailText}>More detail</Text>
        </TouchableOpacity>
      </View>
    </View>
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
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <StatusBar style="light" />
      <View style={styles.container}>

        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.headerBtn} activeOpacity={0.7}>
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Emergency History</Text>
          <View style={styles.headerBtn} />
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.pageTitle}>Emergency History</Text>
          <Text style={styles.subtitle}>
            A complete record of your past SOS alerts and emergencies you have responded to.
          </Text>
          <View style={styles.divider} />

          {/* Tab switcher */}
          <View style={styles.tabRow}>
            <TouchableOpacity
              style={[styles.tabBtn, tab === "victim" && styles.tabBtnActive]}
              onPress={() => setTab("victim")}
              activeOpacity={0.8}
            >
              <Text style={[styles.tabText, tab === "victim" && styles.tabTextActive]}>Victim</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tabBtn, tab === "responder" && styles.tabBtnActive]}
              onPress={() => setTab("responder")}
              activeOpacity={0.8}
            >
              <Text style={[styles.tabText, tab === "responder" && styles.tabTextActive]}>Responder</Text>
            </TouchableOpacity>
          </View>

          {loading ? (
            <ActivityIndicator color={RED} size="large" style={styles.loader} />
          ) : tab === "victim" ? (
            !victimHistory || victimHistory.length === 0 ? (
              <View style={styles.emptyBox}>
                <Ionicons name="time-outline" size={52} color="rgba(7,7,7,0.18)" />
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
                  statusText={item.status === "resolved" ? "Status: Resolved" : "Status: Cancelled"}
                  dateTs={item.resolvedAt ?? item.cancelledAt ?? item.triggeredAt}
                  role="victim"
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
                <Ionicons name="time-outline" size={52} color="rgba(7,7,7,0.18)" />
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
                  statusText={item.arrivedAt ? "Status: Arrived at scene" : "Status: Responded"}
                  dateTs={item.resolvedAt ?? item.triggeredAt}
                  role="responder"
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

          <View style={{ height: 24 }} />
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const cardStyles = StyleSheet.create({
  card: {
    backgroundColor: "#fff",
    borderRadius: 11,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
    overflow: "hidden",
  },
  top: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    gap: 12,
  },
  iconBox: {
    width: 52,
    height: 52,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  content: { flex: 1 },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
    flexWrap: "nowrap",
  },
  title: { flex: 1, fontSize: 15, fontWeight: "600", color: DARK },
  victimBadge: {
    backgroundColor: "#F9EC9B",
    borderRadius: 13,
    paddingHorizontal: 10,
    paddingVertical: 2,
    flexShrink: 0,
  },
  victimBadgeText: { fontSize: 11, fontWeight: "600", color: "#964100" },
  responderBadge: {
    backgroundColor: "#A3B5FF",
    borderRadius: 13,
    paddingHorizontal: 10,
    paddingVertical: 2,
    flexShrink: 0,
  },
  responderBadgeText: { fontSize: 11, fontWeight: "600", color: "#0033FF" },
  location: { fontSize: 12, color: "rgba(7,7,7,0.5)", lineHeight: 17 },

  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  metaTime:   { fontSize: 10, color: "rgba(7,7,7,0.45)", flexShrink: 0 },
  metaDot:    { fontSize: 10, color: "rgba(7,7,7,0.3)",  flexShrink: 0 },
  metaStatus: { fontSize: 10, color: "rgba(7,7,7,0.45)", flex: 1 },
  metaDate:   { fontSize: 10, color: "rgba(7,7,7,0.45)", textAlign: "right", flexShrink: 0 },

  detailRow: {
    borderTopWidth: 1,
    borderTopColor: "#F0F0F0",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  deleteBtn:  { padding: 4 },
  detailBtn:  { paddingHorizontal: 4 },
  detailText: { fontSize: 13, color: RED, fontWeight: "600" },
  categoryIcon:  { width: 32, height: 32 },
});

const styles = StyleSheet.create({
  safeArea:  { flex: 1, backgroundColor: RED },
  container: { flex: 1, backgroundColor: CREAM },

  header: {
    backgroundColor: RED,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 16,
  },
  headerBtn:   { width: 36, alignItems: "center" },
  headerTitle: { color: "#fff", fontSize: 18, fontWeight: "700" },

  scroll:        { flex: 1 },
  scrollContent: { padding: 16 },

  pageTitle: { fontSize: 24, fontWeight: "700", color: DARK, marginBottom: 6 },
  subtitle:  { fontSize: 14, color: "rgba(7,7,7,0.5)", lineHeight: 20, marginBottom: 14 },
  divider:   { height: 1, backgroundColor: "#D0D0D0", marginBottom: 16 },

  tabRow: { flexDirection: "row", gap: 10, marginBottom: 16 },
  tabBtn: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "#E0E0E0",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 1,
  },
  tabBtnActive: { backgroundColor: RED, borderColor: RED },
  tabText:      { fontSize: 15, fontWeight: "600", color: DARK },
  tabTextActive: { color: "#fff" },

  loader:    { marginTop: 48 },
  emptyBox:  { alignItems: "center", paddingVertical: 60, gap: 12 },
  emptyText: { fontSize: 15, color: "rgba(7,7,7,0.35)" },
});
