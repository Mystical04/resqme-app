import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useMutation, useQuery, useConvexAuth } from "convex/react";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import MapView, { Circle, type Region } from "react-native-maps";
import { PingMarker } from "@/components/ping-marker";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useShareSosLocation } from "@/hooks/use-share-sos-location";
import { SurroundingsCamera } from "@/components/surroundings-camera";
import { MAX_CLIPS, useSurroundingsRecording } from "@/hooks/use-surroundings-recording";
import { approxAddress, formatAccuracy } from "@/utils/sos";
import { Palette as P } from "@/constants/theme";

const RED  = P.red;
const DARK = P.ink;

type Coords = { latitude: number; longitude: number };

function formatDistance(km: number): string {
  return km < 1 ? `~${Math.round(km * 1000)}m away` : `~${km.toFixed(1)}km away`;
}

export default function SosBroadcastScreen() {
  const insets    = useSafeAreaInsets();
  const router    = useRouter();
  const params    = useLocalSearchParams<{ alertId: string; category?: string; share?: string; recording?: string }>();
  const alertId   = params.alertId as Id<"alerts"> | undefined;

  const { isAuthenticated: isConvexAuthenticated } = useConvexAuth();
  const cancelAlert    = useMutation(api.alerts.cancel);
  const setAudience    = useMutation(api.alerts.setAudience);
  const upsertLocation = useMutation(api.locations.upsert);
  const updateLocation = useMutation(api.alerts.updateLocation);
  const setLocationNote = useMutation(api.alerts.setLocationNote);
  const communities    = useQuery(api.communities.list);
  const alert          = useQuery(api.alerts.getById, alertId ? { id: alertId } : "skip");
  const profile        = useQuery(api.users.getProfile);

  const mapRef         = useRef<MapView>(null);
  const currentRegion  = useRef<Region>({
    latitude: 1.8584, longitude: 103.0806,
    latitudeDelta: 0.005, longitudeDelta: 0.005,
  });

  const [locationName, setLocationName] = useState("Locating…");
  // Victim corrections: drag the map under a crosshair to place the pin, or add landmark details
  const [adjusting, setAdjusting]     = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [noteDraft, setNoteDraft]     = useState("");
  // Starts with the audience picked on the confirm screen
  const [selectedFilters, setSelectedFilters] = useState<Set<string>>(
    () => new Set(params.share ? params.share.split(",") : []),
  );

  const hasCentredRef = useRef(false);
  const hasNavigatedRef = useRef(false);

  // Repeated SOS: warn once (the server locks the app on the 5th in 10 min)
  const warnedRef = useRef(false);
  useEffect(() => {
    if (!alert?.suspectedSpam || warnedRef.current) return;
    warnedRef.current = true;
    Alert.alert(
      "Repeated SOS",
      "You have sent several SOS in a short time, so this one only goes to your emergency contacts. " +
        "Sending 5 in 10 minutes locks your account for 5 minutes, and doing it again blocks it.",
    );
  }, [alert?.suspectedSpam]);

  // Surroundings video for responders: recording starts by itself after any SOS (manual or fall:
  // an unconscious victim cannot tell responders where they are, the video and sound can).
  // recording=1: a clip was running on the accepted screen when the responder cancelled, so carry on
  const { attachCamera, ...recording } = useSurroundingsRecording(alertId, !!alert, params.recording === "1");

  // Live high-accuracy position, also sent to the alert so responders follow it
  const fix = useShareSosLocation(alertId);
  const coords: Coords | null = fix ? { latitude: fix.latitude, longitude: fix.longitude } : null;
  const pinned = alert?.locationPinned ?? false;
  // What responders see: the hand-placed pin, otherwise the live GPS position
  const sharedCoords: Coords | null = pinned && alert
    ? { latitude: alert.latitude, longitude: alert.longitude }
    : coords;

  // Re-label whenever the shared position moves ~10 m, so a rough first fix
  // doesn't keep its address once GPS gets precise
  const labelKey = sharedCoords && `${sharedCoords.latitude.toFixed(4)},${sharedCoords.longitude.toFixed(4)}`;
  useEffect(() => {
    if (!sharedCoords) return;
    let live = true;
    Location.reverseGeocodeAsync(sharedCoords)
      .then((results) => { if (live && results[0]) setLocationName(approxAddress(results[0])); })
      .catch(() => {});
    return () => { live = false; };
  }, [labelKey]);

  useEffect(() => {
    if (!fix) return;
    const c = { latitude: fix.latitude, longitude: fix.longitude };
    if (isConvexAuthenticated) upsertLocation(c).catch(() => {});

    // Centre map only on first fix
    if (!hasCentredRef.current) {
      hasCentredRef.current = true;
      mapRef.current?.animateToRegion({ ...c, latitudeDelta: 0.005, longitudeDelta: 0.005 }, 800);
    }
  }, [fix]);

  function confirmPin() {
    const r = currentRegion.current;
    const c = { latitude: r.latitude, longitude: r.longitude };
    setAdjusting(false);
    if (alertId) {
      updateLocation({ id: alertId, ...c, pinned: true })
        .catch(() => Alert.alert("Error", "Could not update your location. It will retry when you're back online."));
    }
  }

  function switchToGps() {
    if (!alertId || !fix) return;
    updateLocation({ id: alertId, ...fix, pinned: false }).catch(() => {});
  }

  function openDetails() {
    setNoteDraft(alert?.locationNote ?? "");
    setDetailsOpen(true);
  }

  function saveDetails() {
    setDetailsOpen(false);
    if (alertId) setLocationNote({ id: alertId, note: noteDraft }).catch(() => {});
  }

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
      // Recording carries on on the accepted screen (this screen closing cuts the clip short)
      router.replace({ pathname: "/sos-accepted", params: { alertId, ...(recording.cameraOn ? { recording: "1" } : {}) } } as any);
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
        {sharedCoords && !adjusting && <PingMarker coordinate={sharedCoords} />}
        {coords && !pinned && fix?.accuracy ? (
          <Circle
            center={coords}
            radius={fix.accuracy}
            strokeColor="rgba(222,43,43,0.5)"
            fillColor="rgba(222,43,43,0.12)"
            strokeWidth={1}
          />
        ) : null}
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
          {!adjusting && <View style={[StyleSheet.absoluteFill, styles.mapDim]} pointerEvents="none" />}

          {/* Card, share chips and pin buttons stacked, so spacing holds however tall the card gets */}
          <View style={styles.topStack} pointerEvents="box-none">
          {/* Location card — tap to re-centre map */}
          <TouchableOpacity
            style={styles.locationCard}
            activeOpacity={0.8}
            onPress={() => sharedCoords && mapRef.current?.animateToRegion(
              { ...sharedCoords, latitudeDelta: 0.005, longitudeDelta: 0.005 }, 600
            )}
          >
            <View style={styles.locationText}>
              <Text style={styles.locationLabel}>Current Broadcast Location</Text>
              {/* Responders see the victim's own address over the geocoder's guess */}
              <Text style={styles.locationValue} numberOfLines={2}>{alert?.locationNote || locationName}</Text>
              <Text style={styles.locationMeta} numberOfLines={1}>
                {pinned
                  ? "Pin set by you"
                  : fix?.accuracy
                    ? `Approximate ${formatAccuracy(fix.accuracy)}`
                    : "Getting a precise fix…"}
              </Text>
              <TouchableOpacity onPress={openDetails} hitSlop={8}>
                <Text style={styles.locationFix}>
                  {alert?.locationNote ? "Edit address" : "Wrong address? Fix it"}
                </Text>
              </TouchableOpacity>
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

          {/* Location corrections */}
          {!adjusting && (
            <View style={styles.fixRow} pointerEvents="auto">
              <TouchableOpacity style={styles.fixBtn} onPress={() => setAdjusting(true)} activeOpacity={0.8}>
                <Ionicons name="pin-outline" size={16} color={DARK} />
                <Text style={styles.fixText}>Adjust pin</Text>
              </TouchableOpacity>
              {pinned && (
                <TouchableOpacity style={styles.fixBtn} onPress={switchToGps} activeOpacity={0.8}>
                  <Ionicons name="locate-outline" size={16} color={DARK} />
                  <Text style={styles.fixText}>Use GPS</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={styles.fixBtn} onPress={openDetails} activeOpacity={0.8}>
                <Ionicons name="create-outline" size={16} color={DARK} />
                <Text style={styles.fixText}>{alert?.locationNote ? "Edit details" : "Add details"}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.fixBtn, recording.count >= MAX_CLIPS && styles.fixBtnDone]}
                onPress={recording.record}
                disabled={recording.cameraOn || recording.uploading || recording.count >= MAX_CLIPS}
                activeOpacity={0.8}
                accessibilityLabel="Record a video of your surroundings for responders"
              >
                {recording.uploading
                  ? <ActivityIndicator size="small" color={RED} />
                  : <Ionicons name="videocam" size={16} color={RED} />}
                <Text style={styles.fixText}>
                  {recording.cameraOn ? "Recording…"
                    : recording.uploading ? "Sending video…"
                    : recording.count >= MAX_CLIPS ? `${MAX_CLIPS} videos sent`
                    : recording.count > 0 ? `Record again (${recording.count}/${MAX_CLIPS})`
                    : "Record surroundings"}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Live surroundings recording: small back-camera preview, stops by itself at 30 s */}
          {recording.cameraOn && (
            <SurroundingsCamera
              attachCamera={attachCamera}
              muted={recording.muted}
              lyingFlat={recording.lyingFlat}
              onCameraReady={recording.onCameraReady}
              onMountError={recording.onMountError}
              onStop={recording.stop}
            />
          )}
          </View>

          {/* Broadcasting indicator — centered in map area */}
          {adjusting ? (
            <>
              {/* Crosshair: the pin goes where the map centre is */}
              <View style={styles.crosshair} pointerEvents="none">
                <Ionicons name="location" size={44} color={RED} />
              </View>
              <View style={styles.adjustBar} pointerEvents="auto">
                <Text style={styles.adjustHint}>Move the map so the pin is on your exact spot</Text>
                <View style={styles.adjustButtons}>
                  <TouchableOpacity style={styles.adjustCancel} onPress={() => setAdjusting(false)}>
                    <Text style={styles.adjustCancelText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.adjustConfirm} onPress={confirmPin}>
                    <Text style={styles.adjustConfirmText}>Confirm location</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </>
          ) : (
            <View style={styles.broadcastCenter} pointerEvents="none">
              <ActivityIndicator color={RED} size="large" />
              <Text style={styles.broadcastText}>
                {alert?.suspectedSpam
                  ? "Too many SOS in a short time. This one is only sent to your emergency contacts."
                  : "Broadcasting your SOS. Please wait..."}
              </Text>
            </View>
          )}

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

        {/* ── Location details (landmark / house) ─────────────────── */}
        <Modal visible={detailsOpen} transparent animationType="fade" onRequestClose={() => setDetailsOpen(false)}>
          <View style={styles.sheetBackdrop}>
            <View style={styles.sheet}>
              <Text style={styles.sheetTitle}>Help responders find you</Text>
              <Text style={styles.sheetHint}>Your exact address, building, floor or a landmark. Responders see this first.</Text>
              {profile?.address ? (
                <TouchableOpacity style={styles.homeChip} onPress={() => setNoteDraft(`At home: ${profile.address}`)}>
                  <Ionicons name="home-outline" size={16} color={DARK} />
                  <Text style={styles.homeChipText} numberOfLines={1}>{"I'm at home"}</Text>
                </TouchableOpacity>
              ) : null}
              <TextInput
                style={styles.sheetInput}
                value={noteDraft}
                onChangeText={setNoteDraft}
                placeholder="e.g. House No. 90, blue gate / Block A, level 3 lab"
                placeholderTextColor={P.textTertiary}
                maxLength={200}
                multiline
              />
              <View style={styles.adjustButtons}>
                <TouchableOpacity style={styles.adjustCancel} onPress={() => setDetailsOpen(false)}>
                  <Text style={styles.adjustCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.adjustConfirm} onPress={saveDetails}>
                  <Text style={styles.adjustConfirmText}>Save</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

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
      <Ionicons name="person-circle-outline" size={44} color={P.textTertiary} style={rowStyles.avatar} />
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
  headerTitle: { color: P.surface, fontSize: 20, fontWeight: "700" },

  mapArea: { flex: 1 },
  mapDim: { backgroundColor: "#000", opacity: 0.35 },

  topStack: {
    position: "absolute",
    top: 12,
    left: 16,
    right: 16,
    gap: 10,
  },
  locationCard: {
    marginRight: 64,
    backgroundColor: P.surface,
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
  locationMeta: { fontSize: 11, color: P.textSecondary, marginTop: 2 },
  locationFix: { fontSize: 12, fontWeight: "700", color: RED, marginTop: 4 },

  fixRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  fixBtnDone: { opacity: 0.6 },
  fixBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: P.surface,
    borderRadius: 32,
    paddingHorizontal: 12,
    paddingVertical: 7,
    elevation: 2,
  },
  fixText: { fontSize: 13, color: DARK, fontWeight: "500" },

  crosshair: {
    position: "absolute",
    top: "50%",
    left: "50%",
    marginLeft: -22,
    marginTop: -44,
  },
  adjustBar: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 16,
    backgroundColor: P.surface,
    borderRadius: 14,
    padding: 12,
    gap: 10,
    elevation: 4,
  },
  adjustHint: { fontSize: 13, color: DARK, textAlign: "center" },
  adjustButtons: { flexDirection: "row", gap: 8 },
  adjustCancel: {
    flex: 1,
    borderWidth: 1,
    borderColor: P.border,
    borderRadius: 12,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  adjustCancelText: { color: P.ink, fontSize: 15, fontWeight: "600" },
  adjustConfirm: {
    flex: 1,
    backgroundColor: P.ink,
    borderRadius: 12,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  adjustConfirmText: { color: P.surface, fontSize: 15, fontWeight: "700" },

  sheetBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "center", padding: 20 },
  sheet: { backgroundColor: P.surface, borderRadius: 16, padding: 18, gap: 10 },
  sheetTitle: { fontSize: 18, fontWeight: "700", color: DARK },
  sheetHint: { fontSize: 13, color: P.textSecondary },
  homeChip: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: P.redTint,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  homeChipText: { fontSize: 13, color: DARK },
  sheetInput: {
    minHeight: 70,
    borderWidth: 1,
    borderColor: P.border,
    borderRadius: 10,
    padding: 10,
    fontSize: 14,
    color: DARK,
    textAlignVertical: "top",
  },

  shareRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  shareLabel: { fontSize: 14, color: DARK, fontWeight: "500", flexShrink: 0 },
  chipsRow: { flexDirection: "row", gap: 8 },
  chip: {
    backgroundColor: P.surface,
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
  chipTextActive: { color: P.surface },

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
    color: P.surface,
    fontWeight: "400",
    flex: 1,
    flexWrap: "wrap",
  },

  zoomCard: {
    position: "absolute",
    right: 16,
    bottom: 16,
    backgroundColor: P.surface,
    borderRadius: 10,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  zoomBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  zoomSep: { height: 1, backgroundColor: P.border, marginHorizontal: 6 },

  drawer: {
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
  foundText: { fontSize: 18, color: DARK, marginBottom: 12 },
  foundCount: { fontWeight: "700" },

  responderScroll: { maxHeight: 150 },
  responderLoading: { alignItems: "center", paddingVertical: 16 },
  noRespondersRow: { paddingVertical: 16 },
  noRespondersText: { fontSize: 14, color: P.textTertiary, textAlign: "center" },

  cancelBtn: {
    backgroundColor: P.surface,
    borderWidth: 1,
    borderColor: P.border,
    borderRadius: 14,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 16,
  },
  cancelText: { color: P.ink, fontSize: 17, fontWeight: "700" },
});

const rowStyles = StyleSheet.create({
  row: {
    backgroundColor: P.background,
    borderRadius: 14,
    height: 65,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    marginBottom: 8,
  },
  avatar: { marginRight: 10 },
  info: { flex: 1 },
  name: { fontSize: 16, color: DARK, fontWeight: "500" },
  status: { fontSize: 13, color: P.textTertiary, marginTop: 2 },
  statusAccepted: { color: P.green },
  rightCol: { alignItems: "flex-end", gap: 2 },
  distance: { fontSize: 12, color: P.textSecondary },
});
