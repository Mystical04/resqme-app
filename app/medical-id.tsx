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
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const RED = "#DE2B2B";
const CREAM = "#FFEDED";
const DARK = "#070707";

const BLOOD_TYPES = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const MAX_NOTES_CHARS = 250;

const BMI_MIN = 10;
const BMI_MAX = 40;
const BMI_ZONES = [
  { label: "Under",  from: 10,   to: 18.5, color: "#5B9BD5" },
  { label: "Normal", from: 18.5, to: 25,   color: "#2BB56F" },
  { label: "Over",   from: 25,   to: 30,   color: "#F5A623" },
  { label: "Obese",  from: 30,   to: 40,   color: RED       },
];

function getBmiCategory(bmi: number) {
  if (bmi < 18.5) return { label: "Underweight", color: "#5B9BD5" };
  if (bmi < 25)   return { label: "Normal",       color: "#2BB56F" };
  if (bmi < 30)   return { label: "Overweight",   color: "#F5A623" };
  return                  { label: "Obese",        color: RED       };
}

export default function MedicalIdScreen() {
  const router = useRouter();
  // Falls back to the copy kept on the phone, so the Medical ID opens without signal
  const profile = useCachedQuery("medicalProfile", api.medicalProfile.getMedicalProfile);
  const upsert = useMutation(api.medicalProfile.upsertMedicalProfile);

  // Clinical
  const [bloodType, setBloodType] = useState("");
  const [allergy, setAllergy] = useState("");
  const [medicalCondition, setMedicalCondition] = useState("");
  const [currentMedications, setCurrentMedications] = useState("");
  const [emergencyMedicalNotes, setEmergencyMedicalNotes] = useState("");
  const [bloodTypeModalVisible, setBloodTypeModalVisible] = useState(false);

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
    if (text.length > MAX_NOTES_CHARS) {
      setEmergencyMedicalNotes(text.slice(0, MAX_NOTES_CHARS));
    } else {
      setEmergencyMedicalNotes(text);
    }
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
      Alert.alert("Saved", "Medical ID updated successfully.");
    } catch {
      Alert.alert("Error", "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const loading = profile === undefined;

  const h = parseFloat(height);
  const w = parseFloat(weight);
  const bmi = !isNaN(h) && !isNaN(w) && h > 0 && w > 0
    ? w / Math.pow(h / 100, 2)
    : null;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <StatusBar style="light" />

      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Medical ID</Text>
        <View style={styles.headerBtn} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── Clinical Data ── */}
        <SectionHeader icon="flask-outline" title="Clinical Data" />

        <View style={styles.card}>
          <FieldLabel text="Blood Type" required />
          <TouchableOpacity
            style={styles.dropdown}
            onPress={() => !loading && setBloodTypeModalVisible(true)}
            disabled={loading}
          >
            <Text style={[styles.dropdownText, !bloodType && styles.placeholder]}>
              {loading ? "Loading..." : bloodType || "Choose Blood Type"}
            </Text>
            <Ionicons name="chevron-down" size={16} color={DARK} />
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <FieldLabel text="Known Allergy" />
          <TextInput
            style={styles.input}
            value={allergy}
            onChangeText={setAllergy}
            placeholder={loading ? "Loading..." : "e.g. Penicillin, Peanuts"}
            placeholderTextColor="rgba(3,2,2,0.3)"
            editable={!loading}
          />
        </View>

        <View style={styles.card}>
          <FieldLabel text="Medical Condition" />
          <TextInput
            style={styles.input}
            value={medicalCondition}
            onChangeText={setMedicalCondition}
            placeholder={loading ? "Loading..." : "e.g. Asthma, Diabetes Type 2"}
            placeholderTextColor="rgba(3,2,2,0.3)"
            editable={!loading}
          />
        </View>

        {/* ── Physical Stats ── */}
        <SectionHeader icon="body-outline" title="Physical Stats" />

        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.halfField}>
              <FieldLabel text="Height (cm)" />
              <TextInput
                style={styles.input}
                value={height}
                onChangeText={setHeight}
                placeholder="e.g. 170"
                placeholderTextColor="rgba(3,2,2,0.3)"
                keyboardType="numeric"
                editable={!loading}
              />
            </View>
            <View style={styles.halfField}>
              <FieldLabel text="Weight (kg)" />
              <TextInput
                style={styles.input}
                value={weight}
                onChangeText={setWeight}
                placeholder="e.g. 65"
                placeholderTextColor="rgba(3,2,2,0.3)"
                keyboardType="numeric"
                editable={!loading}
              />
            </View>
          </View>

          {bmi !== null && (
            <>
              <View style={[styles.divider, { marginVertical: 8 }]} />
              <BmiChart bmi={bmi} />
            </>
          )}
        </View>

        {/* ── Medication & Treatment ── */}
        <SectionHeader icon="medkit-outline" title="Medication & Treatment" />

        <View style={styles.card}>
          <FieldLabel text="Current Medications" />
          <TextInput
            style={styles.input}
            value={currentMedications}
            onChangeText={setCurrentMedications}
            placeholder={loading ? "Loading..." : "e.g. Metformin 500mg, Ventolin"}
            placeholderTextColor="rgba(3,2,2,0.3)"
            editable={!loading}
          />
        </View>

        <View style={styles.card}>
          <FieldLabel text="Emergency Medical Notes" />
          <TextInput
            style={[styles.input, styles.textarea]}
            value={emergencyMedicalNotes}
            onChangeText={handleNotesChange}
            placeholder={loading ? "Loading..." : "Any critical info for emergency responders…"}
            placeholderTextColor="rgba(3,2,2,0.3)"
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            editable={!loading}
          />
          <Text style={[
            styles.wordCount,
            emergencyMedicalNotes.length >= MAX_NOTES_CHARS
              ? { color: RED }
              : emergencyMedicalNotes.length >= 220
              ? { color: "#E5A000" }
              : null,
          ]}>
            {emergencyMedicalNotes.length} / {MAX_NOTES_CHARS}
          </Text>
        </View>

        {/* ── Emergency Directives ── */}
        <SectionHeader icon="alert-circle-outline" title="Emergency Directives" />

        <View style={styles.card}>
          <DirectiveRow
            icon="heart-outline"
            iconBg="#E5543A"
            title="Organ Donor"
            description="I consent to organ donation in case of death"
            value={organDonor}
            onChange={setOrganDonor}
            disabled={loading}
          />
          <View style={styles.divider} />
          <DirectiveRow
            icon="ban-outline"
            iconBg="#555"
            title="Do Not Resuscitate (DNR)"
            description="Do not attempt CPR or life-sustaining treatment"
            value={doNotResuscitate}
            onChange={(v) => {
              if (v) {
                Alert.alert(
                  "Enable DNR",
                  "This instructs emergency responders NOT to perform CPR or life-sustaining measures. Are you sure?",
                  [
                    { text: "Cancel", style: "cancel" },
                    { text: "Enable", style: "destructive", onPress: () => setDoNotResuscitate(true) },
                  ]
                );
              } else {
                setDoNotResuscitate(false);
              }
            }}
            disabled={loading}
            danger={doNotResuscitate}
          />
        </View>

        {/* ── Medical Care ── */}
        <SectionHeader icon="person-outline" title="Medical Care" />

        <View style={styles.card}>
          <FieldLabel text="Primary Doctor / Physician" />
          <TextInput
            style={styles.input}
            value={primaryDoctorName}
            onChangeText={setPrimaryDoctorName}
            placeholder="Doctor's full name"
            placeholderTextColor="rgba(3,2,2,0.3)"
            autoCapitalize="words"
            editable={!loading}
          />
        </View>

        <View style={styles.card}>
          <FieldLabel text="Doctor's Phone Number" />
          <TextInput
            style={styles.input}
            value={primaryDoctorPhone}
            onChangeText={setPrimaryDoctorPhone}
            placeholder="e.g. +60 12-345 6789"
            placeholderTextColor="rgba(3,2,2,0.3)"
            keyboardType="phone-pad"
            editable={!loading}
          />
        </View>

        <View style={styles.card}>
          <FieldLabel text="Preferred Hospital" />
          <TextInput
            style={styles.input}
            value={preferredHospital}
            onChangeText={setPreferredHospital}
            placeholder="e.g. Hospital Batu Pahat"
            placeholderTextColor="rgba(3,2,2,0.3)"
            autoCapitalize="words"
            editable={!loading}
          />
        </View>

        <TouchableOpacity
          style={[styles.saveBtn, (saving || loading) && { opacity: 0.6 }]}
          onPress={handleSave}
          disabled={saving || loading}
        >
          {saving
            ? <ActivityIndicator color="#fff" />
            : <Text style={styles.saveBtnText}>Save Medical ID</Text>
          }
        </TouchableOpacity>

        <View style={{ height: 24 }} />
      </ScrollView>

      {/* Blood type picker */}
      <Modal
        visible={bloodTypeModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setBloodTypeModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setBloodTypeModalVisible(false)}>
                <Ionicons name="close" size={22} color={DARK} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>Blood Type</Text>
              <View style={{ width: 22 }} />
            </View>
            <FlatList
              data={BLOOD_TYPES}
              keyExtractor={(item) => item}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.optionRow, item === bloodType && styles.optionRowSelected]}
                  onPress={() => { setBloodType(item); setBloodTypeModalVisible(false); }}
                >
                  <Text style={[styles.optionText, item === bloodType && styles.optionTextSelected]}>
                    {item}
                  </Text>
                  {item === bloodType && <Ionicons name="checkmark" size={18} color={RED} />}
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function SectionHeader({ icon, title }: { icon: React.ComponentProps<typeof Ionicons>["name"]; title: string }) {
  return (
    <View style={styles.sectionHeader}>
      <Ionicons name={icon} size={16} color={RED} />
      <Text style={styles.sectionTitle}>{title}</Text>
    </View>
  );
}

