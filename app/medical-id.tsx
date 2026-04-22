import { api } from "@/convex/_generated/api";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useMutation, useQuery } from "convex/react";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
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

export default function MedicalIdScreen() {
  const router = useRouter();
  const profile = useQuery(api.medicalProfile.getMedicalProfile);
  const upsert = useMutation(api.medicalProfile.upsertMedicalProfile);

  const [bloodType, setBloodType] = useState("");
  const [allergy, setAllergy] = useState("");
  const [medicalCondition, setMedicalCondition] = useState("");
  const [currentMedications, setCurrentMedications] = useState("");
  const [emergencyMedicalNotes, setEmergencyMedicalNotes] = useState("");
  const [bloodTypeModalVisible, setBloodTypeModalVisible] = useState(false);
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
      });
      Alert.alert("Saved", "Medical ID updated successfully.");
    } catch {
      Alert.alert("Error", "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const loading = profile === undefined;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <StatusBar style="light" backgroundColor={RED} />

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
        {/* Clinical Data */}
        <Text style={styles.sectionTitle}>Clinical Data</Text>

        <View style={styles.card}>
          <Text style={styles.fieldLabel}>Blood Type <Text style={styles.required}>*</Text></Text>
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
          <Text style={styles.fieldLabel}>Known Allergy</Text>
          <TextInput
            style={styles.input}
            value={allergy}
            onChangeText={setAllergy}
            placeholder={loading ? "Loading..." : "Enter allergy (optional)"}
            placeholderTextColor="rgba(3,2,2,0.3)"
            editable={!loading}
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.fieldLabel}>Medical Condition</Text>
          <TextInput
            style={styles.input}
            value={medicalCondition}
            onChangeText={setMedicalCondition}
            placeholder={loading ? "Loading..." : "Enter medical condition (optional)"}
            placeholderTextColor="rgba(3,2,2,0.3)"
            editable={!loading}
          />
        </View>

        {/* Medication & Treatment */}
        <Text style={styles.sectionTitle}>Medication &amp; Treatment</Text>

        <View style={styles.card}>
          <Text style={styles.fieldLabel}>Current Medications</Text>
          <TextInput
            style={styles.input}
            value={currentMedications}
            onChangeText={setCurrentMedications}
            placeholder={loading ? "Loading..." : "Enter current medication (optional)"}
            placeholderTextColor="rgba(3,2,2,0.3)"
            editable={!loading}
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.fieldLabel}>Emergency Medical Notes</Text>
          <TextInput
            style={[styles.input, styles.textarea]}
            value={emergencyMedicalNotes}
            onChangeText={handleNotesChange}
            placeholder={loading ? "Loading..." : "Enter medical notes (optional)"}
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

  sectionTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: DARK,
    marginBottom: 12,
    marginTop: 8,
  },

  card: {
    backgroundColor: "#fff",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 8,
  },
  fieldLabel: { fontSize: 13, color: DARK, fontWeight: "200", marginBottom: 6 },
  required: { color: RED },

  dropdown: {
    backgroundColor: "#d5d5d5",
    borderRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    alignSelf: "flex-start",
    minWidth: 160,
  },
  dropdownText: { fontSize: 13, color: DARK },
  placeholder: { color: DARK },

  input: {
    borderWidth: 1,
    borderColor: "#c4c2c2",
    borderRadius: 7,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
    color: DARK,
  },
  textarea: { height: 90, textAlignVertical: "top" },
  wordCount: { fontSize: 12, textAlign: "right", marginTop: 4, color: "rgba(3,2,2,0.4)" },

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
});
