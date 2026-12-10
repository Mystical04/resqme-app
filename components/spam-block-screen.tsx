import { useAuth } from "@clerk/clerk-expo";
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "convex/react";
import React, { useEffect, useState } from "react";
import { Alert, Linking, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/convex/_generated/api";
import { useCachedQuery } from "@/hooks/use-cached-query";
import { EMERGENCY_NUMBER, callEmergency, getBestFix, sendSosSms } from "@/utils/sos";
import { ADMIN_PHONE } from "@/constants/support";
import { Palette as P } from "@/constants/theme";

const RED = P.red;
const DARK = P.ink;

/**
 * Covers the app while the account is locked for SOS spam (5 min) or blocked
 * (until an admin restores it). Calling 999 and texting contacts never need the server.
 */
export function SpamBlockScreen() {
  const insets = useSafeAreaInsets();
  const { signOut } = useAuth();
  const user = useQuery(api.users.getCurrentUser);
  const contacts = useCachedQuery("emergencyContacts", api.emergencyContacts.list);
  const [now, setNow] = useState(() => Date.now());

  const lockedUntil = user?.spamLockedUntil ?? 0;
  const blocked = user?.isActive === false;
  const locked = lockedUntil > now;

  // Tick only while locked, so the screen hides itself when the lock ends
  useEffect(() => {
    if (!locked) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [locked]);

  if (!blocked && !locked) return null;

  const left = Math.max(0, Math.ceil((lockedUntil - now) / 1000));
  const countdown = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;

  async function textContacts() {
    const sent = await sendSosSms((contacts ?? []).map((c) => c.phoneNumber), await getBestFix(), "Emergency");
    if (!sent) Alert.alert("SMS unavailable", `This device can't send SMS. Please call ${EMERGENCY_NUMBER}.`);
  }

  return (
    <View style={[styles.overlay, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
      <View style={styles.center}>
        <View style={styles.lockCircle}>
          <Ionicons name={blocked ? "ban" : "time"} size={36} color={P.surface} />
        </View>
        <Text style={styles.title}>{blocked ? "Account blocked" : "Account locked"}</Text>
        {blocked ? (
          <>
            <Text style={styles.sub}>
              {user?.blockedReason === "admin"
                ? "An admin blocked your account."
                : "Repeated SOS misuse was detected."}{" "}
              To restore your account, call the ResQMe admin:
            </Text>
            <TouchableOpacity onPress={() => Linking.openURL(`tel:${ADMIN_PHONE}`).catch(() => {})} hitSlop={10}>
              <Text style={styles.adminPhone}>{ADMIN_PHONE}</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Text style={styles.sub}>Too many SOS in a short time. Try again in</Text>
            <Text style={styles.countdown}>{countdown}</Text>
            <Text style={styles.sub}>If it happens again, your account will be blocked.</Text>
          </>
        )}
      </View>

      <View style={styles.emergency}>
        <Text style={styles.emergencyLabel}>In a real emergency</Text>
        <TouchableOpacity style={[styles.emergencyBtn, styles.callBtn]} onPress={callEmergency} activeOpacity={0.85}>
          <Ionicons name="call" size={20} color={P.surface} />
          <Text style={styles.callText}>Call {EMERGENCY_NUMBER}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.emergencyBtn, styles.smsBtn]} onPress={textContacts} activeOpacity={0.85}>
          <Ionicons name="chatbubble-ellipses" size={20} color={RED} />
          <Text style={styles.smsText}>Text my emergency contacts</Text>
        </TouchableOpacity>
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
  adminPhone: { fontSize: 20, fontWeight: "700", color: RED, textDecorationLine: "underline" },
  countdown: { fontSize: 40, fontWeight: "700", color: DARK, fontVariant: ["tabular-nums"] },
  emergency: { gap: 12, alignItems: "center" },
  emergencyLabel: { fontSize: 12, color: P.textTertiary },
  emergencyBtn: {
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 52,
    borderRadius: 14,
  },
  callBtn: { backgroundColor: RED },
  callText: { color: P.surface, fontSize: 16, fontWeight: "700" },
  smsBtn: { borderWidth: 1.5, borderColor: RED },
  smsText: { color: RED, fontSize: 16, fontWeight: "700" },
  signOut: { color: P.textTertiary, fontSize: 13, textDecorationLine: "underline" },
});
