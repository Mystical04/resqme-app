import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useMutation, useQuery } from "convex/react";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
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
import { SurroundingsCamera } from "@/components/surroundings-camera";
import { VerifiedBadge } from "@/components/verified-badge";
import { VictimAlarm } from "@/components/victim-alarm";
import { useShareSosLocation } from "@/hooks/use-share-sos-location";
import { MAX_CLIPS, useSurroundingsRecording } from "@/hooks/use-surroundings-recording";
import { Palette as P } from "@/constants/theme";
import { approxAddress, mapsUrl } from "@/utils/sos";

const DARK = P.ink;
const DRAWER_HEIGHT = 338;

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
  return km < 1 ? `~${Math.round(km * 1000)}m away` : `~${km.toFixed(1)}km away`;
}

function ResponderMarker({ coordinate }: { coordinate: Coords }) {
  return (
    <Marker coordinate={coordinate} anchor={{ x: 0.5, y: 1 }} tracksViewChanges zIndex={1}>
      <View style={markerStyles.container}>
        <View style={markerStyles.circle}>
          <Image
            source={require("@/assets/images/person_icon.png")}
            style={markerStyles.icon}
            resizeMode="contain"
          />
        </View>
        <View style={markerStyles.pin} />
      </View>
    </Marker>
  );
}

