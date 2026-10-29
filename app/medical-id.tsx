import { api } from "@/convex/_generated/api";
import { useCachedQuery } from "@/hooks/use-cached-query";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useMutation } from "convex/react";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ScreenHeader } from "@/components/screen-header";
import { TourButton, useTour } from "@/components/tour";
import { SectionLabel } from "@/components/settings-list";
import { Palette as P } from "@/constants/theme";
import { userMessage } from "@/utils/errors";

const BLOOD_TYPES = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const MAX_NOTES_CHARS = 250;

const BMI_MIN = 10;
const BMI_MAX = 40;
const BMI_BLUE = "#3F72AF";
const BMI_ZONES = [
  { label: "Under",  from: 10,   to: 18.5, color: BMI_BLUE },
  { label: "Normal", from: 18.5, to: 25,   color: P.green  },
  { label: "Over",   from: 25,   to: 30,   color: P.amber  },
  { label: "Obese",  from: 30,   to: 40,   color: P.red    },
];

function getBmiCategory(bmi: number) {
  if (bmi < 18.5) return { label: "Underweight", color: BMI_BLUE };
  if (bmi < 25)   return { label: "Normal",      color: P.green };
  if (bmi < 30)   return { label: "Overweight",  color: P.amber };
  return                  { label: "Obese",       color: P.red };
}

