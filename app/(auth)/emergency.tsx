import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Palette as P } from "@/constants/theme";

import { loadFastSosNumbers } from "@/utils/fast-sos-contacts";
import { EMERGENCY_NUMBER, callEmergency, formatAccuracy, getBestFix, sendSosSms } from "@/utils/sos";

const RED = P.red;
const DARK = P.ink;

/**
 * Fast SOS from the login page — works without signing in, like a phone's lock-screen
 * "Emergency" button. It never talks to the ResQMe server and shows no account data,
 * so it can't be used to get into an account or read anyone's details:
 * call 999, see your location to read out, and share it by SMS from the phone itself.
 */
export default function EmergencyScreen() {
  const router = useRouter();
  // Explicit insets: SafeAreaView can report 0 inside a full-screen modal
  const insets = useSafeAreaInsets();
  const [fix, setFix] = useState<Location.LocationObject | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [locating, setLocating] = useState(true);
  // Emergency contacts' numbers, only if the user turned on Fast SOS Contacts (never shown here)
  const [numbers, setNumbers] = useState<string[]>([]);
  useEffect(() => {
    loadFastSosNumbers().then(setNumbers);
  }, []);

  const applyFix = useCallback(async (pos: Location.LocationObject | null) => {
    setFix(pos);
    setAddress(null);
    setLocating(false);
    if (!pos) return;
    try {
      const [place] = await Location.reverseGeocodeAsync(pos.coords);
      if (place) {
        setAddress(
          // Skip the house number: the geocoder only guesses it
          [place.name && !/\d/.test(place.name) ? place.name : null, place.street, place.district, place.city, place.region]
            .filter((p, i, all) => p && all.indexOf(p) === i)
            .join(", ") || null,
        );
      }
    } catch {
      // Coordinates alone are enough for the operator
    }
  }, []);

  useEffect(() => {
    getBestFix().then(applyFix);
  }, [applyFix]);

  function locate() {
    setLocating(true);
    getBestFix().then(applyFix);
  }

  async function handleSms() {
    const sent = await sendSosSms(numbers, fix, "Emergency");
    if (!sent) Alert.alert("SMS unavailable", `This device can't send SMS. Please call ${EMERGENCY_NUMBER}.`);
  }

  return (
    <View style={styles.safe}>
      <StatusBar style="dark" />
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.closeBtn} hitSlop={12}>
          <Ionicons name="close" size={26} color={DARK} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Emergency</Text>
        <View style={styles.closeBtn} />
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        <TouchableOpacity style={styles.callBtn} onPress={callEmergency} activeOpacity={0.85}>
          <Ionicons name="call" size={30} color="#fff" />
          <View>
            <Text style={styles.callTitle}>Call {EMERGENCY_NUMBER}</Text>
            <Text style={styles.callSub}>Police · Ambulance · Fire</Text>
          </View>
        </TouchableOpacity>

        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="location" size={18} color={RED} />
            <Text style={styles.cardTitle}>Your location</Text>
          </View>
          {locating ? (
            <View style={styles.row}>
              <ActivityIndicator color={RED} />
              <Text style={styles.muted}>Finding your location…</Text>
            </View>
          ) : fix ? (
            <>
              {address && <Text style={styles.address}>{address}</Text>}
              <Text style={styles.coords} selectable>
                {fix.coords.latitude.toFixed(6)}, {fix.coords.longitude.toFixed(6)}
              </Text>
              <Text style={styles.muted}>
                Accuracy {formatAccuracy(fix.coords.accuracy ?? undefined)} · Read this to the operator
              </Text>
            </>
          ) : (
            <>
              <Text style={styles.muted}>
                Location unavailable. Turn on location, or tell the operator a landmark near you.
              </Text>
              <TouchableOpacity onPress={locate}>
                <Text style={styles.link}>Try again</Text>
              </TouchableOpacity>
            </>
          )}
        </View>

        <TouchableOpacity style={styles.smsBtn} onPress={handleSms} activeOpacity={0.85}>
          <Ionicons name="chatbubble-ellipses" size={20} color={RED} />
          <Text style={styles.smsText}>
            {numbers.length > 0 ? "Text my emergency contacts" : "Send my location by SMS"}
          </Text>
        </TouchableOpacity>
        <Text style={styles.hint}>
          {numbers.length > 0
            ? `Opens your messages app with your location and ${numbers.length} emergency contact${numbers.length === 1 ? "" : "s"} filled in.`
            : "Opens your messages app with your location filled in. Choose who to send it to."}
        </Text>

        <View style={styles.note}>
          <Ionicons name="information-circle" size={18} color={P.textSecondary} />
          <Text style={styles.noteText}>
            You are not signed in, so nearby ResQMe responders and your emergency contacts are not
            alerted. Sign in to send a full SOS.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#FFFFFF" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  closeBtn: { width: 44, height: 44, justifyContent: "center" },
  headerTitle: { fontSize: 18, fontWeight: "700", color: DARK },
  content: { padding: 20, gap: 14 },
  callBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    backgroundColor: RED,
    borderRadius: 20,
    paddingVertical: 22,
    paddingHorizontal: 24,
  },
  callTitle: { color: "#fff", fontSize: 24, fontWeight: "800" },
  callSub: { color: "#fff", fontSize: 13, opacity: 0.9 },
  card: { backgroundColor: P.background, borderRadius: 16, padding: 16, gap: 6 },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 2 },
  cardTitle: { fontSize: 15, fontWeight: "700", color: DARK },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  address: { fontSize: 15, color: DARK, lineHeight: 21 },
  coords: { fontSize: 17, fontWeight: "700", color: DARK, fontVariant: ["tabular-nums"] },
  muted: { fontSize: 13, color: P.textSecondary, lineHeight: 18 },
  link: { color: RED, fontSize: 14, fontWeight: "700", marginTop: 4 },
  smsBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1.5,
    borderColor: RED,
    borderRadius: 48,
    paddingVertical: 14,
  },
  smsText: { color: RED, fontSize: 16, fontWeight: "700" },
  hint: { fontSize: 12, color: P.textTertiary, textAlign: "center", marginTop: -6 },
  note: { flexDirection: "row", gap: 8, backgroundColor: P.background, borderRadius: 12, padding: 12, marginTop: 6 },
  noteText: { flex: 1, fontSize: 13, color: P.textSecondary, lineHeight: 18 },
});