export default function SosAcceptedScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ alertId: string; recording?: string }>();
  const alertId = params.alertId as Id<"alerts"> | undefined;

  const cancelAlert = useMutation(api.alerts.cancel);
  // Keep sending the live location so the responder can find the exact spot
  useShareSosLocation(alertId);
  // Surroundings video keeps going after the accept: a clip cut short by the screen change resumes here,
  // and the victim can add more, so responders see the latest view each time they open the details
  const { attachCamera, ...recording } = useSurroundingsRecording(alertId, params.recording === "1", true);
  const alert = useQuery(api.alerts.getById, alertId ? { id: alertId } : "skip");
  const responder = useQuery(
    api.alerts.getAcceptedResponder,
    alertId ? { alertId } : "skip",
  );
  const responderPhone = useQuery(api.alerts.getResponderPhone, alertId ? { alertId } : "skip");

  const mapRef = useRef<MapView>(null);
  const currentRegion = useRef<Region | null>(null);
  const hasFitRef = useRef(false);
  const hasSeenResponderRef = useRef(false);

  const [victimLocationName, setVictimLocationName] = useState("Locating…");

  const victimCoords: Coords | null =
    alert?.latitude != null && alert?.longitude != null
      ? { latitude: alert.latitude, longitude: alert.longitude }
      : null;

  const responderCoords: Coords | null =
    responder?.latitude != null && responder?.longitude != null
      ? { latitude: responder.latitude, longitude: responder.longitude }
      : null;

  // Reverse-geocode victim's SOS location
  useEffect(() => {
    if (!victimCoords) return;
    Location.reverseGeocodeAsync(victimCoords)
      .then((results) => {
        if (results.length > 0) {
          const r = results[0];
          setVictimLocationName(
            approxAddress(r),
          );
        }
      })
      .catch(() => {});
  }, [alert?.latitude, alert?.longitude]);

  // Centre map on victim first fix
  useEffect(() => {
    if (!victimCoords || currentRegion.current) return;
    const region: Region = { ...victimCoords, latitudeDelta: 0.01, longitudeDelta: 0.01 };
    currentRegion.current = region;
    mapRef.current?.animateToRegion(region, 600);
  }, [victimCoords]);

  // Fit both markers once responder location is known
  useEffect(() => {
    if (hasFitRef.current || !victimCoords || !responderCoords) return;
    hasFitRef.current = true;
    mapRef.current?.fitToCoordinates([victimCoords, responderCoords], {
      edgePadding: { top: 120, right: 50, bottom: DRAWER_HEIGHT + 60, left: 50 },
      animated: true,
    });
  }, [victimCoords, responderCoords]);

  // Auto-exit when alert is no longer active
  useEffect(() => {
    if (!alert || alert.status === "active") return;
    if (alert.status === "resolved") {
      router.replace({ pathname: "/case-report" as any, params: { alertId: alertId ?? "" } });
    } else {
      router.replace("/(tabs)" as any);
    }
  }, [alert?.status]);

  // Go back to broadcast if responder cancels while alert is still active
  useEffect(() => {
    if (responder) {
      hasSeenResponderRef.current = true;
      return;
    }
    if (hasSeenResponderRef.current && responder === null && alert?.status === "active") {
      router.replace({
        pathname: "/sos-broadcast",
        params: { alertId: alertId ?? "", category: alert.category ?? "", ...(recording.cameraOn ? { recording: "1" } : {}) },
      } as any);
    }
  }, [responder, alert?.status]);

  function zoomIn() {
    const r = currentRegion.current;
    if (!r) return;
    mapRef.current?.animateToRegion(
      { ...r, latitudeDelta: r.latitudeDelta / 2, longitudeDelta: r.longitudeDelta / 2 },
      300,
    );
  }

  function zoomOut() {
    const r = currentRegion.current;
    if (!r) return;
    mapRef.current?.animateToRegion(
      { ...r, latitudeDelta: r.latitudeDelta * 2, longitudeDelta: r.longitudeDelta * 2 },
      300,
    );
  }

  function handleCancelSos() {
    Alert.alert(
      "Cancel SOS",
      "Are you sure you want to cancel your SOS?",
      [
        { text: "Keep Broadcasting", style: "cancel" },
        {
          text: "Cancel SOS",
          style: "destructive",
          onPress: async () => {
            if (alertId) {
              try { await cancelAlert({ id: alertId }); } catch { /* ignore */ }
            }
            router.replace("/(tabs)");
          },
        },
      ],
    );
  }

  const distanceKm =
    victimCoords && responderCoords
      ? haversineKm(victimCoords, responderCoords)
      : null;

  const routeCoords =
    victimCoords && responderCoords ? [responderCoords, victimCoords] : null;

  return (
    <View style={styles.root}>
      <StatusBar style="light" />

      {/* Map */}
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        onRegionChangeComplete={(r) => { currentRegion.current = r; }}
      >
        {victimCoords && <PingMarker coordinate={victimCoords} />}
        {responderCoords && <ResponderMarker coordinate={responderCoords} />}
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
        <Text style={styles.headerTitle}>Emergency</Text>
      </View>

      {/* Location card */}
      <TouchableOpacity
        style={[styles.locationCard, { top: insets.top + 68 }]}
        activeOpacity={0.8}
        onPress={() =>
          victimCoords &&
          mapRef.current?.animateToRegion(
            { ...victimCoords, latitudeDelta: 0.005, longitudeDelta: 0.005 },
            600,
          )
        }
      >
        <View style={styles.locationText}>
          <Text style={styles.locationLabel}>Current Broadcast Location</Text>
          <Text style={styles.locationValue} numberOfLines={1}>{victimLocationName}</Text>
        </View>
        <Ionicons name="location" size={22} color={P.red} />
      </TouchableOpacity>

      {/* Surroundings video: live card while recording, otherwise a button to add another clip */}
      <View style={[styles.recArea, { bottom: DRAWER_HEIGHT + 20 }]} pointerEvents="box-none">
        {recording.cameraOn ? (
          <SurroundingsCamera
            attachCamera={attachCamera}
            muted={recording.muted}
            lyingFlat={recording.lyingFlat}
            onCameraReady={recording.onCameraReady}
            onMountError={recording.onMountError}
            onStop={recording.stop}
          />
        ) : (
          <TouchableOpacity
            style={[styles.recBtn, recording.count >= MAX_CLIPS && styles.recBtnDone]}
            onPress={recording.record}
            disabled={recording.uploading || recording.count >= MAX_CLIPS}
            activeOpacity={0.8}
            accessibilityLabel="Record a video of your surroundings for the responder"
          >
            {recording.uploading
              ? <ActivityIndicator size="small" color={P.red} />
              : <Ionicons name="videocam" size={16} color={P.red} />}
            <Text style={styles.recBtnText}>
              {recording.uploading ? "Sending video…"
                : recording.count >= MAX_CLIPS ? `${MAX_CLIPS} videos sent`
                : recording.count > 0 ? `Record again (${recording.count}/${MAX_CLIPS})`
                : "Record surroundings"}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Zoom controls */}
      <View style={[styles.zoomCard, { bottom: DRAWER_HEIGHT + 20 }]}>
        <TouchableOpacity style={styles.zoomBtn} onPress={zoomIn} activeOpacity={0.7}>
          <Ionicons name="add" size={22} color={DARK} />
        </TouchableOpacity>
        <View style={styles.zoomSep} />
        <TouchableOpacity style={styles.zoomBtn} onPress={zoomOut} activeOpacity={0.7}>
          <Ionicons name="remove" size={22} color={DARK} />
        </TouchableOpacity>
      </View>

      {/* Bottom drawer */}
      <View style={[styles.drawer, { paddingBottom: insets.bottom + 12 }]}>
        <Text style={styles.acceptedLabel}>Accepted</Text>

        <View style={styles.infoPill}>
          <Ionicons name="person-circle-outline" size={44} color={P.textTertiary} />
          <View style={styles.infoText}>
            <Text style={styles.infoName} numberOfLines={1}>
              {responder?.name ?? "Locating responder…"}
            </Text>
            <Text style={styles.infoStatus} numberOfLines={1}>
              {distanceKm != null
                ? `Accepted, ${formatDistance(distanceKm)}`
                : "Accepted, on route…"}
            </Text>
            {!!responder?.credentials.length && (
              <View style={styles.badgeGap}>
                <VerifiedBadge types={responder.credentials} />
              </View>
            )}
          </View>
          <View style={styles.infoRight}>
            <Ionicons name="navigate" size={18} color={DARK} />
            <Text style={styles.infoLocation} numberOfLines={1}>{victimLocationName}</Text>
          </View>
        </View>

        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.actionBtn, !responderCoords && styles.actionDisabled]}
            disabled={!responderCoords}
            onPress={() =>
              responderCoords &&
              Linking.openURL(mapsUrl(responderCoords.latitude, responderCoords.longitude)).catch(() => {})
            }
            activeOpacity={0.8}
          >
            <Ionicons name="navigate" size={16} color={P.surface} />
            <Text style={styles.actionText}>Navigate</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, !responderPhone && styles.actionDisabled]}
            disabled={!responderPhone}
            onPress={() => responderPhone && Linking.openURL(`tel:${responderPhone}`).catch(() => {})}
            activeOpacity={0.8}
          >
            <Ionicons name="call" size={16} color={P.surface} />
            <Text style={styles.actionText}>Call responder</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.cancelBtn} onPress={handleCancelSos} activeOpacity={0.85}>
          <Text style={styles.cancelText}>Cancel SOS</Text>
        </TouchableOpacity>
      </View>

      {/* Responder rang this phone to find the victim: siren + flashing screen */}
      <VictimAlarm alarmUntil={alert?.alarmUntil} />
    </View>
  );
}

