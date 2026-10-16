import { useAuth } from "@clerk/clerk-expo";
import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useFocusEffect, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Image,
  Linking,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { api } from "@/convex/_generated/api";
import { useAction, useMutation, useQuery } from "convex/react";
import { useFallDetection } from "@/context/fall-detection-context";
import { ContactAlertCards } from "@/components/contact-alert-cards";
import { useCachedQuery } from "@/hooks/use-cached-query";
import { useProfileCompletion } from "@/hooks/use-profile-completion";

import emergencyIcon from "@/assets/images/emergency_icon.png";
import emergencyPersonIcon from "@/assets/images/emergency_person_icon.png";
import faqIcon from "@/assets/images/faq_icon.png";
import firstAidIcon from "@/assets/images/first-aid.png";
import medicalCardIcon from "@/assets/images/medical_card_icon.png";
import socialIcon from "@/assets/images/social_icon.png";

function relativeTime(ts: number | undefined | null): string {
  if (!ts) return "Never";
  const diff = Math.floor((Date.now() - ts) / 1000);
  if (diff < 60) return "Just now";
  if (diff < 3600) {
    const m = Math.floor(diff / 60);
    return `${m} minute${m !== 1 ? "s" : ""} ago`;
  }
  if (diff < 86400) {
    const h = Math.floor(diff / 3600);
    return `${h} hour${h !== 1 ? "s" : ""} ago`;
  }
  const d = Math.floor(diff / 86400);
  return `${d} day${d !== 1 ? "s" : ""} ago`;
}