export default function MedicalIdScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // Falls back to the copy kept on the phone, so the Medical ID opens without signal
  const profile = useCachedQuery("medicalProfile", api.medicalProfile.getMedicalProfile);
  const upsert = useMutation(api.medicalProfile.upsertMedicalProfile);

  // Clinical
  const [bloodType, setBloodType] = useState("");
  const [allergy, setAllergy] = useState("");
  const [medicalCondition, setMedicalCondition] = useState("");
  const [currentMedications, setCurrentMedications] = useState("");
  const [emergencyMedicalNotes, setEmergencyMedicalNotes] = useState("");

  // Physical stats
  const [height, setHeight] = useState("");
  const [weight, setWeight] = useState("");

  // Emergency directives
  const [organDonor, setOrganDonor] = useState(false);
  const [doNotResuscitate, setDoNotResuscitate] = useState(false);

  // Medical care
  const [primaryDoctorName, setPrimaryDoctorName] = useState("");
  const [primaryDoctorPhone, setPrimaryDoctorPhone] = useState("");
  const [preferredHospital, setPreferredHospital] = useState("");

  const [saving, setSaving] = useState(false);

  function handleNotesChange(text: string) {
    setEmergencyMedicalNotes(text.slice(0, MAX_NOTES_CHARS));
  }

  useEffect(() => {
    if (!profile) return;
    setBloodType(profile.bloodType ?? "");
    setAllergy(profile.allergy ?? "");
    setMedicalCondition(profile.medicalCondition ?? "");
    setCurrentMedications(profile.currentMedications ?? "");
    setEmergencyMedicalNotes(profile.emergencyMedicalNotes ?? "");
    setHeight(profile.height ?? "");
    setWeight(profile.weight ?? "");
    setOrganDonor(profile.organDonor ?? false);
    setDoNotResuscitate(profile.doNotResuscitate ?? false);
    setPrimaryDoctorName(profile.primaryDoctorName ?? "");
    setPrimaryDoctorPhone(profile.primaryDoctorPhone ?? "");
    setPreferredHospital(profile.preferredHospital ?? "");
  }, [profile]);

  async function handleSave() {
    setSaving(true);
    try {
      await upsert({
        bloodType:             bloodType || undefined,
        allergy:               allergy || undefined,
        medicalCondition:      medicalCondition || undefined,
        currentMedications:    currentMedications || undefined,
        emergencyMedicalNotes: emergencyMedicalNotes || undefined,
        height:                height || undefined,
        weight:                weight || undefined,
        organDonor,
        doNotResuscitate,
        primaryDoctorName:     primaryDoctorName || undefined,
        primaryDoctorPhone:    primaryDoctorPhone || undefined,
        preferredHospital:     preferredHospital || undefined,
      });
      Alert.alert("Saved", "Your Medical ID is up to date.");
    } catch (err) {
      Alert.alert("Could not save", userMessage(err, "Please check your connection and try again."));
    } finally {
      setSaving(false);
    }
  }

  function handleDnrChange(v: boolean) {
    if (!v) {
      setDoNotResuscitate(false);
      return;
    }
    Alert.alert(
      "Turn on DNR?",
      "This tells responders NOT to perform CPR or life-sustaining measures.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Turn on", style: "destructive", onPress: () => setDoNotResuscitate(true) },
      ],
    );
  }

  const loading = profile === undefined;
  const placeholder = (text: string) => (loading ? "Loading…" : text);

  const h = parseFloat(height);
  const w = parseFloat(weight);
  const bmi = !isNaN(h) && !isNaN(w) && h > 0 && w > 0 ? w / Math.pow(h / 100, 2) : null;

  const tour = useTour([
    { title: "Medical ID", text: "Responders who accept your SOS see this page, so they know how to help you safely." },
    { key: "critical", title: "Critical info", text: "Tap your blood type and list allergies, conditions and medicines. This matters most in an emergency." },
    { key: "directives", title: "Directives", text: "Organ donor and DNR (no CPR). Only turn on DNR if you really mean it." },
    { key: "save", title: "Save", text: "Tap Save after any change." },
  ]);

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <ScreenHeader
        title="Medical ID"
        subtitle="Shown to responders in an emergency"
        onBack={() => router.back()}
        right={<TourButton onPress={tour.start} />}
      />

      <ScrollView
        {...tour.scrollProps}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {/* ── Critical info ── */}
        <SectionLabel title="Critical info" />
        <View ref={tour.target("critical")} collapsable={false} style={styles.card}>
          <Text style={styles.label}>Blood type</Text>
          <View style={styles.bloodGrid}>
            {BLOOD_TYPES.map((t) => {
              const selected = bloodType === t;
              return (
                <TouchableOpacity
                  key={t}
                  style={[styles.bloodChip, selected && styles.bloodChipSelected]}
                  onPress={() => setBloodType(selected ? "" : t)}
                  disabled={loading}
                  accessibilityLabel={`Blood type ${t}`}
                >
                  <Text style={[styles.bloodText, selected && styles.bloodTextSelected]}>{t}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.divider} />
          <Field label="Allergies" value={allergy} onChange={setAllergy} placeholder={placeholder("e.g. Penicillin, peanuts")} editable={!loading} />
          <View style={styles.divider} />
          <Field label="Medical conditions" value={medicalCondition} onChange={setMedicalCondition} placeholder={placeholder("e.g. Asthma, diabetes type 2")} editable={!loading} />
          <View style={styles.divider} />
          <Field label="Current medications" value={currentMedications} onChange={setCurrentMedications} placeholder={placeholder("e.g. Metformin 500mg, Ventolin")} editable={!loading} />
        </View>

        {/* ── Body ── */}
        <SectionLabel title="Body" />
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.grow}>
              <Field label="Height (cm)" value={height} onChange={setHeight} placeholder="170" keyboardType="numeric" editable={!loading} />
            </View>
            <View style={styles.grow}>
              <Field label="Weight (kg)" value={weight} onChange={setWeight} placeholder="65" keyboardType="numeric" editable={!loading} />
            </View>
          </View>
          {bmi !== null && (
            <>
              <View style={styles.divider} />
              <BmiChart bmi={bmi} />
            </>
          )}
        </View>

        {/* ── Directives ── */}
        <SectionLabel title="Directives" />
        <View ref={tour.target("directives")} collapsable={false} style={[styles.card, styles.cardList]}>
          <View style={[styles.toggleRow, loading && styles.disabled]}>
            <View style={styles.iconTile}>
              <Ionicons name="heart-outline" size={18} color={P.ink} />
            </View>
            <View style={styles.grow}>
              <Text style={styles.toggleTitle}>Organ donor</Text>
              <Text style={styles.toggleSub}>I consent to organ donation</Text>
            </View>
            <Switch
              value={organDonor}
              onValueChange={setOrganDonor}
              trackColor={{ false: P.border, true: P.green }}
              thumbColor={P.surface}
              disabled={loading}
            />
          </View>
          <View style={[styles.toggleRow, styles.toggleBorder, loading && styles.disabled]}>
            <View style={[styles.iconTile, doNotResuscitate && { backgroundColor: P.redTint }]}>
              <Ionicons name="ban-outline" size={18} color={doNotResuscitate ? P.red : P.ink} />
            </View>
            <View style={styles.grow}>
              <Text style={[styles.toggleTitle, doNotResuscitate && { color: P.red }]}>Do not resuscitate (DNR)</Text>
              <Text style={styles.toggleSub}>No CPR or life support</Text>
            </View>
            <Switch
              value={doNotResuscitate}
              onValueChange={handleDnrChange}
              trackColor={{ false: P.border, true: P.red }}
              thumbColor={P.surface}
              disabled={loading}
            />
          </View>
        </View>

        {/* ── Medical care ── */}
        <SectionLabel title="Medical care" />
        <View style={styles.card}>
          <Field label="Doctor" value={primaryDoctorName} onChange={setPrimaryDoctorName} placeholder="Doctor's full name" autoCapitalize="words" editable={!loading} />
          <View style={styles.divider} />
          <Field label="Doctor's phone" value={primaryDoctorPhone} onChange={setPrimaryDoctorPhone} placeholder="012-345 6789" keyboardType="phone-pad" editable={!loading} />
          <View style={styles.divider} />
          <Field label="Preferred hospital" value={preferredHospital} onChange={setPreferredHospital} placeholder="e.g. Hospital Batu Pahat" autoCapitalize="words" editable={!loading} />
        </View>

        {/* ── Notes ── */}
        <SectionLabel title="Notes for responders" />
        <View style={styles.card}>
          <TextInput
            style={[styles.input, styles.textarea]}
            value={emergencyMedicalNotes}
            onChangeText={handleNotesChange}
            placeholder={placeholder("Anything critical responders should know…")}
            placeholderTextColor={P.textTertiary}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            editable={!loading}
          />
          <Text
            style={[
              styles.counter,
              emergencyMedicalNotes.length >= MAX_NOTES_CHARS
                ? { color: P.red }
                : emergencyMedicalNotes.length >= 220
                  ? { color: P.amber }
                  : null,
            ]}
          >
            {emergencyMedicalNotes.length} / {MAX_NOTES_CHARS}
          </Text>
        </View>
      </ScrollView>

      {/* Always-visible save */}
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <TouchableOpacity
          ref={tour.target("save")}
          style={[styles.saveBtn, (saving || loading) && { opacity: 0.6 }]}
          onPress={handleSave}
          disabled={saving || loading}
        >
          {saving ? <ActivityIndicator color={P.surface} /> : <Text style={styles.saveText}>Save Medical ID</Text>}
        </TouchableOpacity>
      </View>
      {tour.overlay}
    </View>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  keyboardType,
  autoCapitalize,
  editable,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  keyboardType?: "numeric" | "phone-pad";
  autoCapitalize?: "words";
  editable: boolean;
}) {
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={P.textTertiary}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        editable={editable}
      />
    </View>
  );
}