const markerStyles = StyleSheet.create({
  container: { alignItems: "center" },
  circle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: P.red,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 4,
  },
  icon: { width: 26, height: 26, tintColor: P.surface },
  pin: {
    width: 0,
    height: 0,
    borderLeftWidth: 7,
    borderRightWidth: 7,
    borderTopWidth: 10,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderTopColor: P.red,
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
    backgroundColor: P.red,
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

  recArea: { position: "absolute", left: 16, right: 88, zIndex: 10 },
  recBtn: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: P.surface,
    borderRadius: 32,
    paddingHorizontal: 12,
    paddingVertical: 7,
    elevation: 3,
  },
  recBtnDone: { opacity: 0.6 },
  recBtnText: { fontSize: 13, color: DARK, fontWeight: "500" },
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

  acceptedLabel: { fontSize: 18, fontWeight: "600", color: DARK, marginBottom: 14 },

  infoPill: {
    backgroundColor: P.background,
    borderRadius: 14,
    minHeight: 65,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginBottom: 14,
    gap: 8,
  },
  infoText: { flex: 1 },
  badgeGap: { marginTop: 4 },
  infoName: { fontSize: 16, color: DARK, fontWeight: "500" },
  infoStatus: { fontSize: 13, color: P.textTertiary, marginTop: 2 },
  infoRight: { alignItems: "flex-end", gap: 2, maxWidth: 80 },
  infoLocation: { fontSize: 11, color: P.textSecondary, textAlign: "right" },

  actions: { flexDirection: "row", gap: 8, marginBottom: 14 },
  actionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: DARK,
    borderRadius: 24,
    height: 40,
  },
  actionDisabled: { opacity: 0.35 },
  actionText: { color: P.surface, fontSize: 14, fontWeight: "600" },

  cancelBtn: {
    backgroundColor: P.surface,
    borderWidth: 1,
    borderColor: P.border,
    borderRadius: 14,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelText: { color: P.ink, fontSize: 17, fontWeight: "700" },
});
