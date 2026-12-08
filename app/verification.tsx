import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useMutation, useQuery } from "convex/react";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ScreenHeader } from "@/components/screen-header";
import { SectionLabel } from "@/components/settings-list";
import { api } from "@/convex/_generated/api";
import { CERT_LABELS, type CertType } from "@/convex/certLabels";
import { Palette as P } from "@/constants/theme";
import { userMessage } from "@/utils/errors";

const TYPES: CertType[] = ["first_aid", "nurse_paramedic", "doctor", "other"];

function formatDay(ms: number) {
  return new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export default function VerificationScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const mine = useQuery(api.certifications.getMine);
  const generateUploadUrl = useMutation(api.certifications.generateUploadUrl);
  const submit = useMutation(api.certifications.submit);

  const [formOpen, setFormOpen] = useState(false);
  const [type, setType] = useState<CertType | null>(null);
  const [issuer, setIssuer] = useState("");
  const [certNumber, setCertNumber] = useState("");
  const [expiresAt, setExpiresAt] = useState<Date | null>(null);
  const [pickingDate, setPickingDate] = useState(false);
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [saving, setSaving] = useState(false);

  const latest = mine?.latest ?? null;
  // Show the form straight away when there's nothing waiting for review and no badge yet
  const showForm = formOpen || (mine !== undefined && !mine.verifiedType && latest?.status !== "pending");
  const canSubmit = type && issuer.trim() && certNumber.trim() && expiresAt && photo && !saving;

  async function pickPhoto(source: "camera" | "library") {
    const permission = source === "camera"
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Permission needed", `Allow ${source === "camera" ? "camera" : "photo"} access in your phone's Settings to add your certificate.`);
      return;
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.7 };
    const result = source === "camera"
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
    if (!result.canceled) setPhoto(result.assets[0]);
  }

  async function handleSubmit() {
    if (!canSubmit) return;
    setSaving(true);
    try {
      const uploadUrl = await generateUploadUrl();
      const blob = await (await fetch(photo.uri)).blob();
      const res = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": photo.mimeType ?? "image/jpeg" },
        body: blob,
      });
      if (!res.ok) throw new Error("Upload failed.");
      const { storageId } = await res.json();
      await submit({ type, issuer, certNumber, expiresAt: expiresAt.getTime(), fileId: storageId });
      setFormOpen(false);
      setType(null); setIssuer(""); setCertNumber(""); setExpiresAt(null); setPhoto(null);
      Alert.alert("Sent for review", "The ResQMe admin will check your certificate. You'll get a notification with the result.");
    } catch (err) {
      Alert.alert("Could not send", userMessage(err, "Please check your connection and try again."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <ScreenHeader title="Verified responder" subtitle="Show victims you're trained" onBack={() => router.back()} />

      {mine === undefined ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={P.ink} />
      ) : (
        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 24 }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {/* Current badge */}
          {mine.verifiedType && (
            <View style={[styles.status, { backgroundColor: P.greenTint }]}>
              <Ionicons name="shield-checkmark" size={22} color={P.green} />
              <View style={styles.grow}>
                <Text style={[styles.statusTitle, { color: P.green }]}>Verified · {CERT_LABELS[mine.verifiedType]}</Text>
                <Text style={styles.statusText}>
                  Victims see this badge when you accept their SOS. Valid until {formatDay(mine.verifiedUntil!)}.
                </Text>
              </View>
            </View>
          )}

          {/* Latest request, when it needs the user's attention */}
          {latest?.status === "pending" && (
            <View style={[styles.status, { backgroundColor: P.amberTint }]}>
              <Ionicons name="time" size={22} color={P.amber} />
              <View style={styles.grow}>
                <Text style={[styles.statusTitle, { color: P.amber }]}>Waiting for admin review</Text>
                <Text style={styles.statusText}>
                  {CERT_LABELS[latest.type]} · {latest.issuer} · sent {formatDay(latest.submittedAt)}
                </Text>
              </View>
            </View>
          )}
          {(latest?.status === "rejected" || latest?.status === "revoked") && (
            <View style={[styles.status, { backgroundColor: P.redTint }]}>
              <Ionicons name="close-circle" size={22} color={P.red} />
              <View style={styles.grow}>
                <Text style={[styles.statusTitle, { color: P.red }]}>
                  {latest.status === "rejected" ? "Certificate not approved" : "Badge removed by the admin"}
                </Text>
                {latest.rejectReason && <Text style={styles.statusText}>Reason: {latest.rejectReason}</Text>}
              </View>
            </View>
          )}
          {latest?.status === "approved" && !mine.verifiedType && (
            <View style={[styles.status, { backgroundColor: P.amberTint }]}>
              <Ionicons name="alert-circle" size={22} color={P.amber} />
              <View style={styles.grow}>
                <Text style={[styles.statusTitle, { color: P.amber }]}>Certificate expired</Text>
                <Text style={styles.statusText}>It expired on {formatDay(latest.expiresAt)}. Upload your renewed certificate.</Text>
              </View>
            </View>
          )}

          {showForm ? (
            <>
              <SectionLabel title="Certificate type" />
              <View style={styles.typeGrid}>
                {TYPES.map((t) => {
                  const selected = type === t;
                  return (
                    <TouchableOpacity
                      key={t}
                      style={[styles.typeChip, selected && styles.typeChipSelected]}
                      onPress={() => setType(t)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                    >
                      <Text style={[styles.typeText, selected && styles.typeTextSelected]}>{CERT_LABELS[t]}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <SectionLabel title="Details" />
              <View style={styles.card}>
                <View>
                  <Text style={styles.label}>Issued by</Text>
                  <TextInput
                    style={styles.input}
                    value={issuer}
                    onChangeText={setIssuer}
                    placeholder="e.g. St John Ambulance, MMC"
                    placeholderTextColor={P.textTertiary}
                    maxLength={100}
                  />
                </View>
                <View>
                  <Text style={styles.label}>Certificate / registration number</Text>
                  <TextInput
                    style={styles.input}
                    value={certNumber}
                    onChangeText={setCertNumber}
                    // Admins look doctors up on the MMC register by full registration number (not the APC number)
                    placeholder={type === "doctor" ? "MMC full registration no. (not APC no.)" : "As printed on the certificate"}
                    placeholderTextColor={P.textTertiary}
                    autoCapitalize="characters"
                    maxLength={60}
                  />
                </View>
                <View>
                  <Text style={styles.label}>Expiry date</Text>
                  <TouchableOpacity style={styles.input} onPress={() => setPickingDate(!pickingDate)} accessibilityRole="button">
                    <Text style={{ fontSize: 15, color: expiresAt ? P.ink : P.textTertiary }}>
                      {expiresAt ? formatDay(expiresAt.getTime()) : "Select date"}
                    </Text>
                  </TouchableOpacity>
                  {pickingDate && (
                    <DateTimePicker
                      value={expiresAt ?? new Date()}
                      mode="date"
                      display={Platform.OS === "ios" ? "inline" : "default"}
                      themeVariant="light"
                      minimumDate={new Date()}
                      onValueChange={(_event, date) => {
                        setExpiresAt(date);
                        // Android shows a dialog that closes once a date is picked
                        if (Platform.OS === "android") setPickingDate(false);
                      }}
                      onDismiss={() => setPickingDate(false)}
                      style={Platform.OS === "ios" ? { width: "100%" } : undefined}
                    />
                  )}
                </View>
              </View>

              <SectionLabel title="Photo of the certificate" />
              <View style={styles.card}>
                {photo && <Image source={{ uri: photo.uri }} style={styles.preview} resizeMode="contain" accessibilityLabel="Certificate photo" />}
                <View style={styles.row}>
                  <TouchableOpacity style={styles.photoBtn} onPress={() => pickPhoto("camera")}>
                    <Ionicons name="camera-outline" size={18} color={P.ink} />
                    <Text style={styles.photoBtnText}>Take photo</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.photoBtn} onPress={() => pickPhoto("library")}>
                    <Ionicons name="image-outline" size={18} color={P.ink} />
                    <Text style={styles.photoBtnText}>Gallery</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.hint}>Make sure your name, the number and the expiry date are readable.</Text>
              </View>

              <View style={styles.note}>
                <Ionicons name="lock-closed-outline" size={16} color={P.textSecondary} />
                <Text style={styles.noteText}>
                  Only the ResQMe admin sees your certificate. Victims only see the badge.
                </Text>
              </View>

              <TouchableOpacity
                style={[styles.submitBtn, !canSubmit && styles.disabled]}
                onPress={handleSubmit}
                disabled={!canSubmit}
                accessibilityRole="button"
              >
                {saving ? <ActivityIndicator color={P.surface} /> : <Text style={styles.submitText}>Send for review</Text>}
              </TouchableOpacity>
            </>
          ) : (
            <TouchableOpacity style={styles.secondaryBtn} onPress={() => setFormOpen(true)} accessibilityRole="button">
              <Text style={styles.secondaryText}>
                {latest?.status === "pending" ? "Replace this request" : "Upload a new certificate"}
              </Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: P.background },
  grow: { flex: 1 },
  row: { flexDirection: "row", gap: 10 },
  disabled: { opacity: 0.4 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 16 },

  status: { flexDirection: "row", gap: 12, borderRadius: 16, padding: 14, marginBottom: 12 },
  statusTitle: { fontSize: 15, fontWeight: "700" },
  statusText: { fontSize: 13, color: P.ink, marginTop: 2, lineHeight: 18 },

  typeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  typeChip: {
    width: "48%",
    flexGrow: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: P.border,
    backgroundColor: P.surface,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  typeChipSelected: { backgroundColor: P.ink, borderColor: P.ink },
  typeText: { fontSize: 14, fontWeight: "600", color: P.ink, textAlign: "center" },
  typeTextSelected: { color: P.surface },

  card: {
    backgroundColor: P.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: P.border,
    padding: 14,
    gap: 12,
  },
  label: { fontSize: 13, fontWeight: "600", color: P.textSecondary, marginBottom: 6 },
  input: {
    backgroundColor: P.background,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    color: P.ink,
  },
  preview: { width: "100%", height: 200, borderRadius: 12, backgroundColor: P.background },
  photoBtn: {
    flex: 1,
    flexDirection: "row",
    gap: 6,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: P.border,
    alignItems: "center",
    justifyContent: "center",
  },
  photoBtnText: { fontSize: 14, fontWeight: "600", color: P.ink },
  hint: { fontSize: 12, color: P.textTertiary },

  note: { flexDirection: "row", gap: 8, marginTop: 16, alignItems: "center" },
  noteText: { flex: 1, fontSize: 13, color: P.textSecondary },

  submitBtn: {
    backgroundColor: P.ink,
    borderRadius: 14,
    height: 54,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 16,
  },
  submitText: { color: P.surface, fontSize: 16, fontWeight: "700" },
  secondaryBtn: {
    borderRadius: 14,
    height: 50,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: P.border,
    backgroundColor: P.surface,
  },
  secondaryText: { color: P.ink, fontSize: 15, fontWeight: "600" },
});
