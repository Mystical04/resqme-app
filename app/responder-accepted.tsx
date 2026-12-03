import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useMutation, useQuery } from "convex/react";
import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  Dimensions,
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
const DARK  = P.ink;
const GREEN = P.green;
const SCREEN_HEIGHT = Dimensions.get("window").height;
const DRAWER_HEIGHT = 480;

type AlertCategory = "medical" | "physical" | "security" | "fire_hazard" | "unsure";
type Coords = { latitude: number; longitude: number };

const CATEGORY_ASSET: Record<string, { source: number; color: string }> = {
  medical:      { source: require("@/assets/images/ambulance_icon.png"),  color: RED },
  physical:     { source: require("@/assets/images/physical_icon.png"),   color: "#FF6B00" },
  security:     { source: require("@/assets/images/security_icon.png"),   color: "#1A73E8" },
  fire_hazard:  { source: require("@/assets/images/fire_icon.png"),       color: "#FF4500" },
  unsure:       { source: require("@/assets/images/unsure_icon.png"),     color: P.textTertiary },
  fall_detected:{ source: require("@/assets/images/emergency_person_icon.png"), color: "#FF6B00" },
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
        <View style={[markerStyles.circle, { backgroundColor: P.surface }]}>
          <Image source={asset.source} style={[markerStyles.icon, { tintColor: RED }]} resizeMode="contain" />
        </View>
        <View style={markerStyles.pin} />
      </View>
    </Marker>
  );
}

export default function ResponderAcceptedScreen() {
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

  const cancelResponse = useMutation(api.alerts.cancelResponse);
  const markArrived    = useMutation(api.alerts.markArrived);
  const alert = useQuery(api.alerts.getById, alertId ? { id: alertId } : "skip");
  // Victim's profile picture (accepted responders only) to help recognise them
  const victimPhoto = useQuery(api.alerts.getVictimPhoto, alertId ? { alertId } : "skip");
  // Live victim position (updated by the victim's phone), accuracy, note and freshness
  const victim = useVictimLocation(alert, initialVictimCoords);
  const victimCoords = victim.coords;

  // Auto-exit when victim cancels the SOS
  useEffect(() => {
    if (alert && alert.status !== "active") {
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
  const hasFitRef = useRef(false);

  // Watch responder position during navigation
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

  function handleArrivedAtScene() {
    if (alertId) {
      markArrived({ alertId }).catch(() => {});
    }
    router.replace({
      pathname: "/responder-arrived" as any,
      params: {
        alertId:    alertId ?? "",
        victimName: victimName,
        category:   category,
        type:       alertType,
        victimLat:  String(victimCoords.latitude),
        victimLng:  String(victimCoords.longitude),
      },
    });
  }

  function handleCancelResponse() {
    Alert.alert(
      "Cancel Response",
      "Are you sure you want to cancel your response?",
      [
        { text: "Keep Responding", style: "cancel" },
        {
          text: "Cancel Response",
          style: "destructive",
          onPress: async () => {
            if (alertId) {
              try { await cancelResponse({ alertId }); } catch { /* ignore */ }
            }
            router.back();
          },
        },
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

  const routeCoords = responderCoords
    ? [responderCoords, victimCoords]
    : null;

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
        <Text style={styles.acceptedLabel}>Accepted</Text>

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

        {/* Arrived at scene */}
        <TouchableOpacity style={styles.arrivedBtn} onPress={handleArrivedAtScene} activeOpacity={0.85}>
          <Text style={styles.arrivedText}>Arrived at scene</Text>
        </TouchableOpacity>

        {/* Cancel */}
        <TouchableOpacity style={styles.cancelBtn} onPress={handleCancelResponse} activeOpacity={0.85}>
          <Text style={styles.cancelText}>Cancel My Response</Text>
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

  acceptedLabel: {
    fontSize: 18,
    fontWeight: "600",
    color: DARK,
    marginBottom: 10,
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

  arrivedBtn: {
    backgroundColor: GREEN,
    borderRadius: 14,
    height: 60,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  arrivedText: { color: P.surface, fontSize: 18, fontWeight: "700" },

  cancelBtn: {
    borderRadius: 14,
    height: 60,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: P.border,
    backgroundColor: P.surface,
  },
  cancelText: { color: P.ink, fontSize: 17, fontWeight: "700" },
});
