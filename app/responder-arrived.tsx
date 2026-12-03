import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useMutation, useQuery } from "convex/react";
import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import MapView, { Marker, Polyline, type Region } from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { PingMarker } from "@/components/ping-marker";
import { AccuracyCircle, useVictimLocation, VictimLocationDetails } from "@/components/victim-location";
import { VictimDetailsRow } from "@/components/victim-details";
import { RingVictimButton } from "@/components/ring-victim-button";
import { Palette as P } from "@/constants/theme";

const RED   = P.red;
const GREEN = P.green;
const DARK  = P.ink;
const DRAWER_HEIGHT = 440;

type AlertCategory = "medical" | "physical" | "security" | "fire_hazard" | "unsure";
type Coords = { latitude: number; longitude: number };

const CATEGORY_ASSET: Record<string, { source: number; color: string }> = {
  medical:       { source: require("@/assets/images/ambulance_icon.png"),         color: RED },
  physical:      { source: require("@/assets/images/physical_icon.png"),          color: "#FF6B00" },
  security:      { source: require("@/assets/images/security_icon.png"),          color: "#1A73E8" },
  fire_hazard:   { source: require("@/assets/images/fire_icon.png"),              color: "#FF4500" },
  unsure:        { source: require("@/assets/images/unsure_icon.png"),            color: P.textTertiary },
  fall_detected: { source: require("@/assets/images/emergency_person_icon.png"), color: "#FF6B00" },
};

function VictimMarker({ coordinate, category, type }: {
  coordinate: Coords;
  category: string;
  type: string;
}) {
  const key = type === "fall_detected" ? "fall_detected" : (category || "unsure");
  const asset = CATEGORY_ASSET[key] ?? CATEGORY_ASSET.unsure;
  return (
    <Marker coordinate={coordinate} anchor={{ x: 0.5, y: 1 }} tracksViewChanges zIndex={1}>
      <View style={markerStyles.container}>
        <View style={markerStyles.circle}>
          <Image source={asset.source} style={[markerStyles.icon, { tintColor: RED }]} resizeMode="contain" />
        </View>
        <View style={markerStyles.pin} />
      </View>
    </Marker>
  );
}

