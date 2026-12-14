import { useUser } from "@clerk/clerk-expo";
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

import { Palette as P } from "@/constants/theme";
import { api } from "@/convex/_generated/api";
import { RESPONDER_TERMS_VERSION } from "@/convex/responderTerms";
import { useAction, useMutation, useQuery } from "convex/react";
import { useFallDetection } from "@/context/fall-detection-context";
import { ContactAlertCards } from "@/components/contact-alert-cards";
import { TourButton, useTour } from "@/components/tour";
import { useCachedQuery } from "@/hooks/use-cached-query";
import { useProfileCompletion } from "@/hooks/use-profile-completion";
import { userMessage } from "@/utils/errors";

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

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

// Site name for a bulletin, from its link
function newsSource(link: string): string {
  const host = link.match(/^https?:\/\/([^/]+)/)?.[1] ?? "";
  if (host.includes("freemalaysiatoday")) return "Free Malaysia Today";
  if (host.includes("galencentre") || host.includes("codeblue")) return "CodeBlue";
  if (host.includes("news.google")) return "Google News";
  return host.replace(/^www\./, "") || "Health news";
}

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
  },
  {
    key: "firstaid",
    label: "First aid guides",
    subtitle: "Step-by-step help",
    icon: firstAidIcon,
  },
  {
    key: "medid",
    label: "Medical ID",
    subtitle: "Your health profile",
    icon: medicalCardIcon,
  },
  {
    key: "facility",
    label: "Health facilities",
    subtitle: "Nearby hospitals",
    icon: socialIcon,
  },
  {
    key: "faq",
    label: "Help & Support",
    subtitle: "FAQ and contact us",
    icon: faqIcon,
  },
  {
    key: "history",
    label: "Emergency history",
    subtitle: "Past SOS cases",
    icon: emergencyIcon,
  },
];

