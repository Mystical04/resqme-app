import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "convex/react";
import * as Location from "expo-location";
import React, { useEffect, useState } from "react";
import { Linking, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Circle } from "react-native-maps";

import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { formatAccuracy, mapsUrl } from "@/utils/sos";
import { Palette as P } from "@/constants/theme";

const RED  = P.red;
const DARK = P.ink;
// No update (not even the 30 s heartbeat) for this long = the victim's phone lost signal
const SIGNAL_LOST_SEC = 90;

type Coords = { latitude: number; longitude: number };

function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

/**
 * The victim's live location for responder screens: follows the alert's latest
 * position (falling back to the coordinates the screen was opened with), with
 * accuracy, the victim's note and how fresh the position is.
 */
export function useVictimLocation(alert: Doc<"alerts"> | null | undefined, fallback: Coords) {
  const coords: Coords = alert ? { latitude: alert.latitude, longitude: alert.longitude } : fallback;
  const [address, setAddress] = useState("Locating…");
  const now = useNow(10_000);

  // Re-label only when the pin moves ~10 m (4 decimal places)
  const latKey = coords.latitude.toFixed(4);
  const lngKey = coords.longitude.toFixed(4);
  useEffect(() => {
    Location.reverseGeocodeAsync({ latitude: Number(latKey), longitude: Number(lngKey) })
      .then((results) => {
        const r = results[0];
        if (r) setAddress(r.name ?? r.street ?? r.district ?? r.city ?? "Unknown location");
      })
      .catch(() => {});
  }, [latKey, lngKey]);

  const ageSec = alert?.locationUpdatedAt != null ? Math.max(0, (now - alert.locationUpdatedAt) / 1000) : null;

  return {
    coords,
    address,
    accuracy: alert?.locationAccuracy,
    pinned:   alert?.locationPinned ?? false,
    note:     alert?.locationNote,
    ageSec,
  };
}

export type VictimLocation = ReturnType<typeof useVictimLocation>;

// Shaded circle showing where the victim may actually be (GPS accuracy radius)
export function AccuracyCircle({ location }: { location: VictimLocation }) {
  if (location.pinned || !location.accuracy) return null;
  return (
    <Circle
      center={location.coords}
      radius={location.accuracy}
      strokeColor="rgba(222,43,43,0.5)"
      fillColor="rgba(222,43,43,0.12)"
      strokeWidth={1}
    />
  );
}

function freshness(ageSec: number | null) {
  if (ageSec == null) return { text: "", lost: false };
  if (ageSec > SIGNAL_LOST_SEC) {
    return { text: `Signal lost — last update ${Math.round(ageSec / 60)} min ago`, lost: true };
  }
  return { text: ageSec < 15 ? "Updated just now" : `Updated ${Math.round(ageSec)}s ago`, lost: false };
}

// Accuracy / freshness, the victim's note, and Navigate + Call buttons
export function VictimLocationDetails({ alertId, location }: { alertId?: Id<"alerts">; location: VictimLocation }) {
  const victimPhone = useQuery(api.alerts.getVictimPhone, alertId ? { alertId } : "skip");
  const { text, lost } = freshness(location.ageSec);
  const quality = location.pinned ? "Pin set by victim" : `Approximate ${formatAccuracy(location.accuracy)}`.trim();

  return (
    <View style={styles.wrap}>
      <Text style={[styles.meta, lost && styles.lost]} numberOfLines={1}>
        {[quality, text].filter(Boolean).join(" · ")}
      </Text>
      {location.note ? (
        <View style={styles.noteRow}>
          <Ionicons name="home-outline" size={14} color={DARK} />
          <Text style={styles.note} numberOfLines={2}>{location.note}</Text>
        </View>
      ) : null}
      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => Linking.openURL(mapsUrl(location.coords.latitude, location.coords.longitude)).catch(() => {})}
          activeOpacity={0.8}
        >
          <Ionicons name="navigate" size={16} color={P.surface} />
          <Text style={styles.actionText}>Navigate</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionBtn, !victimPhone && styles.actionDisabled]}
          disabled={!victimPhone}
          onPress={() => victimPhone && Linking.openURL(`tel:${victimPhone}`).catch(() => {})}
          activeOpacity={0.8}
        >
          <Ionicons name="call" size={16} color={P.surface} />
          <Text style={styles.actionText}>Call victim</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 12, gap: 6 },
  meta: { fontSize: 12, color: P.textSecondary },
  lost: { color: RED, fontWeight: "600" },
  noteRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  note: { flex: 1, fontSize: 13, color: DARK },
  actions: { flexDirection: "row", gap: 8 },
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
});