function FieldLabel({ text, required }: { text: string; required?: boolean }) {
  return (
    <Text style={styles.fieldLabel}>
      {text}{required ? <Text style={styles.required}> *</Text> : null}
    </Text>
  );
}

function DirectiveRow({
  icon, iconBg, title, description, value, onChange, disabled, danger,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  iconBg: string;
  title: string;
  description: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <View style={[styles.directiveRow, disabled && { opacity: 0.4 }]}>
      <View style={[styles.directiveIcon, { backgroundColor: iconBg }]}>
        <Ionicons name={icon} size={16} color="#fff" />
      </View>
      <View style={styles.directiveContent}>
        <Text style={[styles.directiveTitle, danger && { color: RED }]}>{title}</Text>
        <Text style={styles.directiveDesc}>{description}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: "#d5d5d5", true: danger ? RED : "#2BB56F" }}
        thumbColor="#fff"
        disabled={disabled}
      />
    </View>
  );
}

function BmiChart({ bmi }: { bmi: number }) {
  const range = BMI_MAX - BMI_MIN;
  const pct = Math.min(Math.max((bmi - BMI_MIN) / range, 0), 1) * 100;
  const { label, color } = getBmiCategory(bmi);

  return (
    <View style={styles.bmiWrap}>
      <View style={styles.bmiTopRow}>
        <View>
          <Text style={styles.bmiSmallLabel}>BMI Index</Text>
          <Text style={styles.bmiNumber}>{bmi.toFixed(1)}</Text>
        </View>
        <View style={[styles.bmiCategoryBadge, { backgroundColor: color + "22" }]}>
          <Text style={[styles.bmiCategoryText, { color }]}>{label}</Text>
        </View>
      </View>

      <View style={styles.bmiBarWrap}>
        <View style={styles.bmiBar}>
          {BMI_ZONES.map((z, i) => (
            <View
              key={z.label}
              style={{
                flex: (z.to - z.from) / range,
                height: 14,
                backgroundColor: z.color,
                borderTopLeftRadius:     i === 0                    ? 7 : 0,
                borderBottomLeftRadius:  i === 0                    ? 7 : 0,
                borderTopRightRadius:    i === BMI_ZONES.length - 1 ? 7 : 0,
                borderBottomRightRadius: i === BMI_ZONES.length - 1 ? 7 : 0,
              }}
            />
          ))}
        </View>
        <View
          pointerEvents="none"
          style={[styles.bmiIndicator, { left: `${pct}%` as any, borderColor: color }]}
        />
      </View>

      <View style={styles.bmiZoneRow}>
        {BMI_ZONES.map((z) => (
          <View key={z.label} style={{ flex: (z.to - z.from) / range, alignItems: "center" }}>
            <Text style={[styles.bmiZoneLabel, { color: z.color }]}>{z.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: RED },

  header: {
    backgroundColor: RED,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerBtn: { width: 36, alignItems: "center" },
  headerTitle: { color: "#fff", fontSize: 18, fontWeight: "bold" },

  scroll: { flex: 1, backgroundColor: CREAM },
  scrollContent: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 16 },

  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 20,
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: DARK,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },

  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  fieldLabel: { fontSize: 12, color: "#888", fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 8 },
  required: { color: RED },

  row: { flexDirection: "row", gap: 12 },
  halfField: { flex: 1 },

  dropdown: {
    backgroundColor: "#f0f0f0",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    alignSelf: "flex-start",
    minWidth: 160,
  },
  dropdownText: { fontSize: 14, color: DARK, fontWeight: "600" },
  placeholder: { color: "rgba(3,2,2,0.4)", fontWeight: "400" },

  input: {
    borderWidth: 1,
    borderColor: "#e0e0e0",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: DARK,
    backgroundColor: "#fafafa",
  },
  textarea: { height: 90, textAlignVertical: "top" },
  wordCount: { fontSize: 12, textAlign: "right", marginTop: 4, color: "rgba(3,2,2,0.4)" },

  divider: { height: StyleSheet.hairlineWidth, backgroundColor: "#eee", marginVertical: 2 },

  directiveRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
  },
  directiveIcon: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
    flexShrink: 0,
  },
  directiveContent: { flex: 1 },
  directiveTitle: { fontSize: 14, fontWeight: "600", color: DARK },
  directiveDesc: { fontSize: 11, color: "#888", marginTop: 1 },

  saveBtn: {
    backgroundColor: RED,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 16,
  },
  saveBtnText: { color: "#fff", fontSize: 15, fontWeight: "600" },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: "60%",
    paddingBottom: 24,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  modalTitle: { fontSize: 16, fontWeight: "bold", color: DARK },

  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  optionRowSelected: { backgroundColor: "#fff5f5" },
  optionText: { fontSize: 14, color: DARK },
  optionTextSelected: { color: RED, fontWeight: "600" },

  bmiWrap: { paddingTop: 4 },
  bmiTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  bmiSmallLabel: {
    fontSize: 11,
    color: "#888",
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  bmiNumber: { fontSize: 30, fontWeight: "800", color: DARK, marginTop: 2 },
  bmiCategoryBadge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  bmiCategoryText: { fontSize: 13, fontWeight: "700" },
  bmiBarWrap: {
    position: "relative",
    height: 24,
    justifyContent: "center",
    marginBottom: 8,
  },
  bmiBar: { flexDirection: "row", height: 14, borderRadius: 7, overflow: "hidden" },
  bmiIndicator: {
    position: "absolute",
    top: 0,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#fff",
    borderWidth: 3,
    transform: [{ translateX: -12 }],
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 3,
  },
  bmiZoneRow: { flexDirection: "row", marginTop: 2 },
  bmiZoneLabel: { fontSize: 10, fontWeight: "600", textAlign: "center" },
});
