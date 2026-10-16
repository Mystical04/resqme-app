import { Ionicons } from "@expo/vector-icons";
import type { LocationObject } from "expo-location";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useSosTimer } from "@/context/sos-timer-context";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useCachedQuery } from "@/hooks/use-cached-query";
import {
  EMERGENCY_NUMBER,
  callEmergency,
  clearPendingSos,
  getBestFix,
  savePendingSos,
  sendSosSms,
  type PendingSos,
} from "@/utils/sos";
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
import { useSafeAreaInsets } from "react-native-safe-area-context";

const RED = "#DE2B2B";

const CATEGORIES = [
  {
    key: "medical",
    title: "Medical Emergency",
    description:
      "Sudden illness, cardiac arrest, fainting, asthma attacks, or seizures.",
    icon: require("@/assets/images/ambulance_icon.png"),
  },
  {
    key: "physical",
    title: "Physical Accident",
    description:
      "Vehicle/motorcycle crashes on campus, severe falls, or sports injuries.",
    icon: require("@/assets/images/physical_icon.png"),
  },
  {
    key: "security",
    title: "Security Threat",
    description:
      "Harassment, assault, robbery, or a student feeling physically unsafe walking alone at night.",
    icon: require("@/assets/images/security_icon.png"),
  },
  {
    key: "fire_hazard",
    title: "Fire Hazard",
    description:
      "Lab accidents, electrical fires, or chemical spills in the faculty buildings.",
    icon: require("@/assets/images/fire_icon.png"),
  },
  {
    key: "unsure",
    title: "I Need Help / Unsure",
    description: "A general distress signal.",
    icon: require("@/assets/images/unsure_icon.png"),
  },
] as const;

type CategoryKey = (typeof CATEGORIES)[number]["key"];

// How long to wait for the server before offering SMS / 999 (the SOS keeps retrying)
const SEND_TIMEOUT_MS = 8000;

type Fallback = "offline" | "no_location" | "failed";
const FALLBACK_TEXT: Record<Fallback, { title: string; body: string }> = {
  offline: {
    title: "No connection",
    body: `Your SOS will be sent automatically as soon as the connection returns. Don't wait — alert your emergency contacts by SMS or call ${EMERGENCY_NUMBER}.`,
  },
  no_location: {
    title: "Location unavailable",
    body: `We couldn't get your location. Turn on Location and try again, or alert your emergency contacts by SMS or call ${EMERGENCY_NUMBER}.`,
  },
  failed: {
    title: "SOS not sent",
    body: `Something went wrong sending your SOS. Alert your emergency contacts by SMS or call ${EMERGENCY_NUMBER}.`,
  },
};