export default function HomeScreen() {
  const { user } = useUser();
  const router = useRouter();

  const convexUser = useQuery(api.users.getCurrentUser);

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

  const tour = useTour([
    { title: "Welcome to ResQMe", text: "A quick look at the main parts of Home. Tap Next to continue." },
    { key: "status", title: "Safety status", text: "Green means no emergency near you. It turns red when someone nearby needs help. Tap it to open the map." },
    { key: "duty", title: "Responder duty", text: "Turn on to get SOS alerts from people near you so you can help. Only for users aged 18 and above." },
    { key: "readiness", title: "Safety readiness", text: "Steps that make your SOS work best. Tap to do the next one." },
    { key: "quick", title: "Quick access", text: "Shortcuts to your Medical ID, contacts, first aid, history, nearby facilities and FAQ." },
    { key: "news", title: "Health bulletins", text: "Latest Malaysian health news. Tap a story to read it." },
    { title: "SOS button", text: "The red button in the middle of the bottom bar sends an SOS to nearby responders and your contacts." },
    { key: "help", title: "Need help again?", text: "Tap ? on any page to see its tutorial." },
  ]);

  const displayName =
    !convexUser?.name || convexUser.name === "Unknown"
      ? (convexUser?.email?.split("@")[0] ?? "")
      : convexUser.name;
  const initials =
    displayName
      .split(" ")
      .filter(Boolean)
      .map((w) => w[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?";

  return (
    <SafeAreaView style={styles.safeAreaTop} edges={["top"]}>
      <StatusBar style="dark" />
      <View style={styles.container}>
        {/* ── Header ── */}
        <View style={styles.header}>
          <View style={styles.grow}>
            <Text style={styles.greeting}>{greeting()}</Text>
            <Text style={styles.headerName} numberOfLines={1}>
              {displayName || "Welcome"}
            </Text>
            <Text style={styles.headerSub}>
              Last login {relativeTime(convexUser?.lastLoginAt).toLowerCase()}
            </Text>
          </View>
          <View ref={tour.target("help")} collapsable={false} style={styles.iconBtn}>
            <TourButton onPress={tour.start} />
          </View>
          <TouchableOpacity
            style={styles.avatar}
            onPress={() => router.push("/(tabs)/account")}
            accessibilityLabel="Account"
          >
            {user?.hasImage ? (
              <Image source={{ uri: user.imageUrl }} style={styles.avatarImage} />
            ) : (
              <Text style={styles.avatarText}>{initials}</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* ── Scrollable body ── */}
        <ScrollView
          {...tour.scrollProps}
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* ── SOS from people who saved you as a contact (any distance) ── */}
          <ContactAlertCards />

          {/* ── Status: red only when someone nearby needs help ── */}
          <View ref={tour.target("status")} collapsable={false}>
          {activeAlerts === undefined ? (
            <View style={[styles.card, styles.loadingCard]}>
              <Ionicons name="shield-outline" size={20} color={P.textTertiary} />
              <Text style={styles.textSecondary}>Checking for emergencies nearby…</Text>
            </View>
          ) : nearby.length === 0 ? (
            <View style={styles.card}>
              {/* Status */}
              <View style={styles.row}>
                <View style={[styles.statusIcon, { backgroundColor: P.greenTint }]}>
                  <Ionicons name="shield-checkmark" size={20} color={P.green} />
                </View>
                <View style={styles.grow}>
                  <Text style={styles.statusTitle}>
                    {myCoords
                      ? `No emergencies within ${NEARBY_RADIUS_KM} km`
                      : "No active emergencies"}
                  </Text>
                  <Text style={styles.textSecondary}>
                    {furtherAway > 0
                      ? `${furtherAway} further away`
                      : "You'll see it here if someone nearby needs help"}
                  </Text>
                </View>
              </View>

              <View style={styles.divider} />

              {/* Responder network */}
              <View ref={tour.target("duty")} collapsable={false} style={styles.row}>
                <Ionicons name="people-outline" size={20} color={P.textSecondary} />
                <View style={styles.grow}>
                  <Text style={styles.rowTitle} numberOfLines={2}>
                    {!myCoords
                      ? "Turn on location to see responders"
                      : respondersNearby === undefined
                        ? "Checking responders nearby…"
                        : `${respondersNearby} responder${respondersNearby === 1 ? "" : "s"} on duty nearby`}
                  </Text>
                  <Text style={styles.textTertiary}>
                    {isOnDuty ? "You're on duty" : "You're off duty"}
                  </Text>
                </View>
                <Switch
                  value={isOnDuty}
                  onValueChange={(v) => {
                    // First time (or after the wording changed): accept the responder terms first
                    if (v && (convexUser?.responderAckVersion ?? 0) < RESPONDER_TERMS_VERSION) {
                      router.push("/responder-terms" as never);
                      return;
                    }
                    setAvailability({ isAvailable: v }).catch((err) =>
                      Alert.alert("Could not update duty", userMessage(err, "Please check your connection and try again.")),
                    );
                  }}
                  trackColor={{ true: P.green, false: P.border }}
                  thumbColor={P.surface}
                />
              </View>

              <View style={styles.divider} />

              {/* Safety readiness */}
              <TouchableOpacity
                ref={tour.target("readiness")}
                style={styles.row}
                disabled={!nextStep}
                onPress={nextStep?.onPress}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={nextStep ? "checkmark-circle-outline" : "checkmark-circle"}
                  size={20}
                  color={nextStep ? P.textSecondary : P.green}
                />
                <View style={styles.grow}>
                  <View style={styles.readinessHeader}>
                    <Text style={styles.rowTitle}>Safety readiness</Text>
                    <Text style={styles.textTertiary}>{readyCount} of {readiness.length}</Text>
                  </View>
                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        { width: `${(readyCount / readiness.length) * 100}%` },
                      ]}
                    />
                  </View>
                  <Text style={nextStep ? styles.nextStep : styles.textSecondary}>
                    {nextStep ? `Next: ${nextStep.label}` : "You're fully prepared"}
                  </Text>
                </View>
                {nextStep && <Ionicons name="chevron-forward" size={18} color={P.textTertiary} />}
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              style={[
                styles.emergencyCard,
                // Red while someone still needs a responder, amber once all have help coming
                { backgroundColor: awaitingCount > 0 ? P.red : P.amber },
              ]}
              onPress={() => router.push("/(tabs)/alerts")}
              activeOpacity={0.9}
            >
              <View style={styles.emergencyTop}>
                <View style={styles.emergencyBadge}>
                  <View style={styles.emergencyDot} />
                  <Text style={styles.emergencyBadgeText}>ACTIVE EMERGENCIES</Text>
                </View>
                <Text style={styles.emergencyMeta}>
                  {myCoords ? `Within ${NEARBY_RADIUS_KM} km` : "Location off"}
                </Text>
              </View>

              <View style={styles.emergencyCountRow}>
                <Text style={styles.emergencyCount}>{nearby.length}</Text>
                <Text style={styles.emergencyCountLabel}>
                  {nearby.length === 1 ? "emergency" : "emergencies"}
                  {myCoords ? " near you" : ""}
                </Text>
              </View>

              <Text style={styles.emergencyCategories} numberOfLines={1}>
                {categoryCounts.map(([label, n]) => `${label} ${n}`).join("  ·  ")}
              </Text>

              <View style={styles.emergencyFooter}>
                <Text style={styles.emergencyStatus} numberOfLines={1}>
                  {awaitingCount} awaiting · {helpingCount} help on the way
                </Text>
                <Text style={styles.emergencyMeta}>
                  {nearestKm != null ? `Nearest ${formatDistance(nearestKm)}  ›` : "View map  ›"}
                </Text>
              </View>
            </TouchableOpacity>
          )}
          </View>

          {/* ── Quick access ── */}
          <Text style={styles.sectionLabel}>Quick access</Text>
          <View ref={tour.target("quick")} collapsable={false} style={styles.quickGrid}>
            {QUICK_ITEMS.map((item) => (
              <TouchableOpacity
                key={item.key}
                style={styles.quickCard}
                activeOpacity={0.7}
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
                <View style={styles.quickIconBg}>
                  <Image
                    source={item.icon}
                    style={styles.quickIcon}
                    resizeMode="contain"
                  />
                </View>
                <Text style={styles.quickLabel}>{item.label}</Text>
                <Text style={styles.textTertiary}>{item.subtitle}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* ── Health bulletins ── */}
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionLabel, styles.sectionLabelInline]}>Health bulletins</Text>
            {allBulletins.length > 4 && (
              <TouchableOpacity onPress={() => setShowAllBulletins((v) => !v)} hitSlop={8}>
                <Text style={styles.sectionAction}>{showAllBulletins ? "Show less" : "See all"}</Text>
              </TouchableOpacity>
            )}
          </View>
          <View ref={tour.target("news")} collapsable={false} style={styles.listCard}>
            {bulletinNewsList.length > 0 ? (
              bulletinNewsList.map((item, index) => (
                <TouchableOpacity
                  key={item._id}
                  style={[styles.newsRow, index > 0 && styles.newsRowBorder]}
                  onPress={() => Linking.openURL(item.link).catch(() => {})}
                  activeOpacity={0.7}
                >
                  <View style={styles.newsThumb}>
                    {item.imageUrl ? (
                      <Image source={{ uri: item.imageUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                    ) : (
                      <Ionicons name="newspaper-outline" size={22} color={P.textTertiary} />
                    )}
                  </View>
                  <View style={styles.grow}>
                    <Text style={styles.newsTitle} numberOfLines={2}>
                      {item.title}
                    </Text>
                    <Text style={styles.textTertiary} numberOfLines={1}>
                      {newsSource(item.link)} · {formatNewsDate(item.pubDateMs)}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))
            ) : (
              <View style={styles.newsRow}>
                <Text style={styles.textSecondary}>
                  {news === undefined ? "Loading bulletins…" : "No bulletins yet. Check back later."}
                </Text>
              </View>
            )}
          </View>
        </ScrollView>
      </View>
      {tour.overlay}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeAreaTop: { flex: 1, backgroundColor: P.surface },
  container: { flex: 1, backgroundColor: P.background },
  grow: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  divider: { height: 1, backgroundColor: P.border },
  textSecondary: { fontSize: 13, color: P.textSecondary, lineHeight: 18 },
  textTertiary: { fontSize: 12, color: P.textTertiary },

  // Header
  header: {
    backgroundColor: P.surface,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: P.border,
  },
  greeting: { fontSize: 13, color: P.textSecondary },
  headerName: { fontSize: 22, fontWeight: "700", color: P.ink, marginTop: 1 },
  headerSub: { fontSize: 12, color: P.textTertiary, marginTop: 2 },
  iconBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: P.ink,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  avatarImage: { width: 40, height: 40 },
  avatarText: { color: P.surface, fontSize: 14, fontWeight: "700" },

  // Scroll
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 110 },

  // Status card (calm)
  card: {
    backgroundColor: P.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: P.border,
    padding: 16,
    gap: 14,
  },
  loadingCard: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 72 },
  statusIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  statusTitle: { fontSize: 17, fontWeight: "700", color: P.ink, marginBottom: 2 },
  rowTitle: { fontSize: 14, fontWeight: "600", color: P.ink },
  readinessHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: P.border,
    marginVertical: 7,
    overflow: "hidden",
  },
  progressFill: { height: 6, borderRadius: 3, backgroundColor: P.green },
  nextStep: { fontSize: 13, color: P.amber, fontWeight: "600" },

  // Status card (emergencies nearby)
  emergencyCard: { borderRadius: 16, padding: 18, gap: 8 },
  emergencyTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  emergencyBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255,255,255,0.18)",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  emergencyDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: P.surface },
  emergencyBadgeText: { color: P.surface, fontSize: 10, fontWeight: "700", letterSpacing: 0.8 },
  emergencyCountRow: { flexDirection: "row", alignItems: "baseline", gap: 8, marginTop: 4 },
  emergencyCount: { color: P.surface, fontSize: 44, fontWeight: "800", lineHeight: 48 },
  emergencyCountLabel: { color: P.surface, fontSize: 17, fontWeight: "600" },
  emergencyCategories: { color: "rgba(255,255,255,0.9)", fontSize: 13, fontWeight: "500" },
  emergencyFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.2)",
    paddingTop: 10,
    marginTop: 4,
  },
  emergencyStatus: { flex: 1, color: P.surface, fontSize: 13, marginRight: 8 },
  emergencyMeta: { color: "rgba(255,255,255,0.9)", fontSize: 12, fontWeight: "600" },

  // Sections
  sectionLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: P.textTertiary,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    marginTop: 28,
    marginBottom: 10,
  },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sectionLabelInline: { flex: 1 },
  sectionAction: { fontSize: 13, fontWeight: "600", color: P.ink, marginTop: 18 },

  // Quick access
  quickGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  quickCard: {
    width: "48.5%",
    flexGrow: 1,
    backgroundColor: P.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: P.border,
    padding: 14,
    gap: 2,
  },
  quickIconBg: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: P.background,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 10,
  },
  quickIcon: { width: 24, height: 24 },
  quickLabel: { color: P.ink, fontSize: 14, fontWeight: "600" },

  // Health bulletins
  listCard: {
    backgroundColor: P.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: P.border,
    overflow: "hidden",
  },
  newsRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  newsRowBorder: { borderTopWidth: 1, borderTopColor: P.border },
  newsThumb: {
    width: 64,
    height: 64,
    borderRadius: 10,
    backgroundColor: P.background,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  newsTitle: { fontSize: 14, fontWeight: "600", color: P.ink, lineHeight: 19, marginBottom: 4 },
});
