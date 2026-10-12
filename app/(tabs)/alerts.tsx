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
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { userMessage } from "@/utils/errors";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useRouter } from "expo-router";

const RED = "#DE2B2B";
const DARK = "#070707";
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

  return (
    <View style={cardStyles.card}>
      <View style={cardStyles.badgeRow}>
        <View style={[cardStyles.typeBadge, isfall && cardStyles.typeBadgeFall]}>
          <Ionicons name={isfall ? "alert-circle" : "warning"} size={14} color="#fff" />
          <Text style={cardStyles.typeBadgeText}>
            {isfall ? "Fall Detected SOS" : "Manual SOS"}
          </Text>
        </View>
        {item.category && (
          <View style={cardStyles.categoryBadge}>
            <Text style={cardStyles.categoryBadgeText}>
              {FILTERS.find((f) => f.key === item.category)?.label ?? item.category}
            </Text>
          </View>
        )}
      </View>
      <Text style={cardStyles.victimName}>{item.victimName}</Text>
      <View style={cardStyles.meta}>
        <Ionicons name="location-outline" size={13} color="#888" />
        <Text style={cardStyles.metaText}>
          {item.latitude.toFixed(5)}, {item.longitude.toFixed(5)}
        </Text>
        <Ionicons name="time-outline" size={13} color="#888" style={{ marginLeft: 8 }} />
        <Text style={cardStyles.metaText}>{relativeTime(item.triggeredAt)}</Text>
      </View>
      <TouchableOpacity
        style={[cardStyles.respondBtn, item.hasAcceptedResponder && cardStyles.respondBtnDispatched]}
        activeOpacity={item.hasAcceptedResponder ? 1 : 0.8}
        onPress={item.hasAcceptedResponder ? undefined : handleRespond}
        disabled={item.hasAcceptedResponder || responding}
      >
        <Text style={cardStyles.respondBtnText}>
          {item.hasAcceptedResponder
            ? "Another responder dispatched"
            : responding
            ? "Responding…"
            : "Respond"}
        </Text>
      </TouchableOpacity>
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
  const insets = useSafeAreaInsets();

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
        r.name ?? r.street ?? r.district ?? r.city ?? "Unknown location",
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

  return (
    <View style={styles.root}>
      <StatusBar style="light" />

      <MapView
        ref={mapRef}
        style={styles.mapBg}
        onRegionChangeComplete={(r) => { currentRegion.current = r; }}
      >
        {userCoords && <PingMarker coordinate={userCoords} />}
      </MapView>

      <View style={styles.overlay} pointerEvents="box-none">
        <View style={[styles.header, { paddingTop: 12 + insets.top }]}>
          <View style={styles.headerBtn} />
          <Text style={styles.headerTitle}>Active Alerts</Text>
          <View style={styles.headerRight}>
            <TouchableOpacity style={styles.headerBtn}>
              <View>
                <Ionicons name="notifications" size={24} color="#fff" />
              </View>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.content} pointerEvents="box-none">
          <TouchableOpacity
            style={[styles.alertBanner, !isOnDuty && styles.alertBannerDisabled]}
            activeOpacity={isOnDuty ? 0.85 : 1}
            onPress={isOnDuty ? openDrawer : undefined}
            disabled={!isOnDuty}
          >
            {isOnDuty ? (
              <Text style={styles.alertBannerText}>
                <Text style={styles.alertBannerBold}>{alertCount} </Text>
                {alertCount === 1 ? "Emergency Case" : "Emergency Cases"} found.
                Click to show.
              </Text>
            ) : (
              <Text style={styles.alertBannerText}>
                To Enable → Account → Responder Duty
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.locationCard}
            onPress={goToMyLocation}
            activeOpacity={0.7}
          >
            <View style={styles.locationTextGroup}>
              <Text style={styles.locationLabel}>
                Current Broadcast Location
              </Text>
              <Text style={styles.locationValue}>{locationName}</Text>
            </View>
            <Ionicons
              name="location"
              size={22}
              color={locating ? "#aaa" : RED}
            />
          </TouchableOpacity>

          <View style={styles.noticeBanner}>
            <Ionicons name="alert-circle" size={14} color={RED} style={{ marginRight: 6, marginTop: 1 }} />
            <Text style={styles.noticeText}>
              ResQMe does <Text style={styles.noticeBold}>not</Text> replace emergency services.
              Call <Text style={styles.noticeBold}>999</Text> for life-threatening situations.{" "}
              <Text style={styles.noticeLink} onPress={() => router.push("/terms")}>Read more</Text>
            </Text>
          </View>

          <View style={styles.zoomCard} pointerEvents="box-none">
            <TouchableOpacity
              style={styles.zoomBtn}
              activeOpacity={0.7}
              onPress={zoomIn}
            >
              <Ionicons name="add" size={22} color={DARK} />
            </TouchableOpacity>
            <View style={styles.zoomSeparator} />
            <TouchableOpacity
              style={styles.zoomBtn}
              activeOpacity={0.7}
              onPress={zoomOut}
            >
              <Ionicons name="remove" size={22} color={DARK} />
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
              <Text style={styles.drawerTitle}>Active Alerts</Text>
              <View style={styles.drawerBadge}>
                <Text style={styles.drawerBadgeText}>{alertCount}</Text>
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
                <Ionicons
                  name="checkmark-circle-outline"
                  size={48}
                  color="#ccc"
                />
                <Text style={styles.emptyText}>No active alerts nearby</Text>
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
    </View>
  );
}