export default function ResponderArrivedScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{
    alertId:    string;
    victimName: string;
    category:   string;
    type:       string;
    victimLat:  string;
    victimLng:  string;
  }>();

  const alertId    = params.alertId as Id<"alerts"> | undefined;
  const victimName = params.victimName ?? "Unknown";
  const category   = params.category ?? "";
  const alertType  = params.type ?? "manual";
  const initialVictimCoords: Coords = {
    latitude:  parseFloat(params.victimLat ?? "1.8584"),
    longitude: parseFloat(params.victimLng ?? "103.0806"),
  };

  const resolveAlert   = useMutation(api.alerts.resolve);
  const alert          = useQuery(api.alerts.getById, alertId ? { id: alertId } : "skip");
  // Victim's profile picture (accepted responders only) to help recognise them
  const victimPhoto    = useQuery(api.alerts.getVictimPhoto, alertId ? { alertId } : "skip");
  // Live victim position (updated by the victim's phone), accuracy, note and freshness
  const victim = useVictimLocation(alert, initialVictimCoords);
  const victimCoords = victim.coords;

  // Auto-exit when victim cancels SOS (skip if responder is completing the case themselves)
  useEffect(() => {
    if (alert && alert.status !== "active" && !isCompletingRef.current) {
      router.replace("/(tabs)" as any);
    }
  }, [alert?.status]);

  const mapRef        = useRef<MapView>(null);
  const currentRegion = useRef<Region>({
    latitude:      victimCoords.latitude,
    longitude:     victimCoords.longitude,
    latitudeDelta: 0.01,
    longitudeDelta: 0.01,
  });

  const [responderCoords, setResponderCoords] = useState<Coords | null>(null);
  const hasFitRef       = useRef(false);
  const isCompletingRef = useRef(false);

  // Watch responder position during on-scene
  useEffect(() => {
    let sub: Location.LocationSubscription | null = null;

    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") return;

      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, timeInterval: 4000, distanceInterval: 5 },
        (pos) => {
          const c: Coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
          setResponderCoords(c);

          if (!hasFitRef.current) {
            hasFitRef.current = true;
            mapRef.current?.fitToCoordinates([c, victimCoords], {
              edgePadding: { top: 120, right: 50, bottom: DRAWER_HEIGHT + 60, left: 50 },
              animated: true,
            });
          }
        },
      );
    })();

    return () => { sub?.remove(); };
  }, []);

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

  function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371;
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLon = (lon2 - lon1) * (Math.PI / 180);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1 * (Math.PI / 180)) *
        Math.cos(lat2 * (Math.PI / 180)) *
        Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function handleCompleteCase() {
    // falseAlarm: no real emergency found — counted against the victim's account for admin review
    const complete = async (falseAlarm: boolean) => {
      isCompletingRef.current = true;
      if (alertId) {
        try { await resolveAlert({ id: alertId, falseAlarm }); } catch { /* ignore */ }
      }
      const distanceKm = responderCoords
        ? haversineKm(
            responderCoords.latitude,
            responderCoords.longitude,
            victimCoords.latitude,
            victimCoords.longitude,
          ).toFixed(2)
        : "0";
      router.replace({
        pathname: "/responder-report",
        params: { alertId: alertId ?? "", distanceKm },
      } as any);
    };

    Alert.alert(
      "Complete Case",
      "Mark this emergency as resolved? This will close the SOS for both you and the victim.\n\nChoose \"False Alarm\" only if there was no real emergency.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "False Alarm", style: "destructive", onPress: () => complete(true) },
        { text: "Complete", style: "default", onPress: () => complete(false) },
      ],
    );
  }

  const categoryLabel: Record<string, string> = {
    medical:     "Medical Emergency",
    physical:    "Physical Assault",
    security:    "Security Threat",
    fire_hazard: "Fire Hazard",
    unsure:      "Emergency (Unsure)",
  };
  const typeLabel = alertType === "fall_detected"
    ? "Fall Detected SOS"
    : (categoryLabel[category] ?? "Manual SOS");

  const routeCoords = responderCoords ? [responderCoords, victimCoords] : null;

  return (
    <View style={styles.root}>
      <StatusBar style="light" />

      {/* Map */}
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialRegion={currentRegion.current}
        onRegionChangeComplete={(r) => { currentRegion.current = r; }}
      >
        {responderCoords && <PingMarker coordinate={responderCoords} />}
        <VictimMarker coordinate={victimCoords} category={category} type={alertType} />
        <AccuracyCircle location={victim} />
        {routeCoords && (
          <Polyline
            coordinates={routeCoords}
            strokeColor="#1A73E8"
            strokeWidth={4}
            lineDashPattern={[0]}
          />
        )}
      </MapView>

      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <Text style={styles.headerTitle}>Active Alerts</Text>
      </View>

      {/* Location card */}
      <TouchableOpacity
        style={[styles.locationCard, { top: insets.top + 68 }]}
        activeOpacity={0.8}
        onPress={() =>
          mapRef.current?.animateToRegion(
            { ...victimCoords, latitudeDelta: 0.005, longitudeDelta: 0.005 },
            600,
          )
        }
      >
        <View style={styles.locationText}>
          <Text style={styles.locationLabel}>Victim Location</Text>
          <Text style={styles.locationValue} numberOfLines={2}>{victim.address}</Text>
        </View>
        <Ionicons name="location" size={22} color={RED} />
      </TouchableOpacity>

      {/* Find a victim who cannot call out: their phone plays a siren and flashes */}
      <RingVictimButton alertId={alertId} style={{ bottom: DRAWER_HEIGHT + 20 }} />

      {/* Zoom controls */}
      <View style={styles.zoomCard}>
        <TouchableOpacity style={styles.zoomBtn} onPress={zoomIn} activeOpacity={0.7}>
          <Ionicons name="add" size={22} color={DARK} />
        </TouchableOpacity>
        <View style={styles.zoomSep} />
        <TouchableOpacity style={styles.zoomBtn} onPress={zoomOut} activeOpacity={0.7}>
          <Ionicons name="remove" size={22} color={DARK} />
        </TouchableOpacity>
      </View>

      {/* Bottom Drawer */}
      <View style={[styles.drawer, { paddingBottom: insets.bottom + 12 }]}>
        <Text style={styles.arrivedLabel}>Responder Arrived</Text>

        {/* Victim info pill */}
        <View style={styles.infoPill}>
          {victimPhoto ? (
            <Image source={{ uri: victimPhoto }} style={styles.victimPhoto} />
          ) : (
            <Ionicons name="person-circle-outline" size={44} color={P.textTertiary} />
          )}
          <View style={styles.infoText}>
            <Text style={styles.infoName} numberOfLines={1}>{victimName}</Text>
            <Text style={styles.infoType} numberOfLines={1}>Type: {typeLabel}</Text>
          </View>
          <View style={styles.infoRight}>
            <Ionicons name="navigate" size={18} color={DARK} />
            <Text style={styles.infoLocation} numberOfLines={1}>{victim.address}</Text>
          </View>
        </View>

        <VictimDetailsRow alertId={alertId} />

        <VictimLocationDetails alertId={alertId} location={victim} />

        {/* Complete Case */}
        <TouchableOpacity style={styles.completeBtn} onPress={handleCompleteCase} activeOpacity={0.85}>
          <Text style={styles.completeText}>Complete Case</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const markerStyles = StyleSheet.create({
  container: { alignItems: "center" },
  icon: { width: 24, height: 24 },
  circle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: P.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  pin: {
    width: 0,
    height: 0,
    borderLeftWidth: 7,
    borderRightWidth: 7,
    borderTopWidth: 10,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderTopColor: RED,
    marginTop: -1,
  },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#E8E2D9" },

  header: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: RED,
    alignItems: "center",
    paddingBottom: 14,
    zIndex: 10,
  },
  headerTitle: { color: P.surface, fontSize: 20, fontWeight: "700" },

  locationCard: {
    position: "absolute",
    left: 16,
    right: 88,
    backgroundColor: P.surface,
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
    zIndex: 10,
  },
  locationText: { flex: 1 },
  locationLabel: { fontSize: 13, fontWeight: "600", color: DARK, marginBottom: 2 },
  locationValue: { fontSize: 13, color: DARK },

  zoomCard: {
    position: "absolute",
    right: 16,
    bottom: DRAWER_HEIGHT + 20,
    backgroundColor: P.surface,
    borderRadius: 10,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
    zIndex: 10,
  },
  zoomBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  zoomSep: { height: 1, backgroundColor: P.border, marginHorizontal: 6 },

  drawer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: P.surface,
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

  arrivedLabel: {
    fontSize: 18,
    fontWeight: "600",
    color: DARK,
    marginBottom: 14,
  },

  infoPill: {
    backgroundColor: P.background,
    borderRadius: 14,
    height: 65,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    marginBottom: 14,
    gap: 8,
  },
  infoText: { flex: 1 },
  victimPhoto: { width: 44, height: 44, borderRadius: 22 },
  infoName: { fontSize: 16, color: DARK, fontWeight: "500" },
  infoType: { fontSize: 13, color: P.textTertiary, marginTop: 2 },
  infoRight: { alignItems: "flex-end", gap: 2, maxWidth: 80 },
  infoLocation: { fontSize: 11, color: P.textSecondary, textAlign: "right" },

  completeBtn: {
    backgroundColor: P.ink,
    borderRadius: 14,
    height: 60,
    alignItems: "center",
    justifyContent: "center",
  },
  completeText: { color: P.surface, fontSize: 18, fontWeight: "700" },
});
