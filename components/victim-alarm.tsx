import { Ionicons } from "@expo/vector-icons";
import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import React, { useEffect, useState } from "react";
import { Modal, StyleSheet, Text, TouchableOpacity, Vibration, View } from "react-native";

import { Palette as P } from "@/constants/theme";
import siren from "@/assets/sounds/siren.wav";

// Same as ALARM_MS in convex/alerts.ts
const ALARM_MS = 30_000;

/**
 * The responder pressed "Ring victim's phone": siren, vibration and a flashing screen for 30 s,
 * so they can find a victim who can't call out (e.g. unconscious). Rings again on each new ring.
 */
export function VictimAlarm({ alarmUntil }: { alarmUntil: number | undefined }) {
  const [silencedAt, setSilencedAt] = useState<number | undefined>(undefined);
  const [flash, setFlash] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  // Rings until alarmUntil (server time; phones keep network time, so it lines up)
  const ringing = !!alarmUntil && alarmUntil > now && silencedAt !== alarmUntil;

  // Switch off when the ring ends (at most 30 s from now, whatever the clocks say)
  useEffect(() => {
    if (!alarmUntil || alarmUntil <= now) return;
    const t = setTimeout(() => setNow(Date.now()), Math.max(0, Math.min(alarmUntil - Date.now(), ALARM_MS)) + 100);
    return () => clearTimeout(t);
  }, [alarmUntil, now]);

  useEffect(() => {
    if (!ringing) return;
    // Loud even when the phone is on silent
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
    const player = createAudioPlayer(siren);
    player.loop = true;
    player.volume = 1;
    player.play();
    Vibration.vibrate([0, 600, 400], true);
    // About once a second: easy to spot in the dark, slow enough to be safe for people with epilepsy
    const blink = setInterval(() => setFlash((f) => !f), 500);
    return () => {
      // pause + release: remove() alone keeps it playing on Android until garbage collection
      player.pause();
      player.release();
      Vibration.cancel();
      clearInterval(blink);
    };
  }, [ringing]);

  return (
    <Modal visible={ringing} animationType="none" statusBarTranslucent>
      <View style={[styles.screen, { backgroundColor: flash ? "#FFFFFF" : P.red }]}>
        <Ionicons name="volume-high" size={72} color={flash ? P.red : "#FFFFFF"} />
        <Text style={[styles.title, { color: flash ? P.red : "#FFFFFF" }]}>A responder is looking for you</Text>
        <Text style={[styles.body, { color: flash ? P.ink : "#FFFFFF" }]}>
          Stay where you are. Your phone is ringing so they can find you.
        </Text>
        <TouchableOpacity style={styles.stop} onPress={() => setSilencedAt(alarmUntil)} activeOpacity={0.8}>
          <Text style={styles.stopText}>Stop ringing</Text>
        </TouchableOpacity>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 16 },
  title: { fontSize: 26, fontWeight: "800", textAlign: "center" },
  body: { fontSize: 16, textAlign: "center" },
  stop: { marginTop: 24, backgroundColor: P.ink, borderRadius: 48, paddingHorizontal: 32, paddingVertical: 14 },
  stopText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
});
