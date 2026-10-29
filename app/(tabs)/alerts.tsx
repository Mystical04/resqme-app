import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Dimensions,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import MapView, { type Region } from "react-native-maps";
import { PingMarker } from "@/components/ping-marker";
import { ScreenHeader } from "@/components/screen-header";
import { TourButton, useTour } from "@/components/tour";
import { Palette as P } from "@/constants/theme";
import { approxAddress } from "@/utils/sos";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { userMessage } from "@/utils/errors";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useRouter } from "expo-router";

const SCREEN_HEIGHT = Dimensions.get("window").height;
const DRAWER_HEIGHT = SCREEN_HEIGHT * 0.6;

type AlertCategory = "medical" | "physical" | "security" | "fire_hazard" | "unsure";

const FILTERS: { key: AlertCategory | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "medical", label: "Medical" },
  { key: "physical", label: "Physical" },
  { key: "security", label: "Security" },
  { key: "fire_hazard", label: "Fire Hazard" },
  { key: "unsure", label: "Unsure" },
];

function relativeTime(ts: number): string {
  const diff = Math.floor((Date.now() - ts) / 1000);
  if (diff < 60) return "Just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

type ActiveAlert = {
  _id: string;
  victimName: string;
  type: "manual" | "fall_detected";
  category?: AlertCategory;
  latitude: number;
  longitude: number;
  triggeredAt: number;
  hasAcceptedResponder: boolean;
};

function AlertCard({ item }: { item: ActiveAlert }) {
  const isfall = item.type === "fall_detected";
  const respond = useMutation(api.alerts.respond);
  const router = useRouter();
  const [responding, setResponding] = useState(false);

  async function handleRespond() {
    if (responding) return;
    setResponding(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Permission Required", "Location access is needed to respond.");
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      await respond({
        alertId:   item._id as Id<"alerts">,
        latitude:  pos.coords.latitude,
        longitude: pos.coords.longitude,
      });
      router.push({
        pathname: "/responder-accepted" as any,
        params: {
          alertId:    item._id,
          victimName: item.victimName,
          category:   item.category ?? "",
          type:       item.type,
          victimLat:  item.latitude.toString(),
          victimLng:  item.longitude.toString(),
        },
      });
    } catch (err) {
      Alert.alert("Could not respond", userMessage(err, "Please check your connection and try again."));
    } finally {
      setResponding(false);
    }
  }

  const categoryLabel = item.category
    ? (FILTERS.find((f) => f.key === item.category)?.label ?? item.category)
    : null;

  return (
    <View style={cardStyles.card}>
      <View style={cardStyles.tagRow}>
        <View style={[cardStyles.tag, isfall ? cardStyles.tagFall : cardStyles.tagSos]}>
          <Ionicons name={isfall ? "alert-circle" : "warning"} size={12} color={isfall ? P.amber : P.red} />
          <Text style={[cardStyles.tagText, { color: isfall ? P.amber : P.red }]}>
            {isfall ? "Fall detected" : "Manual SOS"}
          </Text>
        </View>
        {categoryLabel && (
          <View style={cardStyles.tag}>
            <Text style={cardStyles.tagText}>{categoryLabel}</Text>
          </View>
        )}
        <Text style={cardStyles.time}>{relativeTime(item.triggeredAt)}</Text>
      </View>
      <Text style={cardStyles.victimName}>{item.victimName}</Text>
      <View style={cardStyles.meta}>
        <Ionicons name="location-outline" size={13} color={P.textTertiary} />
        <Text style={cardStyles.metaText}>
          {item.latitude.toFixed(5)}, {item.longitude.toFixed(5)}
        </Text>
      </View>
      {item.hasAcceptedResponder ? (
        <View style={cardStyles.dispatched}>
          <Ionicons name="medkit-outline" size={15} color={P.textSecondary} />
          <Text style={cardStyles.dispatchedText}>Another responder is on the way</Text>
        </View>
      ) : (
        <TouchableOpacity
          style={cardStyles.respondBtn}
          activeOpacity={0.85}
          onPress={handleRespond}
          disabled={responding}
        >
          <Text style={cardStyles.respondBtnText}>{responding ? "Responding…" : "Respond"}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

export default function AlertsScreen() {
  const router = useRouter();
  const mapRef = useRef<MapView>(null);
  const currentRegion = useRef<Region>({
    latitude: 1.8584,
    longitude: 103.0806,
    latitudeDelta: 0.005,
    longitudeDelta: 0.005,
  });
  const [locating, setLocating] = useState(false);
  const [locationName, setLocationName] = useState("Locating...");
  const [userCoords, setUserCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState<AlertCategory | "all">("all");

  const { isAuthenticated: isConvexAuthenticated } = useConvexAuth();
  const activeAlerts = useQuery(api.alerts.listActive) ?? [];
  const convexUser = useQuery(api.users.getCurrentUser);
  const isOnDuty = convexUser?.isAvailable ?? false;
  const upsertLocation = useMutation(api.locations.upsert);

  const filteredAlerts =
    selectedFilter === "all"
      ? (activeAlerts as ActiveAlert[])
      : (activeAlerts as ActiveAlert[]).filter((a) => a.category === selectedFilter);

  const alertCount = activeAlerts.length;

  const translateY = useRef(new Animated.Value(DRAWER_HEIGHT)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  function openDrawer() {
    setDrawerOpen(true);
    Animated.parallel([
      Animated.spring(translateY, {
        toValue: 0,
        useNativeDriver: true,
        bounciness: 4,
      }),
      Animated.timing(backdropOpacity, {
        toValue: 1,
        duration: 250,
        useNativeDriver: true,
      }),
    ]).start();
  }

  function closeDrawer() {
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: DRAWER_HEIGHT,
        duration: 280,
        useNativeDriver: true,
      }),
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }),
    ]).start(() => setDrawerOpen(false));
  }

  useEffect(() => {
    if (!isConvexAuthenticated) return;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setLocationName("Location unavailable");
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      upsertLocation({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }).catch(() => {});
      setUserCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
      await updateLocationName(pos.coords.latitude, pos.coords.longitude);
      mapRef.current?.animateToRegion(
        {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          latitudeDelta: 0.005,
          longitudeDelta: 0.005,
        },
        800,
      );
    })();
  }, [isConvexAuthenticated]);

  async function updateLocationName(lat: number, lon: number) {
    const results = await Location.reverseGeocodeAsync({
      latitude: lat,
      longitude: lon,
    });
    if (results.length > 0) {
      const r = results[0];
      setLocationName(
        approxAddress(r),
      );
    }
  }

  function zoomIn() {
    const r = currentRegion.current;
    const next = { ...r, latitudeDelta: r.latitudeDelta / 2, longitudeDelta: r.longitudeDelta / 2 };
    mapRef.current?.animateToRegion(next, 300);
  }

  function zoomOut() {
    const r = currentRegion.current;
    const next = { ...r, latitudeDelta: r.latitudeDelta * 2, longitudeDelta: r.longitudeDelta * 2 };
    mapRef.current?.animateToRegion(next, 300);
  }

  async function goToMyLocation() {
    if (locating) return;
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(
          "Permission denied",
          "Enable location access to use this feature.",
        );
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      await updateLocationName(pos.coords.latitude, pos.coords.longitude);
      mapRef.current?.animateToRegion(
        {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          latitudeDelta: 0.005,
          longitudeDelta: 0.005,
        },
        800,
      );
    } finally {
      setLocating(false);
    }
  }

  const tour = useTour([
    { key: "status", title: "Alert status", text: "Shows if anyone near you needs help. Red means there are emergencies. Tap it to see the list and respond." },
    { key: "location", title: "Your location", text: "Where you are now. Tap it to centre the map on you." },
    { key: "notice", title: "Call 999 first", text: "ResQMe helps nearby people reach you faster, but it doesn't replace emergency services." },
    { key: "zoom", title: "Zoom", text: "Zoom the map in or out. You can also pinch the map." },
    { title: "Responding", text: "When you're on duty, open an alert and tap Respond. You'll get directions to the person and their Medical ID." },
  ]);

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />

      <MapView
        ref={mapRef}
        style={styles.mapBg}
        onRegionChangeComplete={(r) => { currentRegion.current = r; }}
      >
        {userCoords && <PingMarker coordinate={userCoords} />}
      </MapView>

      <View style={styles.overlay} pointerEvents="box-none">
        <ScreenHeader
          title="Active alerts"
          subtitle={isOnDuty ? "Emergencies you can respond to" : "Responder duty is off"}
          right={<TourButton onPress={tour.start} />}
        />

        <View style={styles.content} pointerEvents="box-none">
          {/* Status: red only when there are emergencies to respond to */}
          <View ref={tour.target("status")} collapsable={false}>
          {!isOnDuty ? (
            <TouchableOpacity
              style={styles.statusCard}
              activeOpacity={0.8}
              onPress={() => router.push("/(tabs)/account")}
            >
              <View style={[styles.statusIcon, { backgroundColor: P.background }]}>
                <Ionicons name="shield-outline" size={20} color={P.textSecondary} />
              </View>
              <View style={styles.grow}>
                <Text style={styles.statusTitle}>{"You're off duty"}</Text>
                <Text style={styles.statusSub}>Turn on Responder Duty in Account to see and respond to SOS alerts.</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={P.textTertiary} />
            </TouchableOpacity>
          ) : alertCount > 0 ? (
            <TouchableOpacity style={[styles.statusCard, styles.statusCardAlert]} activeOpacity={0.85} onPress={openDrawer}>
              <View style={[styles.statusIcon, styles.statusIconAlert]}>
                <Ionicons name="warning" size={20} color={P.surface} />
              </View>
              <View style={styles.grow}>
                <Text style={[styles.statusTitle, styles.onRed]}>
                  {alertCount} active {alertCount === 1 ? "emergency" : "emergencies"}
                </Text>
                <Text style={[styles.statusSub, styles.onRedSub]}>Tap to view and respond</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={P.surface} />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.statusCard} activeOpacity={0.8} onPress={openDrawer}>
              <View style={[styles.statusIcon, { backgroundColor: P.greenTint }]}>
                <Ionicons name="shield-checkmark" size={20} color={P.green} />
              </View>
              <View style={styles.grow}>
                <Text style={styles.statusTitle}>No active emergencies</Text>
                <Text style={styles.statusSub}>New SOS alerts will appear here</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={P.textTertiary} />
            </TouchableOpacity>
          )}
          </View>

          <TouchableOpacity
            ref={tour.target("location")}
            style={styles.locationCard}
            onPress={goToMyLocation}
            activeOpacity={0.7}
          >
            <View style={styles.grow}>
              <Text style={styles.locationLabel}>Your broadcast location</Text>
              <Text style={styles.locationValue} numberOfLines={1}>{locationName}</Text>
            </View>
            <View style={styles.locateBtn}>
              <Ionicons name="locate" size={18} color={locating ? P.textTertiary : P.ink} />
            </View>
          </TouchableOpacity>

          <View ref={tour.target("notice")} collapsable={false} style={styles.noticeBanner}>
            <Ionicons name="information-circle-outline" size={16} color={P.textSecondary} />
            <Text style={styles.noticeText}>
              {"ResQMe doesn't replace emergency services. Call "}
              <Text style={styles.noticeBold}>999</Text> for life-threatening situations.{" "}
              <Text style={styles.noticeLink} onPress={() => router.push("/terms")}>Read more</Text>
            </Text>
          </View>

          <View ref={tour.target("zoom")} collapsable={false} style={styles.zoomCard} pointerEvents="box-none">
            <TouchableOpacity
              style={styles.zoomBtn}
              activeOpacity={0.7}
              onPress={zoomIn}
            >
              <Ionicons name="add" size={22} color={P.ink} />
            </TouchableOpacity>
            <View style={styles.zoomSeparator} />
            <TouchableOpacity
              style={styles.zoomBtn}
              activeOpacity={0.7}
              onPress={zoomOut}
            >
              <Ionicons name="remove" size={22} color={P.ink} />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Bottom drawer */}
      {drawerOpen && (
        <>
          <Animated.View
            style={[styles.backdrop, { opacity: backdropOpacity }]}
            pointerEvents="auto"
          >
            <Pressable style={StyleSheet.absoluteFill} onPress={closeDrawer} />
          </Animated.View>

          <Animated.View
            style={[styles.drawer, { transform: [{ translateY }] }]}
          >
            <View style={styles.drawerHandle} />
            <View style={styles.drawerHeader}>
              <Text style={styles.drawerTitle}>Active alerts</Text>
              <View style={[styles.drawerBadge, alertCount === 0 && styles.drawerBadgeEmpty]}>
                <Text style={[styles.drawerBadgeText, alertCount === 0 && styles.drawerBadgeTextEmpty]}>{alertCount}</Text>
              </View>
            </View>

            {/* Filter chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.filterScroll}
              contentContainerStyle={styles.filterRow}
            >
              {FILTERS.map((f) => {
                const active = selectedFilter === f.key;
                return (
                  <TouchableOpacity
                    key={f.key}
                    style={[styles.filterChip, active && styles.filterChipActive]}
                    activeOpacity={0.7}
                    onPress={() => setSelectedFilter(f.key)}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        active && styles.filterChipTextActive,
                      ]}
                    >
                      {f.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <View style={styles.filterDivider} />

            {filteredAlerts.length === 0 ? (
              <View style={styles.emptyState}>
                <View style={[styles.statusIcon, { backgroundColor: P.greenTint }]}>
                  <Ionicons name="shield-checkmark" size={20} color={P.green} />
                </View>
                <Text style={styles.emptyTitle}>No active emergencies</Text>
                <Text style={styles.emptyText}>New SOS alerts will appear here</Text>
              </View>
            ) : (
              <FlatList
                data={filteredAlerts}
                keyExtractor={(item) => item._id}
                renderItem={({ item }) => <AlertCard item={item} />}
                contentContainerStyle={styles.drawerList}
                showsVerticalScrollIndicator={false}
              />
            )}
          </Animated.View>
        </>
      )}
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
  tagRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 10 },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: P.background,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  tagSos: { backgroundColor: P.redTint },
  tagFall: { backgroundColor: P.amberTint },
  tagText: { fontSize: 11, fontWeight: "700", color: P.textSecondary },
  time: { marginLeft: "auto", fontSize: 12, color: P.textTertiary },
  victimName: { fontSize: 16, fontWeight: "700", color: P.ink, marginBottom: 4 },
  meta: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 14 },
  metaText: { fontSize: 12, color: P.textTertiary },
  respondBtn: {
    backgroundColor: P.red,
    borderRadius: 12,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  respondBtnText: { color: P.surface, fontSize: 15, fontWeight: "700" },
  dispatched: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: P.background,
    borderRadius: 12,
    height: 44,
  },
  dispatchedText: { color: P.textSecondary, fontSize: 14, fontWeight: "600" },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: P.background },
  grow: { flex: 1 },

  mapBg: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },

  overlay: { flex: 1 },
  iconBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },

  content: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 8,
  },

  // Status card
  statusCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: P.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: P.border,
    padding: 14,
  },
  statusCardAlert: { backgroundColor: P.red, borderColor: P.red },
  statusIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  statusIconAlert: { backgroundColor: "rgba(255,255,255,0.18)" },
  statusTitle: { fontSize: 16, fontWeight: "700", color: P.ink },
  statusSub: { fontSize: 13, color: P.textSecondary, marginTop: 2, lineHeight: 18 },
  onRed: { color: P.surface },
  onRedSub: { color: "rgba(255,255,255,0.9)" },

  // Location
  locationCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: P.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: P.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  locationLabel: { fontSize: 12, color: P.textTertiary, marginBottom: 2 },
  locationValue: { fontSize: 15, fontWeight: "600", color: P.ink },
  locateBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: P.background,
    alignItems: "center",
    justifyContent: "center",
  },

  // Notice
  noticeBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: "rgba(255,255,255,0.94)",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: P.border,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  noticeText: { flex: 1, fontSize: 12, color: P.textSecondary, lineHeight: 17 },
  noticeBold: { fontWeight: "700", color: P.red },
  noticeLink: { fontWeight: "600", color: P.ink, textDecorationLine: "underline" },

  // Zoom
  zoomCard: {
    position: "absolute",
    right: 16,
    bottom: 120,
    backgroundColor: P.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: P.border,
    overflow: "hidden",
  },
  zoomBtn: {
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  zoomSeparator: { height: 1, backgroundColor: P.border },

  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(27,31,36,0.4)",
  },

  // Drawer
  drawer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: DRAWER_HEIGHT,
    backgroundColor: P.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: 24,
  },
  drawerHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: P.border,
    alignSelf: "center",
    marginTop: 10,
    marginBottom: 4,
  },
  drawerHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    gap: 8,
  },
  drawerTitle: { fontSize: 18, fontWeight: "700", color: P.ink },
  drawerBadge: {
    backgroundColor: P.red,
    borderRadius: 999,
    minWidth: 24,
    paddingHorizontal: 8,
    paddingVertical: 2,
    alignItems: "center",
  },
  drawerBadgeEmpty: { backgroundColor: P.border },
  drawerBadgeText: { color: P.surface, fontSize: 12, fontWeight: "700" },
  drawerBadgeTextEmpty: { color: P.textSecondary },

  filterScroll: { flexGrow: 0 },
  filterRow: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  filterChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: P.border,
    backgroundColor: P.surface,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  filterChipActive: { backgroundColor: P.ink, borderColor: P.ink },
  filterChipText: { fontSize: 13, fontWeight: "600", color: P.textSecondary },
  filterChipTextActive: { color: P.surface },
  filterDivider: {
    height: 1,
    backgroundColor: P.border,
    marginHorizontal: 16,
    marginBottom: 10,
  },

  drawerList: { paddingHorizontal: 16, paddingBottom: 16 },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: P.ink, marginTop: 6 },
  emptyText: { fontSize: 13, color: P.textSecondary },
});
