import { useAuth } from "@clerk/clerk-expo";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAppLock } from "@/context/app-lock-context";
import { useSosButton } from "@/hooks/use-sos-button";
import { EMERGENCY_NUMBER, callEmergency } from "@/utils/sos";
import { Palette as P } from "@/constants/theme";

const RED = P.red;
const DARK = P.ink;

/**
 * Covers the app while App Lock is locked. Emergency actions stay available without
 * unlocking: an SOS must never wait for a face or fingerprint check.
 */
export function AppLockScreen() {
  const insets = useSafeAreaInsets();
  const { unlock } = useAppLock();
  const { signOut } = useAuth();
  const { pressSos } = useSosButton();

  return (
    <View style={[styles.overlay, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
      <View style={styles.center}>
        <View style={styles.lockCircle}>
          <Ionicons name="lock-closed" size={36} color={P.surface} />
        </View>
        <Text style={styles.title}>ResQMe is locked</Text>
        <Text style={styles.sub}>Unlock with your face, fingerprint or phone PIN.</Text>
        <TouchableOpacity style={styles.unlockBtn} onPress={unlock} activeOpacity={0.85}>
          <Ionicons name="finger-print" size={20} color={P.surface} />
          <Text style={styles.unlockText}>Unlock</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.emergency}>
        <Text style={styles.emergencyLabel}>In an emergency (no unlock needed)</Text>
        <View style={styles.row}>
          <TouchableOpacity style={[styles.emergencyBtn, styles.sosBtn]} onPress={pressSos} activeOpacity={0.85}>
            <Ionicons name="warning" size={20} color={P.surface} />
            <Text style={styles.sosText}>SOS</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.emergencyBtn, styles.callBtn]} onPress={callEmergency} activeOpacity={0.85}>
            <Ionicons name="call" size={20} color={RED} />
            <Text style={styles.callText}>Call {EMERGENCY_NUMBER}</Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity onPress={() => signOut()} hitSlop={10}>
          <Text style={styles.signOut}>Sign out</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: P.surface,
    paddingHorizontal: 24,
    justifyContent: "space-between",
    zIndex: 100,
    elevation: 100,
  },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10 },
  lockCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: RED,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  title: { fontSize: 22, fontWeight: "700", color: DARK },
  sub: { fontSize: 14, color: P.textSecondary, textAlign: "center" },
  unlockBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: DARK,
    borderRadius: 14,
    paddingHorizontal: 32,
    height: 50,
    marginTop: 14,
  },
  unlockText: { color: P.surface, fontSize: 16, fontWeight: "700" },
  emergency: { gap: 12, alignItems: "center" },
  emergencyLabel: { fontSize: 12, color: P.textTertiary },
  row: { flexDirection: "row", gap: 10, alignSelf: "stretch" },
  emergencyBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 52,
    borderRadius: 14,
  },
  sosBtn: { backgroundColor: RED },
  sosText: { color: P.surface, fontSize: 16, fontWeight: "800" },
  callBtn: { borderWidth: 1.5, borderColor: RED },
  callText: { color: RED, fontSize: 16, fontWeight: "700" },
  signOut: { color: P.textTertiary, fontSize: 13, textDecorationLine: "underline" },
});