export default function SosConfirmScreen() {
  const router    = useRouter();
  // Opened by fall detection — sent even if the profile is incomplete (user may be unconscious)
  const { source } = useLocalSearchParams<{ source?: string }>();
  const insets    = useSafeAreaInsets();
  const { sosTimer } = useSosTimer();
  const [count, setCount] = useState<number>(sosTimer);
  const [loading, setLoading] = useState(false);

  const createAlert = useMutation(api.alerts.create);
  const communities = useQuery(api.communities.list);
  // Kept on the phone so the SMS fallback works without signal
  const contacts = useCachedQuery("emergencyContacts", api.emergencyContacts.list);

  const [fallback, setFallback] = useState<Fallback | null>(null);
  const [fix, setFix] = useState<LocationObject | null>(null);
  const [lastCategory, setLastCategory] = useState<CategoryKey | undefined>();

  // Who can see the SOS — chosen before it is created so it is never briefly public.
  // Empty = Public. Otherwise "my_contacts" and/or community ids.
  const [shareWith, setShareWith] = useState<Set<string>>(new Set());
  const shareFilters = [
    { id: "public", label: "Public" },
    { id: "my_contacts", label: "My Contacts" },
    ...(communities ?? []).map((c) => ({ id: c._id, label: c.name })),
  ];

  function toggleShare(id: string) {
    const next = new Set(id === "public" ? [] : shareWith);
    if (id !== "public") {
      if (next.has(id)) next.delete(id);
      else next.add(id);
    }
    setShareWith(next);
  }

  // Stable ref so the useEffect doesn't need createAlert/router in its deps
  const broadcastRef = useRef<(category?: CategoryKey) => Promise<void>>(async () => {});
  broadcastRef.current = async (category?: CategoryKey) => {
    setLoading(true);
    setFallback(null);
    setLastCategory(category);

    // High-accuracy fix, else last known position — never a fake 0,0
    const pos = await getBestFix();
    setFix(pos);
    if (!pos) {
      setLoading(false);
      setFallback("no_location");
      return;
    }

    // Saved on the phone first (offline outbox); the same clientRequestId makes retries safe
    const sos: PendingSos = {
      args: {
        type:      source === "fall" ? "fall_detected" : "manual",
        category,
        latitude:  pos.coords.latitude,
        longitude: pos.coords.longitude,
        locationAccuracy: pos.coords.accuracy ?? undefined,
        clientRequestId:  `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
        shareWithContacts:     shareWith.has("my_contacts"),
        shareWithCommunityIds: [...shareWith].filter((f) => f !== "my_contacts"),
      },
      share: [...shareWith].join(","),
      savedAt: Date.now(),
    };
    await savePendingSos(sos);

    let settled = false;
    const sending = createAlert({
      ...sos.args,
      shareWithCommunityIds: sos.args.shareWithCommunityIds as Id<"communities">[],
    })
      .then(async (alertId) => {
        settled = true;
        await clearPendingSos();
        // pathname typed via cast — Expo Router typed routes regenerate on next `expo start`
        router.replace({
          pathname: "/sos-broadcast" as any,
          params: { alertId, share: sos.share, ...(category ? { category } : {}) },
        });
      })
      .catch(async (err) => {
        settled = true;
        await clearPendingSos();
        setLoading(false);
        setFallback("failed");
        // e.g. suspended account — the SMS / 999 fallback stays available
        if (err instanceof ConvexError) Alert.alert("SOS not sent", String(err.data));
      });

    // No answer in time (no signal): offer SMS / 999 while Convex keeps retrying in the background
    await Promise.race([sending, new Promise((resolve) => setTimeout(resolve, SEND_TIMEOUT_MS))]);
    if (!settled) {
      setLoading(false);
      setFallback("offline");
    }
  };

  async function handleSms() {
    const emergency = CATEGORIES.find((c) => c.key === lastCategory)?.title ?? "Emergency";
    const sent = await sendSosSms((contacts ?? []).map((c) => c.phoneNumber), fix, emergency);
    if (!sent) Alert.alert("SMS unavailable", `This device can't send SMS. Please call ${EMERGENCY_NUMBER}.`);
  }

  const hasFiredRef = useRef(false);

  useEffect(() => {
    if (loading) return;
    if (count <= 0) {
      if (!hasFiredRef.current) {
        hasFiredRef.current = true;
        broadcastRef.current(undefined);
      }
      return;
    }
    const timer = setTimeout(() => setCount((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [count, loading]);

  const handleSelect = useCallback((category: CategoryKey) => {
    if (hasFiredRef.current) return;
    hasFiredRef.current = true;
    broadcastRef.current(category);
  }, []);

  return (
    <View style={styles.root}>
      <StatusBar style="light" />

      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity
          onPress={() => router.back()}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Emergency</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Subtitle */}
        <Text style={styles.subtitle}>
          You have {sosTimer} seconds to choose. If the timer hits zero, it
          automatically broadcasts the SOS.
        </Text>

        {/* Share with */}
        <Text style={styles.servicesLabel}>Share with</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipsScroll}
          contentContainerStyle={styles.chipsRow}
        >
          {shareFilters.map((f) => {
            const active = f.id === "public" ? shareWith.size === 0 : shareWith.has(f.id);
            return (
              <TouchableOpacity
                key={f.id}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => toggleShare(f.id)}
                activeOpacity={0.75}
                disabled={loading}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{f.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Available services + Timer row */}
        <View style={styles.servicesRow}>
          <Text style={styles.servicesLabel}>Available services</Text>
          <Text style={styles.timerLabel}>Timer: {count}s</Text>
        </View>

        {/* Category cards */}
        {CATEGORIES.map((cat) => (
          <TouchableOpacity
            key={cat.key}
            style={styles.card}
            onPress={() => handleSelect(cat.key)}
            activeOpacity={0.7}
            disabled={loading}
          >
            <Image
              source={cat.icon}
              style={styles.cardIcon}
              resizeMode="contain"
            />
            <View style={styles.cardText}>
              <Text style={styles.cardTitle}>{cat.title}</Text>
              <Text style={styles.cardDesc}>{cat.description}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#aaa" />
          </TouchableOpacity>
        ))}

        {/* Cancel SOS */}
        <TouchableOpacity
          style={styles.cancelBtn}
          onPress={() => router.back()}
          activeOpacity={0.8}
        >
          <Text style={styles.cancelText}>Cancel SOS</Text>
        </TouchableOpacity>
      </ScrollView>
      {loading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator color={RED} size="large" />
        </View>
      )}

      {/* Fallback when the SOS can't reach the server or there's no location */}
      {fallback && (
        <View style={styles.fallbackOverlay}>
          <View style={styles.fallbackCard}>
            <Ionicons
              name={fallback === "no_location" ? "location-outline" : "cloud-offline-outline"}
              size={40}
              color={RED}
            />
            <Text style={styles.fallbackTitle}>{FALLBACK_TEXT[fallback].title}</Text>
            <Text style={styles.fallbackBody}>{FALLBACK_TEXT[fallback].body}</Text>
            {fallback === "offline" && (
              <View style={styles.retryingRow}>
                <ActivityIndicator color={RED} size="small" />
                <Text style={styles.retryingText}>Still trying to send your SOS…</Text>
              </View>
            )}

            <TouchableOpacity style={styles.fallbackBtn} onPress={handleSms} activeOpacity={0.85}>
              <Ionicons name="chatbubble-ellipses" size={18} color="#fff" />
              <Text style={styles.fallbackBtnText}>SMS my emergency contacts</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.fallbackBtn} onPress={callEmergency} activeOpacity={0.85}>
              <Ionicons name="call" size={18} color="#fff" />
              <Text style={styles.fallbackBtnText}>Call {EMERGENCY_NUMBER}</Text>
            </TouchableOpacity>
            {fallback === "no_location" && (
              <TouchableOpacity
                style={styles.fallbackSecondary}
                onPress={() => broadcastRef.current(lastCategory)}
              >
                <Text style={styles.fallbackSecondaryText}>Try again</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.fallbackSecondary} onPress={() => router.back()}>
              <Text style={styles.fallbackSecondaryText}>
                {fallback === "offline" ? "Close (keep trying in background)" : "Close"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#FFEEEE",
  },
  header: {
    backgroundColor: RED,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  headerSpacer: { width: 24 },
  headerTitle: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "700",
  },

  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  subtitle: {
    fontSize: 14,
    fontWeight: "300",
    color: "#070707",
    textAlign: "center",
    marginBottom: 20,
    lineHeight: 20,
  },
  servicesRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  servicesLabel: {
    fontSize: 16,
    fontWeight: "400",
    color: "#070707",
  },
  timerLabel: {
    fontSize: 16,
    fontWeight: "400",
    color: "#070707",
  },
  chipsScroll: {
    marginTop: 8,
    marginBottom: 20,
    marginHorizontal: -20,
  },
  chipsRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 2,
  },
  chip: {
    backgroundColor: "#fff",
    borderRadius: 32,
    paddingHorizontal: 16,
    paddingVertical: 9,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 2,
  },
  chipActive: { backgroundColor: "#070707" },
  chipText: { fontSize: 14, color: "#070707", fontWeight: "500" },
  chipTextActive: { color: "#fff" },
  card: {
    backgroundColor: "#fff",
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  cardIcon: {
    width: 40,
    height: 40,
    marginRight: 14,
  },
  cardText: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#070707",
    marginBottom: 2,
  },
  cardDesc: {
    fontSize: 12,
    fontWeight: "300",
    color: "#070707",
    lineHeight: 16,
  },
  cancelBtn: {
    backgroundColor: RED,
    borderRadius: 48,
    height: 70,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 24,
  },
  cancelText: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "700",
  },
  fallbackOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    paddingHorizontal: 20,
    zIndex: 100,
  },
  fallbackCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 20,
    alignItems: "center",
    gap: 10,
  },
  fallbackTitle: { fontSize: 20, fontWeight: "700", color: "#070707" },
  fallbackBody: { fontSize: 14, color: "#070707", textAlign: "center", lineHeight: 20 },
  retryingRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  retryingText: { fontSize: 13, color: "rgba(7,7,7,0.6)" },
  fallbackBtn: {
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: RED,
    borderRadius: 48,
    height: 52,
  },
  fallbackBtnText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  fallbackSecondary: { paddingVertical: 6 },
  fallbackSecondaryText: { color: RED, fontSize: 14, fontWeight: "600" },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(255,255,255,0.75)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 99,
  },
});