const cardStyles = StyleSheet.create({
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 8,
  },
  typeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: RED,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  typeBadgeFall: {
    backgroundColor: "#FF6B00",
  },
  typeBadgeText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "700",
  },
  categoryBadge: {
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#D0D0D0",
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  categoryBadgeText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#555",
  },
  victimName: {
    fontSize: 15,
    fontWeight: "700",
    color: DARK,
    marginBottom: 6,
  },
  meta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    marginBottom: 12,
  },
  metaText: {
    fontSize: 12,
    color: "#888",
  },
  respondBtn: {
    backgroundColor: RED,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: "center",
  },
  respondBtnDone: {
    backgroundColor: "#4CAF50",
  },
  respondBtnDispatched: {
    backgroundColor: "#9E9E9E",
  },
  respondBtnText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "700",
  },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#E8E2D9" },

  mapBg: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },

  overlay: { flex: 1 },

  header: {
    backgroundColor: RED,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerBtn: { width: 36, alignItems: "center" },
  headerTitle: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "bold",
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },

  content: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
  },

  alertBanner: {
    backgroundColor: RED,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 6,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  alertBannerText: { color: "#fff", fontSize: 14 },
  alertBannerBold: { fontWeight: "bold", fontSize: 14 },
  alertBannerDisabled: { opacity: 0.45 },

  noticeBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "rgba(255,255,255,0.88)",
    borderLeftWidth: 3,
    borderLeftColor: RED,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 6,
  },
  noticeText: {
    flex: 1,
    fontSize: 11,
    color: "#444",
    lineHeight: 16,
  },
  noticeBold: {
    fontWeight: "700",
    color: RED,
  },
  noticeLink: {
    fontWeight: "700",
    color: RED,
    textDecorationLine: "underline",
  },

  locationCard: {
    backgroundColor: "#fff",
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  locationTextGroup: { flex: 1 },
  locationLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: DARK,
    marginBottom: 2,
  },
  locationValue: { fontSize: 13, color: DARK },

  zoomCard: {
    position: "absolute",
    right: 0,
    bottom: 120,
    backgroundColor: "#fff",
    borderRadius: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
    overflow: "hidden",
  },
  zoomBtn: {
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  zoomSeparator: {
    height: 1,
    backgroundColor: "#E0E0E0",
    marginHorizontal: 6,
  },

  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.4)",
  },

  drawer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: DRAWER_HEIGHT,
    backgroundColor: "#F5F5F5",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 10,
  },
  drawerHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#D0D0D0",
    alignSelf: "center",
    marginTop: 12,
    marginBottom: 4,
  },
  drawerHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 8,
    gap: 8,
  },
  drawerTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: DARK,
  },
  drawerBadge: {
    backgroundColor: RED,
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  drawerBadgeText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "700",
  },

  filterScroll: {
    flexGrow: 0,
  },
  filterRow: {
    paddingHorizontal: 16,
    paddingBottom: 8,
    flexDirection: "row",
    alignItems: "center",
  },
  filterChip: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#D0D0D0",
    backgroundColor: "#fff",
    paddingHorizontal: 18,
    paddingVertical: 9,
    marginRight: 8,
  },
  filterChipActive: {
    backgroundColor: DARK,
    borderColor: DARK,
  },
  filterChipText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#555",
  },
  filterChipTextActive: {
    color: "#fff",
  },
  filterDivider: {
    height: 1,
    backgroundColor: "#E0E0E0",
    marginHorizontal: 16,
    marginBottom: 4,
  },

  drawerList: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  emptyText: {
    color: "#aaa",
    fontSize: 15,
  },
});
