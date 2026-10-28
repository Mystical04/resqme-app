import { Ionicons } from "@expo/vector-icons";
import { useConvex, useMutation, useQuery } from "convex/react";
import React from "react";
import { Alert, Linking, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { STATUS_LABELS } from "@/convex/contactAlertText";
import { mapsUrl } from "@/utils/sos";
import { Palette as P } from "@/constants/theme";

const RED = P.red;
const AMBER = P.amber;
const GREEN = P.green;

const CATEGORY_LABELS: Record<string, string> = {
  medical:     "Medical emergency",
  physical:    "Physical accident",
  security:    "Security threat",
  fire_hazard: "Fire hazard",
};

/** Home: SOS from people who saved you as an emergency contact, at any distance. */
export function ContactAlertCards() {
  const rows = useQuery(api.contactAlerts.listMine);
  const convex = useConvex();
  const dismiss = useMutation(api.contactAlerts.dismiss);
  if (!rows?.length) return null;

  // Location and phone are fetched only when tapped, so they are always current
  async function open(id: Id<"contactAlerts">, action: "map" | "call") {
    try {
      const d = await convex.query(api.contactAlerts.getDetails, { id });
      if (!d) throw new Error();
      if (action === "map") {
        await Linking.openURL(mapsUrl(d.latitude, d.longitude));
      } else if (d.victimPhone) {
        await Linking.openURL(`tel:${d.victimPhone}`);
      } else {
        Alert.alert("No phone number", "This person hasn't added a phone number.");
      }
    } catch {
      Alert.alert("Could not load details", "Please check your connection and try again.");
    }
  }

  return (
    <View style={styles.list}>
      {rows.map((r) => {
        const ended = r.status === "resolved" || r.status === "cancelled";
        const color = ended ? GREEN : r.status === "active" ? RED : AMBER;
        const what = r.type === "fall_detected"
          ? "Fall detected"
          : (r.category && CATEGORY_LABELS[r.category]) ?? "SOS";
        const time = new Date(r.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        return (
          <View key={r._id} style={[styles.card, { borderLeftColor: color }]}>
            <View style={styles.topRow}>
              <View style={[styles.badge, { backgroundColor: color }]}>
                <Text style={styles.badgeText}>YOUR CONTACT</Text>
              </View>
              <Text style={styles.time}>{time}</Text>
            </View>
            <Text style={styles.name} numberOfLines={1}>
              {ended ? r.victimName : `${r.victimName} needs help`}
            </Text>
            <Text style={styles.sub}>{what}</Text>
            <View style={styles.statusRow}>
              <Ionicons
                name={ended ? "checkmark-circle" : r.status === "active" ? "alert-circle" : "medkit"}
                size={16}
                color={color}
              />
              <Text style={[styles.status, { color }]}>{STATUS_LABELS[r.status]}</Text>
            </View>

            <View style={styles.actions}>
              {ended ? (
                <TouchableOpacity
                  style={styles.secondaryBtn}
                  onPress={() => dismiss({ id: r._id }).catch(() => {})}
                >
                  <Text style={styles.secondaryText}>Dismiss</Text>
                </TouchableOpacity>
              ) : (
                <>
                  <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: color }]} onPress={() => open(r._id, "map")}>
                    <Ionicons name="navigate" size={15} color={P.surface} />
                    <Text style={styles.primaryText}>View location</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.secondaryBtn} onPress={() => open(r._id, "call")}>
                    <Ionicons name="call" size={15} color={DARK_TEXT} />
                    <Text style={styles.secondaryText}>Call</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const DARK_TEXT = P.ink;

const styles = StyleSheet.create({
  list: { gap: 10, marginBottom: 12 },
  card: {
    backgroundColor: P.surface,
    borderRadius: 14,
    borderLeftWidth: 5,
    padding: 14,
    gap: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  topRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  badge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { color: P.surface, fontSize: 10, fontWeight: "800", letterSpacing: 0.5 },
  time: { fontSize: 12, color: P.textTertiary },
  name: { fontSize: 17, fontWeight: "700", color: DARK_TEXT, marginTop: 6 },
  sub: { fontSize: 13, color: P.textSecondary },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  status: { fontSize: 14, fontWeight: "600" },
  actions: { flexDirection: "row", gap: 8, marginTop: 10 },
  primaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 40,
    borderRadius: 20,
  },
  primaryText: { color: P.surface, fontSize: 14, fontWeight: "700" },
  secondaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: P.border,
  },
  secondaryText: { color: DARK_TEXT, fontSize: 14, fontWeight: "700" },
});
