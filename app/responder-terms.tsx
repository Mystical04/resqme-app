import { useMutation } from "convex/react";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ScreenHeader } from "@/components/screen-header";
import { api } from "@/convex/_generated/api";
import { RESPONDER_TERMS, RESPONDER_TERMS_VERSION } from "@/convex/responderTerms";
import { Palette as P } from "@/constants/theme";
import { userMessage } from "@/utils/errors";

/** Shown before Responder Duty is turned on for the first time, and again whenever the wording changes. */
export default function ResponderTermsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const accept = useMutation(api.users.acceptResponderTerms);
  const setAvailability = useMutation(api.users.setAvailability);
  const [saving, setSaving] = useState(false);

  async function handleAccept() {
    setSaving(true);
    try {
      await accept({ version: RESPONDER_TERMS_VERSION });
      await setAvailability({ isAvailable: true });
      router.back();
    } catch (err) {
      Alert.alert("Could not turn on duty", userMessage(err, "Please check your connection and try again."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <ScreenHeader title="Before you respond" subtitle="Responder duty" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}>
        <Text style={styles.intro}>Please read these points. You need to accept them to go on Responder duty.</Text>
        {RESPONDER_TERMS.map((t, i) => (
          <View key={t.title} style={styles.card}>
            <Text style={styles.cardTitle}>{i + 1}. {t.title}</Text>
            <Text style={styles.cardBody}>{t.body}</Text>
          </View>
        ))}
        <TouchableOpacity
          style={[styles.acceptBtn, saving && styles.disabled]}
          onPress={handleAccept}
          disabled={saving}
          accessibilityRole="button"
        >
          {saving ? <ActivityIndicator color={P.surface} /> : <Text style={styles.acceptText}>I understand, go on duty</Text>}
        </TouchableOpacity>
        <TouchableOpacity style={styles.cancelBtn} onPress={() => router.back()} accessibilityRole="button">
          <Text style={styles.cancelText}>Not now</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: P.background },
  body: { padding: 16 },
  intro: { fontSize: 14, color: P.textSecondary, lineHeight: 20, marginBottom: 12 },
  card: {
    backgroundColor: P.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: P.border,
    padding: 14,
    marginBottom: 10,
  },
  cardTitle: { fontSize: 15, fontWeight: "700", color: P.ink, marginBottom: 4 },
  cardBody: { fontSize: 14, color: P.textSecondary, lineHeight: 20 },
  acceptBtn: {
    backgroundColor: P.ink,
    borderRadius: 14,
    height: 54,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  acceptText: { color: P.surface, fontSize: 16, fontWeight: "700" },
  disabled: { opacity: 0.4 },
  cancelBtn: { height: 48, alignItems: "center", justifyContent: "center", marginTop: 4 },
  cancelText: { color: P.textSecondary, fontSize: 15, fontWeight: "600" },
});
