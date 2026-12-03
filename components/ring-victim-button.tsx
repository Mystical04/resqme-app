import { Ionicons } from "@expo/vector-icons";
import { useMutation } from "convex/react";
import React, { useEffect, useState } from "react";
import { Alert, StyleSheet, Text, TouchableOpacity, type ViewStyle } from "react-native";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Palette as P } from "@/constants/theme";
import { userMessage } from "@/utils/errors";

// Same as ALARM_MS in convex/alerts.ts
const ALARM_MS = 30_000;

/**
 * Floating map button for the responder: makes the victim's phone play a siren and flash for 30 s,
 * to find someone who can't call out (unconscious, hidden from view). Tap again to stop.
 */
export function RingVictimButton({ alertId, style }: { alertId: Id<"alerts"> | undefined; style?: ViewStyle }) {
  const ringVictim = useMutation(api.alerts.ringVictim);
  const [ringing, setRinging] = useState(false);
  const [busy, setBusy] = useState(false);

  // The victim's phone stops by itself after 30 s; match it here
  useEffect(() => {
    if (!ringing) return;
    const t = setTimeout(() => setRinging(false), ALARM_MS);
    return () => clearTimeout(t);
  }, [ringing]);

  async function toggle() {
    if (!alertId || busy) return;
    setBusy(true);
    try {
      await ringVictim({ alertId, ring: !ringing });
      setRinging(!ringing);
    } catch (err) {
      Alert.alert("Could not ring the phone", userMessage(err, "Please check your connection and try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <TouchableOpacity
      style={[styles.btn, ringing && styles.btnOn, style]}
      onPress={toggle}
      disabled={!alertId || busy}
      activeOpacity={0.8}
      accessibilityLabel={ringing ? "Stop ringing the victim's phone" : "Ring the victim's phone to find them by sound"}
    >
      <Ionicons name={ringing ? "volume-high" : "megaphone"} size={16} color={ringing ? "#FFFFFF" : P.red} />
      <Text style={[styles.text, ringing && styles.textOn]}>
        {ringing ? "Ringing… tap to stop" : "Ring victim's phone"}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    position: "absolute",
    left: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: P.surface,
    borderRadius: 32,
    paddingHorizontal: 14,
    paddingVertical: 10,
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    zIndex: 10,
  },
  btnOn: { backgroundColor: P.red },
  text: { fontSize: 13, fontWeight: "700", color: P.red },
  textOn: { color: "#FFFFFF" },
});