function BmiChart({ bmi }: { bmi: number }) {
  const range = BMI_MAX - BMI_MIN;
  const pct = Math.min(Math.max((bmi - BMI_MIN) / range, 0), 1) * 100;
  const { label, color } = getBmiCategory(bmi);

  return (
    <View>
      <View style={styles.bmiTopRow}>
        <View>
          <Text style={styles.label}>BMI</Text>
          <Text style={styles.bmiNumber}>{bmi.toFixed(1)}</Text>
        </View>
        <View style={[styles.bmiBadge, { backgroundColor: color + "1F" }]}>
          <Text style={[styles.bmiBadgeText, { color }]}>{label}</Text>
        </View>
      </View>

      <View style={styles.bmiBarWrap}>
        <View style={styles.bmiBar}>
          {BMI_ZONES.map((z) => (
            <View key={z.label} style={{ flex: (z.to - z.from) / range, height: 8, backgroundColor: z.color }} />
          ))}
        </View>
        <View pointerEvents="none" style={[styles.bmiIndicator, { left: `${pct}%` as any, borderColor: color }]} />
      </View>

      <View style={styles.bmiZoneRow}>
        {BMI_ZONES.map((z) => (
          <View key={z.label} style={{ flex: (z.to - z.from) / range, alignItems: "center" }}>
            <Text style={styles.bmiZoneLabel}>{z.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: P.background },
  grow: { flex: 1 },
  row: { flexDirection: "row", gap: 12 },
  disabled: { opacity: 0.4 },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 24 },

  card: {
    backgroundColor: P.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: P.border,
    padding: 14,
    gap: 12,
  },
  cardList: { padding: 0, gap: 0, overflow: "hidden" },
  divider: { height: 1, backgroundColor: P.border },

  label: { fontSize: 13, fontWeight: "600", color: P.textSecondary, marginBottom: 6 },
  input: {
    backgroundColor: P.background,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    color: P.ink,
  },
  textarea: { minHeight: 96 },
  counter: { fontSize: 12, textAlign: "right", color: P.textTertiary, marginTop: -4 },

  // Blood type
  bloodGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  bloodChip: {
    width: "22.5%",
    flexGrow: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: P.border,
    backgroundColor: P.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  bloodChipSelected: { backgroundColor: P.ink, borderColor: P.ink },
  bloodText: { fontSize: 16, fontWeight: "700", color: P.ink },
  bloodTextSelected: { color: P.surface },

  // Directives
  toggleRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  toggleBorder: { borderTopWidth: 1, borderTopColor: P.border },
  iconTile: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: P.background,
    alignItems: "center",
    justifyContent: "center",
  },
  toggleTitle: { fontSize: 15, fontWeight: "600", color: P.ink },
  toggleSub: { fontSize: 13, color: P.textSecondary, marginTop: 1 },

  // Save
  footer: {
    backgroundColor: P.surface,
    borderTopWidth: 1,
    borderTopColor: P.border,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  saveBtn: {
    backgroundColor: P.ink,
    borderRadius: 14,
    height: 50,
    alignItems: "center",
    justifyContent: "center",
  },
  saveText: { color: P.surface, fontSize: 16, fontWeight: "700" },

  // BMI
  bmiTopRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  bmiNumber: { fontSize: 28, fontWeight: "800", color: P.ink, marginTop: -2 },
  bmiBadge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999 },
  bmiBadgeText: { fontSize: 13, fontWeight: "700" },
  bmiBarWrap: { height: 20, justifyContent: "center", marginBottom: 6 },
  bmiBar: { flexDirection: "row", height: 8, borderRadius: 4, overflow: "hidden" },
  bmiIndicator: {
    position: "absolute",
    top: 0,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: P.surface,
    borderWidth: 3,
    transform: [{ translateX: -10 }],
  },
  bmiZoneRow: { flexDirection: "row" },
  bmiZoneLabel: { fontSize: 11, fontWeight: "600", color: P.textTertiary },
});