function formatNewsDate(ms: number): string {
  return new Date(ms).toLocaleDateString("en-MY", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const RED = "#DE2B2B";
const CREAM = "#FFEDED";
const DARK = "#361717";

const GREEN = "#2E9E6B";
const AMBER = "#D67321";

const CARD_COLORS = ["#DE2B2B", "#1A7FC1", "#2E9E6B", "#D67321", "#8B44AC"];

// "Nearby" for the home summary — same 5 km as the broadcast circle on the SOS map
const NEARBY_RADIUS_KM = 5;

type Coords = { latitude: number; longitude: number };

function haversineKm(a: Coords, b: Coords): number {
  const R = 6371;
  const dLat = ((b.latitude - a.latitude) * Math.PI) / 180;
  const dLon = ((b.longitude - a.longitude) * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.latitude * Math.PI) / 180) *
      Math.cos((b.latitude * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function formatDistance(km: number): string {
  return km < 1 ? `~${Math.round(km * 1000)} m` : `~${km.toFixed(1)} km`;
}

const CATEGORY_LABELS: Record<string, string> = {
  medical: "Medical Emergency",
  physical: "Physical Distress",
  security: "Security Threat",
  fire_hazard: "Fire Hazard",
  unsure: "Emergency",
};

const QUICK_ITEMS = [
  {
    key: "contacts",
    label: "Emergency contacts",
    subtitle: "Manage your contacts",
    icon: emergencyPersonIcon,
    iconBg: "#FFE4E4",
  },
  {
    key: "firstaid",
    label: "First aid guides",
    subtitle: "Step-by-step help",
    icon: firstAidIcon,
    iconBg: "#E4F5EC",
  },
  {
    key: "medid",
    label: "Medical ID",
    subtitle: "Your health profile",
    icon: medicalCardIcon,
    iconBg: "#E4EEFF",
  },
  {
    key: "facility",
    label: "Health facilities",
    subtitle: "Nearby hospitals",
    icon: socialIcon,
    iconBg: "#EEE4FF",
  },
  {
    key: "faq",
    label: "FAQ",
    subtitle: "Common questions",
    icon: faqIcon,
    iconBg: "#FFF5E4",
  },
  {
    key: "history",
    label: "Emergency history",
    subtitle: "Past SOS cases",
    icon: emergencyIcon,
    iconBg: "#F0F0F0",
  },
];

export default function HomeScreen() {
  const { signOut } = useAuth();
  const router = useRouter();

  const convexUser = useQuery(api.users.getCurrentUser);
  const displayEmail = convexUser?.email ?? "User";

  const news = useQuery(api.news.getLatestNews);
  const doRefreshNews = useAction(api.news.refreshNews);
  const activeAlerts = useQuery(api.alerts.listActive);

  const [myCoords, setMyCoords] = useState<Coords | null>(null);
  const [locationGranted, setLocationGranted] = useState<boolean | null>(null);

  // Responder network: your duty status and on-duty responders near you
  const isOnDuty = convexUser?.isAvailable ?? false;
  const setAvailability = useMutation(api.users.setAvailability);
  const upsertLocation = useMutation(api.locations.upsert);
  const respondersNearby = useQuery(
    api.locations.countRespondersNearby,
    myCoords ? { ...myCoords, radiusKm: NEARBY_RADIUS_KM } : "skip",
  );

  // Safety readiness — ordered by importance; the first missing item is suggested next
  const profileCompletion = useProfileCompletion();
  const medical = useCachedQuery("medicalProfile", api.medicalProfile.getMedicalProfile);
  const contacts = useCachedQuery("emergencyContacts", api.emergencyContacts.list);
  const { isFallDetectionEnabled, setIsFallDetectionEnabled } = useFallDetection();
  const readiness = [
    {
      done: (contacts?.length ?? 0) > 0,
      label: "Add an emergency contact",
      onPress: () => router.push("/(tabs)/contacts"),
    },
    {
      done: profileCompletion?.missing.length === 0,
      label: "Complete your profile to unlock SOS",
      onPress: () => router.push("/(tabs)/account"),
    },
    {
      done: !!(medical?.bloodType || medical?.allergy || medical?.medicalCondition || medical?.currentMedications),
      label: "Complete your Medical ID",
      onPress: () => router.push("/medical-id"),
    },
    {
      done: locationGranted === true,
      label: "Allow location access",
      onPress: () => Linking.openSettings(),
    },
    {
      done: isFallDetectionEnabled,
      label: "Turn on fall detection",
      onPress: () => setIsFallDetectionEnabled(true),
    },
  ];
  const readyCount = readiness.filter((r) => r.done).length;
  const nextStep = readiness.find((r) => !r.done);
  const [fetchTriggered, setFetchTriggered] = useState(false);
  const [showAllBulletins, setShowAllBulletins] = useState(false);

  // Seed news on first load if the DB is empty
  useEffect(() => {
    if (!fetchTriggered && news !== undefined && news.length === 0) {
      setFetchTriggered(true);
      doRefreshNews().catch(() => {});
    }
  }, [news, fetchTriggered, doRefreshNews]);

  const allBulletins = news ?? [];
  const bulletinNewsList = showAllBulletins
    ? allBulletins
    : allBulletins.slice(0, 4);

  // Refresh the user's position whenever Home is shown, to count emergencies and responders
  // nearby. On-duty responders also share it so others can see them in "responders nearby".
  useFocusEffect(
    useCallback(() => {
      (async () => {
        const { status } = await Location.requestForegroundPermissionsAsync();
        setLocationGranted(status === "granted");
        if (status !== "granted") return;
        const pos =
          (await Location.getLastKnownPositionAsync()) ??
          (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
        const c = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
        setMyCoords(c);
        if (isOnDuty) upsertLocation(c).catch(() => {});
      })().catch(() => {});
    }, [isOnDuty, upsertLocation]),
  );

  // Emergencies other people raised (your own SOS isn't counted), within range when location is known
  const othersAlerts = (activeAlerts ?? []).filter((a) => a.victimId !== convexUser?._id);
  const withDistance = othersAlerts.map((a) => ({
    ...a,
    distanceKm: myCoords ? haversineKm(myCoords, a) : null,
  }));
  const nearby = myCoords
    ? withDistance.filter((a) => (a.distanceKm ?? 0) <= NEARBY_RADIUS_KM)
    : withDistance;
  const furtherAway = othersAlerts.length - nearby.length;
  const awaitingCount = nearby.filter((a) => !a.hasAcceptedResponder).length;
  const helpingCount = nearby.length - awaitingCount;
  const nearestKm = myCoords && nearby.length > 0
    ? Math.min(...nearby.map((a) => a.distanceKm ?? Infinity))
    : null;
  const categoryCounts = Object.entries(
    nearby.reduce<Record<string, number>>((acc, a) => {
      const label = CATEGORY_LABELS[a.category ?? "unsure"];
      acc[label] = (acc[label] ?? 0) + 1;
      return acc;
    }, {}),
  ).sort((x, y) => y[1] - x[1]);

  return (
    <SafeAreaView style={styles.safeAreaTop} edges={["top"]}>
      <StatusBar style="light" />
      <View style={styles.container}>
        {/* ── Header ── */}
        <View style={styles.header}>
          <View style={{ flex: 1, marginRight: 8 }}>
            <Text style={styles.headerRole}>ResQMe User</Text>
            <Text
              style={styles.headerName}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              Hello, {displayEmail}
            </Text>
            <Text style={styles.headerSub}>
              Last Login: {relativeTime(convexUser?.lastLoginAt)}
            </Text>
          </View>
          <View style={styles.headerRight}>
            <TouchableOpacity>
              <Ionicons name="notifications" size={24} color="#fff" />
            </TouchableOpacity>
            {/* TEMP: logout button for testing */}
            <TouchableOpacity
              onPress={() => signOut()}
              style={{
                backgroundColor: "#fff",
                borderRadius: 8,
                paddingHorizontal: 10,
                paddingVertical: 6,
              }}
            >
              <Text style={{ color: RED, fontWeight: "bold", fontSize: 12 }}>
                Log Out
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Scrollable body ── */}
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* ── SOS from people who saved you as a contact (any distance) ── */}
          <ContactAlertCards />

          {/* ── Active Alerts Banner ── */}
          <View style={styles.alertsBannerCard}>
            {activeAlerts === undefined ? (
              <View style={styles.alertsClear}>
                <Ionicons
                  name="shield-checkmark-outline"
                  size={36}
                  color="#BBB8B8"
                />
                <Text style={[styles.alertsClearTitle, { color: "#BBB8B8" }]}>
                  Loading…
                </Text>
              </View>
            ) : nearby.length === 0 ? (
              <View style={styles.calmCard}>
                {/* Status */}
                <View style={styles.calmRow}>
                  <Ionicons name="shield-checkmark" size={22} color={GREEN} />
                  <View style={styles.calmGrow}>
                    <Text style={styles.calmTitle}>
                      {myCoords
                        ? `No emergencies within ${NEARBY_RADIUS_KM} km`
                        : "No active emergencies"}
                    </Text>
                    {furtherAway > 0 && (
                      <Text style={styles.calmSub}>{furtherAway} further away</Text>
                    )}
                  </View>
                </View>

                <View style={styles.calmDivider} />

                {/* Responder network */}
                <View style={styles.calmRow}>
                  <Ionicons name="people" size={20} color={DARK} />
                  <Text style={[styles.calmText, styles.calmGrow]} numberOfLines={2}>
                    {!myCoords
                      ? "Turn on location to see responders nearby"
                      : respondersNearby === undefined
                        ? "Checking responders nearby…"
                        : `${respondersNearby} responder${respondersNearby === 1 ? "" : "s"} on duty nearby`}
                  </Text>
                  <Text style={styles.calmSub}>{isOnDuty ? "On duty" : "Off duty"}</Text>
                  <Switch
                    value={isOnDuty}
                    onValueChange={(v) => {
                      setAvailability({ isAvailable: v }).catch(() =>
                        Alert.alert("Could not update duty", "Please check your connection and try again."),
                      );
                    }}
                    trackColor={{ true: GREEN, false: "#CCCCCC" }}
                    thumbColor="#FFFFFF"
                  />
                </View>

                <View style={styles.calmDivider} />

                {/* Safety readiness */}
                <TouchableOpacity
                  style={styles.calmRow}
                  disabled={!nextStep}
                  onPress={nextStep?.onPress}
                  activeOpacity={0.7}
                >
                  <Ionicons
                    name={nextStep ? "checkmark-circle-outline" : "checkmark-circle"}
                    size={20}
                    color={nextStep ? AMBER : GREEN}
                  />
                  <View style={styles.calmGrow}>
                    <View style={styles.readinessHeader}>
                      <Text style={styles.calmText}>Safety readiness</Text>
                      <Text style={styles.calmSub}>{readyCount}/{readiness.length}</Text>
                    </View>
                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          { width: `${(readyCount / readiness.length) * 100}%` },
                        ]}
                      />
                    </View>
                    <Text style={[styles.calmSub, nextStep && styles.nextStep]}>
                      {nextStep ? `Next: ${nextStep.label}  ›` : "You're fully prepared"}
                    </Text>
                  </View>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                style={[
                  styles.summaryCard,
                  // Red while someone still needs a responder, amber once all have help coming
                  { backgroundColor: awaitingCount > 0 ? RED : "#D67321" },
                ]}
                onPress={() => router.push("/(tabs)/alerts")}
                activeOpacity={0.9}
              >
                <View style={styles.alertTopRow}>
                  <View style={styles.alertBadge}>
                    <Text style={styles.alertBadgeText}>ACTIVE EMERGENCIES</Text>
                  </View>
                  <Text style={styles.summaryMeta}>
                    {myCoords ? `Within ${NEARBY_RADIUS_KM} km` : "Location off"}
                  </Text>
                </View>

                <View style={styles.summaryCountRow}>
                  <Text style={styles.summaryCount}>{nearby.length}</Text>
                  <Text style={styles.summaryCountLabel}>
                    {nearby.length === 1 ? "emergency" : "emergencies"}
                    {myCoords ? " near you" : ""}
                  </Text>
                </View>

                <Text style={styles.summaryCategories} numberOfLines={1}>
                  {categoryCounts.map(([label, n]) => `${label} ${n}`).join("  ·  ")}
                </Text>

                <View style={styles.alertBottomRow}>
                  <Text style={styles.summaryStatus} numberOfLines={1}>
                    {awaitingCount} awaiting responder · {helpingCount} help on the way
                  </Text>
                  <Text style={styles.summaryMeta}>
                    {nearestKm != null ? `Nearest ${formatDistance(nearestKm)}  ›` : "View map  ›"}
                  </Text>
                </View>
              </TouchableOpacity>
            )}
          </View>

          {/* Quick-access grid */}
          <View style={styles.quickGrid}>
            {QUICK_ITEMS.map((item) => (
              <TouchableOpacity
                key={item.key}
                style={styles.quickCard}
                onPress={() => {
                  if (item.key === "medid") router.push("/medical-id");
                  else if (item.key === "contacts")
                    router.push("/(tabs)/contacts");
                  else if (item.key === "firstaid")
                    router.push("/(tabs)/first-aid");
                  else if (item.key === "history")
                    router.push("/emergency-history");
                  else if (item.key === "facility")
                    router.push("/health-facilities")
                  else if (item.key === "faq")
                    router.push("/faq");
                }}
              >
                <View
                  style={[styles.quickIconBg, { backgroundColor: item.iconBg }]}
                >
                  <Image
                    source={item.icon}
                    style={styles.quickIcon}
                    resizeMode="contain"
                  />
                </View>
                <Text style={styles.quickLabel}>{item.label}</Text>
                <Text style={styles.quickSub}>{item.subtitle}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* ── Health Bulletins ── */}
          <Text style={styles.sectionTitle}>Health Bulletins</Text>
          {bulletinNewsList.length > 0 ? (
            bulletinNewsList.map((item, index) => (
              <View
                key={item._id}
                style={[
                  styles.bulletinsCard,
                  index < bulletinNewsList.length - 1 && { marginBottom: 12 },
                ]}
              >
                <View
                  style={[
                    styles.bulletinsPlaceholder,
                    {
                      backgroundColor:
                        CARD_COLORS[(index + 1) % CARD_COLORS.length],
                    },
                  ]}
                >
                  {item.imageUrl ? (
                    <Image
                      source={{ uri: item.imageUrl }}
                      style={StyleSheet.absoluteFill}
                      resizeMode="cover"
                    />
                  ) : null}
                  <View
                    style={[
                      styles.bulletinsHeaderContent,
                      item.imageUrl ? styles.bulletinsHeaderOverlay : null,
                    ]}
                  >
                    <Text style={styles.bulletinsHeaderLabel}>
                      MOH Malaysia
                    </Text>
                    <Text style={styles.bulletinsHeaderDate}>
                      {formatNewsDate(item.pubDateMs)}
                    </Text>
                  </View>
                </View>
                <View style={{ padding: 12 }}>
                  <Text style={styles.bulletinTitle} numberOfLines={2}>
                    {item.title}
                  </Text>
                  {item.description ? (
                    <Text style={styles.bulletinDesc} numberOfLines={3}>
                      {item.description}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.readMoreRow}>
                  <TouchableOpacity
                    onPress={() => Linking.openURL(item.link).catch(() => {})}
                  >
                    <Text style={styles.readMoreText}>Read More</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          ) : (
            <View style={styles.bulletinsCard}>
              <View style={styles.bulletinsPlaceholder} />
            </View>
          )}

          {allBulletins.length > 4 ? (
            <TouchableOpacity
              style={styles.seeMoreBtn}
              onPress={() => setShowAllBulletins((v) => !v)}
            >
              <Text style={styles.seeMoreText}>
                {showAllBulletins ? "See less" : "See more"}
              </Text>
              <Ionicons
                name={showAllBulletins ? "chevron-up" : "chevron-down"}
                size={16}
                color={RED}
              />
            </TouchableOpacity>
          ) : null}

          <View style={{ height: 16 }} />
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeAreaTop: {
    flex: 1,
    backgroundColor: RED,
  },
  container: {
    flex: 1,
    backgroundColor: CREAM,
  },

  // Header
  header: {
    backgroundColor: RED,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 16,
  },
  headerRole: { color: "#FFFFFF", fontSize: 10 },
  headerName: { color: "#FFFFFF", fontSize: 13, fontWeight: "bold" },
  headerSub: { color: "#FFFFFF", fontSize: 10 },
  headerRight: { flexDirection: "row", alignItems: "center", gap: 10 },
  helpText: { color: "#FFFFFF", fontSize: 16, fontWeight: "bold" },
  bellIcon: { width: 34, height: 34 },

  // Scroll
  scroll: { flex: 1 },
  scrollContent: { padding: 14, paddingBottom: 100 },

  // Active Alerts Banner
  alertsBannerCard: {
    minHeight: 160,
    marginBottom: 26,
    borderRadius: 11,
    overflow: "hidden",
    backgroundColor: "#1E1E1E",
  },
  alertsClear: {
    flex: 1,
    minHeight: 160,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#F0FAF5",
  },
  alertsClearTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#2E9E6B",
  },
  calmCard: {
    backgroundColor: "#F0FAF5",
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  calmRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  calmGrow: { flex: 1 },
  calmTitle: { fontSize: 15, fontWeight: "bold", color: GREEN },
  calmText: { fontSize: 13, fontWeight: "600", color: DARK },
  calmSub: { fontSize: 12, color: "#666" },
  calmDivider: { height: 1, backgroundColor: "rgba(0,0,0,0.06)" },
  readinessHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: "#DCEBE3",
    marginVertical: 5,
    overflow: "hidden",
  },
  progressFill: { height: 6, borderRadius: 3, backgroundColor: GREEN },
  nextStep: { color: AMBER, fontWeight: "600" },
  summaryCard: {
    flex: 1,
    minHeight: 160,
    paddingHorizontal: 14,
    paddingVertical: 12,
    justifyContent: "space-between",
  },
  summaryCountRow: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  summaryCount: { color: "#FFFFFF", fontSize: 40, fontWeight: "bold", lineHeight: 44 },
  summaryCountLabel: { color: "#FFFFFF", fontSize: 16, fontWeight: "600" },
  summaryCategories: { color: "rgba(255,255,255,0.9)", fontSize: 12, fontWeight: "600" },
  summaryStatus: { flex: 1, color: "#FFFFFF", fontSize: 12, marginRight: 8 },
  summaryMeta: { color: "rgba(255,255,255,0.85)", fontSize: 11, fontWeight: "600" },
  alertTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 2,
  },
  alertBadge: {
    backgroundColor: "rgba(255,255,255,0.25)",
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  alertBadgeText: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 0.8,
  },
  alertBottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },


  // Quick-access grid
  quickGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 20,
  },
  quickCard: {
    width: "47.5%",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
  },
  quickIconBg: {
    width: 50,
    height: 50,
    borderRadius: 13,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 10,
  },
  quickIcon: { width: 28, height: 28 },
  quickLabel: {
    color: DARK,
    fontSize: 13,
    fontWeight: "bold",
    marginBottom: 2,
  },
  quickSub: { color: "#888", fontSize: 11 },

  // Health Bulletins
  sectionTitle: {
    color: DARK,
    fontSize: 15,
    fontWeight: "bold",
    marginBottom: 10,
  },
  bulletinsCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 11,
    overflow: "hidden",
  },
  bulletinsPlaceholder: {
    height: 90,
    backgroundColor: "#BBB8B8",
    justifyContent: "flex-end",
  },
  bulletinsHeaderContent: {
    paddingHorizontal: 12,
    paddingBottom: 10,
  },
  bulletinsHeaderLabel: {
    color: "rgba(255,255,255,0.8)",
    fontSize: 10,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  bulletinsHeaderDate: {
    color: "#FFFFFF",
    fontSize: 11,
    marginTop: 2,
  },
  bulletinsHeaderOverlay: {
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  bulletinTitle: {
    color: DARK,
    fontSize: 13,
    fontWeight: "bold",
    lineHeight: 18,
    marginBottom: 4,
  },
  bulletinDesc: {
    color: "#666",
    fontSize: 12,
    lineHeight: 17,
  },
  readMoreRow: {
    alignItems: "flex-end",
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  readMoreText: { color: "#0077FF", fontSize: 15, fontWeight: "bold" },
  seeMoreBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 12,
  },
  seeMoreText: { color: RED, fontSize: 14, fontWeight: "bold" },
});
