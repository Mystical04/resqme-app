import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useMutation, useQuery, useConvexAuth } from "convex/react";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import MapView, { Circle, type Region } from "react-native-maps";
import { PingMarker } from "@/components/ping-marker";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

const RED  = "#DE2B2B";
const DARK = "#070707";

type Coords = { latitude: number; longitude: number };

function formatDistance(km: number): string {
  return km < 1 ? `~${Math.round(km * 1000)}m away` : `~${km.toFixed(1)}km away`;
}

export default function SosBroadcastScreen() {
  const insets    = useSafeAreaInsets();
  const router    = useRouter();
  const params    = useLocalSearchParams<{ alertId: string; category?: string; share?: string }>();
  const alertId   = params.alertId as Id<"alerts"> | undefined;

  const { isAuthenticated: isConvexAuthenticated } = useConvexAuth();
  const cancelAlert    = useMutation(api.alerts.cancel);
  const setAudience    = useMutation(api.alerts.setAudience);
  const upsertLocation = useMutation(api.locations.upsert);
  const communities    = useQuery(api.communities.list);

  const mapRef         = useRef<MapView>(null);
  const currentRegion  = useRef<Region>({
    latitude: 1.8584, longitude: 103.0806,
    latitudeDelta: 0.005, longitudeDelta: 0.005,
  });

  const [coords, setCoords]           = useState<Coords | null>(null);
  const [locationName, setLocationName] = useState("Locating…");
  // Starts with the audience picked on the confirm screen
  const [selectedFilters, setSelectedFilters] = useState<Set<string>>(
    () => new Set(params.share ? params.share.split(",") : []),
  );

  const hasCentredRef = useRef(false);
  const hasNavigatedRef = useRef(false);

  // Watch position in real-time for the duration of the broadcast
  useEffect(() => {
    let sub: Location.LocationSubscription | null = null;

    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setLocationName("Location unavailable");
        return;
      }

      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, timeInterval: 5000, distanceInterval: 5 },
        async (pos) => {
          const c = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
          setCoords(c);
          if (isConvexAuthenticated) upsertLocation(c).catch(() => {});

          // Centre map only on first fix
          if (!hasCentredRef.current) {
            hasCentredRef.current = true;
            mapRef.current?.animateToRegion({ ...c, latitudeDelta: 0.005, longitudeDelta: 0.005 }, 800);

            const results = await Location.reverseGeocodeAsync(c);
            if (results.length > 0) {
              const r = results[0];
              setLocationName(r.name ?? r.street ?? r.district ?? r.city ?? "Unknown location");
            }
          }
        },
      );
    })();

    return () => { sub?.remove(); };
  }, []);

  // Live nearby-responder query — skipped until we have coords
  const nearbyUsers = useQuery(
    api.locations.getNearby,
    coords
      ? { latitude: coords.latitude, longitude: coords.longitude, radiusKm: 0.5, alertId }
      : "skip",
  );

  // Who has formally responded to this specific alert (for status overlay)
  const alertResponders = useQuery(
    api.alerts.getResponders,
    alertId ? { alertId } : "skip",
  );
  const respondedIds = new Set((alertResponders ?? []).map((r) => r.responderId));

  // Navigate to sos-accepted once any responder accepts
  useEffect(() => {
    if (!alertId || hasNavigatedRef.current) return;
    const accepted = (alertResponders ?? []).find((r) => r.status === "accepted");
    if (accepted) {
      hasNavigatedRef.current = true;
      router.replace({ pathname: "/sos-accepted", params: { alertId } } as any);
    }
  }, [alertResponders]);

  const responderCount = nearbyUsers?.length ?? 0;

  // Filter chips: Public (default, no filter) + My Contacts + communities
  const shareFilters = [
    { id: "public", label: "Public" },
    { id: "my_contacts", label: "My Contacts" },
    ...(communities ?? []).map((c) => ({ id: c._id, label: c.name })),
  ];

  function toggleFilter(id: string) {
    const next = new Set(id === "public" ? [] : selectedFilters);
    if (id !== "public") {
      if (next.has(id)) next.delete(id);
      else next.add(id);
    }
    setSelectedFilters(next);

    if (!alertId) return;
    setAudience({
      id: alertId,
      shareWithContacts:     next.has("my_contacts"),
      shareWithCommunityIds: [...next].filter((f) => f !== "my_contacts") as Id<"communities">[],
    }).catch(() => Alert.alert("Error", "Could not update who can see your SOS."));
  }

  function zoomIn() {
    const r = currentRegion.current;
    mapRef.current?.animateToRegion(
      { ...r, latitudeDelta: r.latitudeDelta / 2, longitudeDelta: r.longitudeDelta / 2 },
      300,
    );
  }
  function zoomOut() {
    const r = currentRegion.current;
    mapRef.current?.animateToRegion(
      { ...r, latitudeDelta: r.latitudeDelta * 2, longitudeDelta: r.longitudeDelta * 2 },
      300,
    );
  }

  async function handleCancel() {
    Alert.alert(
      "Cancel SOS",
      "Are you sure you want to cancel your SOS broadcast?",
      [
        { text: "Keep Broadcasting", style: "cancel" },
        {
          text: "Cancel SOS",
          style: "destructive",
          onPress: async () => {
            if (alertId) {
              try { await cancelAlert({ id: alertId }); } catch { /* already cancelled */ }
            }
            router.replace("/(tabs)");
          },
        },
      ],
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar style="light" />

      {/* ── Map ─────────────────────────────────────────────────────── */}
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        showsUserLocation={false}
        onRegionChangeComplete={(r) => { currentRegion.current = r; }}
      >
        {coords && <PingMarker coordinate={coords} />}
        {coords && (
          <Circle
            center={coords}
            radius={5000}
            strokeColor="rgba(26,115,232,0.35)"
            fillColor="rgba(26,115,232,0.06)"
            strokeWidth={1.5}
          />
        )}
      </MapView>

      {/* ── Full-screen overlay ──────────────────────────────────────── */}
      <View style={styles.overlay}>

        {/* Header */}
        <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
          <Text style={styles.headerTitle}>Emergency</Text>
        </View>

        {/* Map content area */}
        <View style={styles.mapArea} pointerEvents="box-none">

          {/* Gray dim overlay — always visible to signal "broadcasting" */}
          <View style={[StyleSheet.absoluteFill, styles.mapDim]} pointerEvents="none" />

          {/* Location card — tap to re-centre map */}
          <TouchableOpacity
            style={styles.locationCard}
            activeOpacity={0.8}
            onPress={() => coords && mapRef.current?.animateToRegion(
              { ...coords, latitudeDelta: 0.005, longitudeDelta: 0.005 }, 600
            )}
          >
            <View style={styles.locationText}>
              <Text style={styles.locationLabel}>Current Broadcast Location</Text>
              <Text style={styles.locationValue} numberOfLines={1}>{locationName}</Text>
            </View>
            <Ionicons name="location" size={22} color={RED} />
          </TouchableOpacity>

          {/* Share with filter chips */}
          <View style={styles.shareRow} pointerEvents="auto">
            <Text style={styles.shareLabel}>Share with:</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsRow}
            >
              {shareFilters.map((f) => {
                // "Public" chip is active when nothing else is selected
                const active = f.id === "public"
                  ? selectedFilters.size === 0
                  : selectedFilters.has(f.id);
                return (
                  <TouchableOpacity
                    key={f.id}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => toggleFilter(f.id)}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {f.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          {/* Broadcasting indicator — centered in map area */}
          <View style={styles.broadcastCenter} pointerEvents="none">
            <ActivityIndicator color={RED} size="large" />
            <Text style={styles.broadcastText}>
              Broadcasting your SOS. Please wait...
            </Text>
          </View>

          {/* Zoom controls */}
          <View style={styles.zoomCard} pointerEvents="auto">
            <TouchableOpacity style={styles.zoomBtn} onPress={zoomIn} activeOpacity={0.7}>
              <Ionicons name="add" size={22} color={DARK} />
            </TouchableOpacity>
            <View style={styles.zoomSep} />
            <TouchableOpacity style={styles.zoomBtn} onPress={zoomOut} activeOpacity={0.7}>
              <Ionicons name="remove" size={22} color={DARK} />
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Bottom drawer ──────────────────────────────────────────── */}
        <View style={[styles.drawer, { paddingBottom: insets.bottom + 12 }]}>
          <Text style={styles.foundText}>
            Found{" "}
            <Text style={styles.foundCount}>{responderCount}</Text>
            {` ${responderCount === 1 ? "person" : "people"} near you`}
          </Text>

          <ScrollView
            style={styles.responderScroll}
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            {nearbyUsers === undefined && (
              <View style={styles.responderLoading}>
                <ActivityIndicator color={RED} size="small" />
              </View>
            )}
            {nearbyUsers?.length === 0 && (
              <View style={styles.noRespondersRow}>
                <Text style={styles.noRespondersText}>
                  No available responders nearby yet…
                </Text>
              </View>
            )}
            {(nearbyUsers ?? []).map((r) => (
              <ResponderRow
                key={r.userId}
                name={r.name}
                distanceKm={r.distanceKm}
                accepted={respondedIds.has(r.userId)}
              />
            ))}
          </ScrollView>

          <TouchableOpacity style={styles.cancelBtn} onPress={handleCancel} activeOpacity={0.85}>
            <Text style={styles.cancelText}>Cancel SOS</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

// ── Responder row ───────────────────────────────────────────────────────────────

function ResponderRow({ name, distanceKm, accepted }: { name: string; distanceKm: number; accepted: boolean }) {
  return (
    <View style={rowStyles.row}>
      <Ionicons name="person-circle-outline" size={44} color="rgba(3,2,2,0.2)" style={rowStyles.avatar} />
      <View style={rowStyles.info}>
        <Text style={rowStyles.name} numberOfLines={1}>{name}</Text>
        <Text style={[rowStyles.status, accepted && rowStyles.statusAccepted]}>
          {accepted ? "Accepted ✓" : "Pending for accept…"}
        </Text>
      </View>
      <View style={rowStyles.rightCol}>
        <Ionicons name="navigate" size={18} color={DARK} />
        <Text style={rowStyles.distance}>{formatDistance(distanceKm)}</Text>
      </View>
    </View>
  );
}

// ── Styles ──────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#E8E2D9" },

  overlay: { flex: 1 },

  header: {
    backgroundColor: RED,
    alignItems: "center",
    paddingBottom: 14,
  },
  headerTitle: { color: "#fff", fontSize: 20, fontWeight: "700" },

  mapArea: { flex: 1 },
  mapDim: { backgroundColor: "#000", opacity: 0.35 },

  locationCard: {
    position: "absolute",
    top: 12,
    left: 16,
    right: 80,
    backgroundColor: "#fff",
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
  locationText: { flex: 1 },
  locationLabel: { fontSize: 13, fontWeight: "600", color: DARK, marginBottom: 2 },
  locationValue: { fontSize: 13, color: DARK },

  shareRow: {
    position: "absolute",
    top: 80,
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  shareLabel: { fontSize: 14, color: DARK, fontWeight: "500", flexShrink: 0 },
  chipsRow: { flexDirection: "row", gap: 8 },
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
  chipActive: { backgroundColor: DARK },
  chipText: { fontSize: 14, color: DARK, fontWeight: "500" },
  chipTextActive: { color: "#fff" },

  broadcastCenter: {
    ...StyleSheet.absoluteFill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    gap: 12,
  },
  broadcastText: {
    fontSize: 16,
    color: "#fff",
    fontWeight: "400",
    flex: 1,
    flexWrap: "wrap",
  },

  zoomCard: {
    position: "absolute",
    right: 16,
    bottom: 16,
    backgroundColor: "#fff",
    borderRadius: 10,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  zoomBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  zoomSep: { height: 1, backgroundColor: "#E0E0E0", marginHorizontal: 6 },

  drawer: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingTop: 20,
    paddingHorizontal: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 10,
  },
  foundText: { fontSize: 18, color: DARK, marginBottom: 12 },
  foundCount: { fontWeight: "700" },

  responderScroll: { maxHeight: 150 },
  responderLoading: { alignItems: "center", paddingVertical: 16 },
  noRespondersRow: { paddingVertical: 16 },
  noRespondersText: { fontSize: 14, color: "rgba(3,2,2,0.4)", textAlign: "center" },

  cancelBtn: {
    backgroundColor: RED,
    borderRadius: 48,
    height: 60,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 16,
  },
  cancelText: { color: "#fff", fontSize: 18, fontWeight: "700" },
});

const rowStyles = StyleSheet.create({
  row: {
    backgroundColor: "#ECECEC",
    borderRadius: 48,
    height: 65,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    marginBottom: 8,
  },
  avatar: { marginRight: 10 },
  info: { flex: 1 },
  name: { fontSize: 16, color: DARK, fontWeight: "500" },
  status: { fontSize: 13, color: "rgba(3,2,2,0.45)", marginTop: 2 },
  statusAccepted: { color: "#4CAF50" },
  rightCol: { alignItems: "flex-end", gap: 2 },
  distance: { fontSize: 12, color: "rgba(3,2,2,0.5)" },
});
