import { useAuth, useUser } from "@clerk/clerk-expo";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useMutation, useQuery } from "convex/react";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { StatusBar } from "expo-status-bar";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { ScreenHeader } from "@/components/screen-header";
import { TourButton, useTour } from "@/components/tour";
import { SectionLabel, SettingsGroup, SettingsRow } from "@/components/settings-list";
import { VerifiedBadge } from "@/components/verified-badge";
import { RESPONDER_TERMS_VERSION } from "@/convex/responderTerms";
import { Palette as P } from "@/constants/theme";
import { api } from "@/convex/_generated/api";
import { useProfileCompletion } from "@/hooks/use-profile-completion";
import { userMessage } from "@/utils/errors";

const GENDERS = ["Male", "Female"];

const ETHNICITIES = [
  "Malay",
  "Chinese",
  "Indian",
  "Indigenous Sabah",
  "Indigenous Sarawak",
  "Others",
];

const COUNTRIES = [
  "Malaysia",
  "Afghanistan",
  "Albania",
  "Algeria",
  "Argentina",
  "Australia",
  "Austria",
  "Bangladesh",
  "Belgium",
  "Bolivia",
  "Brazil",
  "Brunei",
  "Cambodia",
  "Canada",
  "Chile",
  "China",
  "Colombia",
  "Croatia",
  "Czech Republic",
  "Denmark",
  "Egypt",
  "Ethiopia",
  "Finland",
  "France",
  "Germany",
  "Ghana",
  "Greece",
  "Hong Kong",
  "Hungary",
  "India",
  "Indonesia",
  "Iran",
  "Iraq",
  "Ireland",
  "Israel",
  "Italy",
  "Japan",
  "Jordan",
  "Kazakhstan",
  "Kenya",
  "Kuwait",
  "Laos",
  "Lebanon",
  "Libya",
  "Luxembourg",
  "Mexico",
  "Morocco",
  "Myanmar",
  "Netherlands",
  "New Zealand",
  "Nigeria",
  "Norway",
  "Pakistan",
  "Palestine",
  "Peru",
  "Philippines",
  "Poland",
  "Portugal",
  "Qatar",
  "Romania",
  "Russia",
  "Saudi Arabia",
  "Singapore",
  "South Africa",
  "South Korea",
  "Spain",
  "Sri Lanka",
  "Sweden",
  "Switzerland",
  "Taiwan",
  "Tanzania",
  "Thailand",
  "Turkey",
  "Uganda",
  "Ukraine",
  "United Arab Emirates",
  "United Kingdom",
  "United States",
  "Venezuela",
  "Vietnam",
  "Yemen",
  "Zimbabwe",
];

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "Not set";
  const [y, m, d] = iso.split("-").map(Number);
  const months = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  return `${String(d).padStart(2, "0")} ${months[m - 1]} ${y}`;
}

function strValue(loading: boolean, value: string | null | undefined, formatter?: (v: string) => string): string {
  if (loading) return "…";
  if (!value) return "Not set";
  return formatter ? formatter(value) : value;
}

/** A tappable field in the Edit profile sheet that opens an inline picker. */
function PickerField({
  label,
  value,
  placeholder,
  open,
  onPress,
  children,
}: {
  label: string;
  value: string;
  placeholder: string;
  open: boolean;
  onPress: () => void;
  children?: React.ReactNode;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TouchableOpacity style={styles.fieldBox} onPress={onPress} activeOpacity={0.7}>
        <Text style={[styles.fieldText, !value && styles.fieldPlaceholder]}>{value || placeholder}</Text>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={16} color={P.textTertiary} />
      </TouchableOpacity>
      {open ? children : null}
    </View>
  );
}

function OptionList({ options, selected, onSelect }: { options: string[]; selected: string; onSelect: (v: string) => void }) {
  return (
    <View style={styles.dropdown}>
      {options.map((o) => (
        <TouchableOpacity key={o} style={styles.dropdownRow} onPress={() => onSelect(o)}>
          <Text style={[styles.dropdownText, selected === o && styles.dropdownTextSelected]}>{o}</Text>
          {selected === o && <Ionicons name="checkmark" size={16} color={P.ink} />}
        </TouchableOpacity>
      ))}
    </View>
  );
}

export default function AccountScreen() {
  const router = useRouter();
  const { signOut } = useAuth();
  const { user } = useUser();

  const convexUser = useQuery(api.users.getCurrentUser);
  const userProfile = useQuery(api.users.getProfile);
  const verification = useQuery(api.certifications.getMine);
  const isLoading = convexUser === undefined || userProfile === undefined;
  const completion = useProfileCompletion();
  const updateProfile = useMutation(api.users.updateProfile);
  const setAvailability = useMutation(api.users.setAvailability);

  // ── Profile picture: stored by Clerk; the link is copied to Convex for responders ──
  const saveImageUrl = useMutation(api.users.setProfileImage);
  const [photoBusy, setPhotoBusy] = useState(false);

  async function savePhoto(file: string | null) {
    if (!user) return;
    setPhotoBusy(true);
    try {
      await user.setProfileImage({ file });
      const updated = await user.reload();
      await saveImageUrl({ imageUrl: updated.hasImage ? updated.imageUrl : undefined });
    } catch (err) {
      Alert.alert("Could not update photo", userMessage(err, "Please check your connection and try again."));
    } finally {
      setPhotoBusy(false);
    }
  }

  async function pickPhoto(source: "camera" | "library") {
    const permission = source === "camera"
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        "Permission needed",
        source === "camera"
          ? "Allow camera access in your phone's Settings to take a profile picture."
          : "Allow photo access in your phone's Settings to choose a profile picture.",
      );
      return;
    }
    // Square crop, compressed, so the upload stays small
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
      base64: true,
    };
    const result = source === "camera"
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
    const asset = result.canceled ? null : result.assets[0];
    if (asset?.base64) await savePhoto(`data:${asset.mimeType ?? "image/jpeg"};base64,${asset.base64}`);
  }

  function changePhoto() {
    Alert.alert(
      "Profile picture",
      "Responders who accept your SOS will see this photo to help recognise you.",
      [
        { text: "Take photo", onPress: () => pickPhoto("camera") },
        { text: "Choose from gallery", onPress: () => pickPhoto("library") },
        user?.hasImage
          ? { text: "Remove photo", style: "destructive", onPress: () => savePhoto(null) }
          : { text: "Cancel", style: "cancel" },
      ],
      { cancelable: true },
    );
  }

  async function handleLogOut() {
    await SecureStore.deleteItemAsync("rememberMe");
    await signOut();
    router.replace("/login");
  }

  // ── Edit profile sheet ──────────────────────────────────────────────────
  const [pickerField, setPickerField] = useState<string | null>(null);
  const [editInfoVisible, setEditInfoVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftPhone, setDraftPhone] = useState("");
  const [draftDOB, setDraftDOB] = useState(new Date());
  const [draftDOBStr, setDraftDOBStr] = useState("");
  const [draftGender, setDraftGender] = useState("");
  const [draftEthnicity, setDraftEthnicity] = useState("");
  const [draftCitizenship, setDraftCitizenship] = useState("");
  const [draftAddress, setDraftAddress] = useState("");
  const [citizenshipSearch, setCitizenshipSearch] = useState("");

  function openEditInfo() {
    setDraftName(convexUser?.name ?? "");
    setDraftPhone(userProfile?.phoneNumber ?? "");
    const stored = userProfile?.dateOfBirth;
    if (stored) {
      const [y, m, d] = stored.split("-").map(Number);
      setDraftDOB(new Date(y, m - 1, d));
      setDraftDOBStr(stored);
    } else {
      const def = new Date();
      def.setFullYear(def.getFullYear() - 18);
      setDraftDOB(def);
      setDraftDOBStr("");
    }
    setDraftGender(userProfile?.gender ?? "");
    setDraftEthnicity(userProfile?.ethnicity ?? "");
    setDraftCitizenship(userProfile?.citizenship ?? "");
    setDraftAddress(userProfile?.address ?? "");
    setCitizenshipSearch("");
    setPickerField(null);
    setEditInfoVisible(true);
  }

  function closeEditInfo() {
    Keyboard.dismiss();
    setPickerField(null);
    setEditInfoVisible(false);
  }

  async function saveAllFields() {
    Keyboard.dismiss();
    setSaving(true);
    try {
      await updateProfile({
        name: draftName.trim() || undefined,
        phoneNumber: draftPhone.trim() || undefined,
        dateOfBirth: draftDOBStr || undefined,
        gender: draftGender || undefined,
        ethnicity: draftEthnicity || undefined,
        citizenship: draftCitizenship || undefined,
        address: draftAddress.trim() || undefined,
      });
      setEditInfoVisible(false);
    } catch (err) {
      Alert.alert("Could not save", userMessage(err, "Please check your connection and try again."));
    } finally {
      setSaving(false);
    }
  }

  function togglePicker(field: string) {
    if (field === "citizenship") setCitizenshipSearch("");
    setPickerField(pickerField === field ? null : field);
  }

  const displayName = convexUser?.name ?? user?.fullName ?? "";
  const initials =
    displayName
      .split(" ")
      .filter(Boolean)
      .map((w) => w[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?";
  const email = user?.primaryEmailAddress?.emailAddress ?? "";
  const profileComplete = completion?.missing.length === 0;

  const tour = useTour([
    { key: "profile", title: "Your profile", text: "Tap your photo to change it. Responders see this photo so they can find you." },
    { key: "lock", title: "Unlock SOS", text: "SOS works once every detail is filled in. Tap here to finish your profile." },
    { key: "safety", title: "Safety", text: "Turn on Responder duty to help people near you (18+). Medical ID tells responders your blood type, allergies and more." },
    { key: "details", title: "Personal details", text: "Your name, phone, date of birth and address. Tap any row to edit." },
    { key: "settings", title: "Settings", text: "Fall detection, SOS countdown, App Lock and other options." },
  ]);

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <ScreenHeader
        title="Account"
        right={
          <>
            <TourButton onPress={tour.start} />
            <TouchableOpacity ref={tour.target("settings")} style={styles.iconBtn} onPress={() => router.push("/settings" as never)} accessibilityLabel="Settings">
              <Ionicons name="settings-outline" size={22} color={P.ink} />
            </TouchableOpacity>
          </>
        }
      />

      <ScrollView
        {...tour.scrollProps}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── Profile ── */}
        <View ref={tour.target("profile")} collapsable={false} style={styles.profileCard}>
          <TouchableOpacity
            style={styles.avatar}
            onPress={changePhoto}
            disabled={isLoading || photoBusy}
            activeOpacity={0.8}
            accessibilityLabel="Change profile picture"
          >
            {isLoading || photoBusy ? (
              <ActivityIndicator color={P.surface} />
            ) : user?.hasImage ? (
              <Image source={{ uri: user.imageUrl }} style={styles.avatarImage} />
            ) : (
              <Text style={styles.avatarText}>{initials}</Text>
            )}
            <View style={styles.avatarBadge}>
              <Ionicons name="camera" size={12} color={P.surface} />
            </View>
          </TouchableOpacity>
          <View style={styles.grow}>
            <Text style={styles.profileName} numberOfLines={1}>
              {isLoading ? "Loading…" : displayName || "No name set"}
            </Text>
            <Text style={styles.profileEmail} numberOfLines={1}>{email}</Text>
            {profileComplete && (
              <View style={styles.readyPill}>
                <Ionicons name="shield-checkmark" size={12} color={P.green} />
                <Text style={styles.readyText}>SOS ready</Text>
              </View>
            )}
            {!!verification?.credentials.length && (
              <View style={{ marginTop: 6 }}>
                <VerifiedBadge types={verification.credentials.map((c) => c.type)} />
              </View>
            )}
          </View>
          <TouchableOpacity style={styles.editBtn} onPress={openEditInfo} disabled={isLoading}>
            <Text style={styles.editBtnText}>Edit</Text>
          </TouchableOpacity>
        </View>

        {/* SOS is locked until every account detail is filled */}
        {completion && completion.missing.length > 0 && (
          <TouchableOpacity ref={tour.target("lock")} style={styles.lockCard} onPress={openEditInfo} activeOpacity={0.8}>
            <View style={styles.lockHeader}>
              <Ionicons name="lock-closed" size={16} color={P.red} />
              <Text style={styles.lockTitle}>Complete your profile to unlock SOS</Text>
              <Text style={styles.lockCount}>{completion.done}/{completion.total}</Text>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${(completion.done / completion.total) * 100}%` }]} />
            </View>
            <Text style={styles.lockMissing} numberOfLines={2}>Missing: {completion.missing.join(", ")}</Text>
          </TouchableOpacity>
        )}

        {/* ── Safety ── */}
        <SectionLabel title="Safety" />
        <View ref={tour.target("safety")} collapsable={false}>
        <SettingsGroup>
          <SettingsRow
            icon="shield-checkmark-outline"
            label="Responder duty"
            toggle={{
              value: convexUser?.isAvailable ?? false,
              onChange: (v) => {
                // First time (or after the wording changed): accept the responder terms first
                if (v && (convexUser?.responderAckVersion ?? 0) < RESPONDER_TERMS_VERSION) {
                  router.push("/responder-terms" as never);
                  return;
                }
                setAvailability({ isAvailable: v }).catch((err) =>
                  Alert.alert("Could not update duty", userMessage(err, "Please check your connection and try again.")),
                );
              },
            }}
          />
          <SettingsRow icon="medkit-outline" label="Medical ID" onPress={() => router.push("/medical-id")} />
          <SettingsRow
            icon="ribbon-outline"
            label="Verified responder"
            value={
              verification?.credentials.length ? "Verified"
              : verification?.requests.some((r) => r.status === "pending") ? "In review"
              : "Get verified"
            }
            onPress={() => router.push("/verification" as never)}
          />
        </SettingsGroup>
        </View>

        {/* ── Personal details ── */}
        <SectionLabel title="Personal details" action="Edit" onAction={openEditInfo} />
        <View ref={tour.target("details")} collapsable={false}>
        <SettingsGroup>
          <SettingsRow icon="person-outline" label="Name" value={strValue(isLoading, convexUser?.name)} onPress={openEditInfo} />
          <SettingsRow icon="call-outline" label="Phone" value={strValue(isLoading, userProfile?.phoneNumber)} onPress={openEditInfo} />
          <SettingsRow icon="calendar-outline" label="Date of birth" value={strValue(isLoading, userProfile?.dateOfBirth, formatDate)} onPress={openEditInfo} />
          <SettingsRow icon="male-female-outline" label="Gender" value={strValue(isLoading, userProfile?.gender)} onPress={openEditInfo} />
          <SettingsRow icon="earth-outline" label="Ethnicity" value={strValue(isLoading, userProfile?.ethnicity)} onPress={openEditInfo} />
          <SettingsRow icon="flag-outline" label="Citizenship" value={strValue(isLoading, userProfile?.citizenship)} onPress={openEditInfo} />
          <SettingsRow icon="location-outline" label="Address" value={strValue(isLoading, userProfile?.address)} onPress={openEditInfo} />
        </SettingsGroup>
        </View>

        {/* ── App ── */}
        <SectionLabel title="App" />
        <SettingsGroup>
          <SettingsRow icon="settings-outline" label="Settings" onPress={() => router.push("/settings" as never)} />
          <SettingsRow icon="help-circle-outline" label="Help & Support" onPress={() => router.push("/faq")} />
          <SettingsRow icon="document-text-outline" label="Terms of Service" onPress={() => router.push("/terms")} />
        </SettingsGroup>

        <View style={styles.logoutWrap}>
          <SettingsGroup>
            <SettingsRow icon="log-out-outline" label="Log out" tone="danger" onPress={handleLogOut} />
          </SettingsGroup>
        </View>
      </ScrollView>

      {/* ── Edit profile sheet ── */}
      <Modal visible={editInfoVisible} transparent animationType="slide" onRequestClose={closeEditInfo}>
        <KeyboardAvoidingView style={styles.sheetOverlay} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <Pressable style={styles.sheetBackdrop} onPress={closeEditInfo} />
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <TouchableOpacity onPress={closeEditInfo} style={styles.iconBtn} accessibilityLabel="Close">
                <Ionicons name="close" size={22} color={P.ink} />
              </TouchableOpacity>
              <Text style={styles.sheetTitle}>Edit profile</Text>
              <TouchableOpacity onPress={saveAllFields} disabled={saving} style={styles.saveWrap}>
                <Text style={styles.saveText}>{saving ? "Saving…" : "Save"}</Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.sheetBody}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Name</Text>
                <TextInput
                  style={styles.input}
                  value={draftName}
                  onChangeText={setDraftName}
                  placeholder="Enter your name"
                  placeholderTextColor={P.textTertiary}
                  autoCapitalize="words"
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Phone</Text>
                <TextInput
                  style={styles.input}
                  value={draftPhone}
                  onChangeText={setDraftPhone}
                  placeholder="012-345 6789"
                  placeholderTextColor={P.textTertiary}
                  keyboardType="phone-pad"
                />
              </View>

              <PickerField
                label="Date of birth"
                value={draftDOBStr ? formatDate(draftDOBStr) : ""}
                placeholder="Select date"
                open={pickerField === "dateOfBirth"}
                onPress={() => togglePicker("dateOfBirth")}
              >
                <DateTimePicker
                  value={draftDOB}
                  mode="date"
                  display={Platform.OS === "ios" ? "inline" : "default"}
                  themeVariant="light"
                  onValueChange={(_event, date) => {
                    setDraftDOB(date);
                    const y = date.getFullYear();
                    const mo = String(date.getMonth() + 1).padStart(2, "0");
                    const d = String(date.getDate()).padStart(2, "0");
                    setDraftDOBStr(`${y}-${mo}-${d}`);
                    // Android shows a dialog that closes once a date is picked
                    if (Platform.OS === "android") setPickerField(null);
                  }}
                  onDismiss={() => setPickerField(null)}
                  maximumDate={new Date()}
                  style={Platform.OS === "ios" ? { width: "100%" } : undefined}
                />
              </PickerField>

              <PickerField
                label="Gender"
                value={draftGender}
                placeholder="Select gender"
                open={pickerField === "gender"}
                onPress={() => togglePicker("gender")}
              >
                <OptionList
                  options={GENDERS}
                  selected={draftGender}
                  onSelect={(g) => { setDraftGender(g); setPickerField(null); }}
                />
              </PickerField>

              <PickerField
                label="Ethnicity"
                value={draftEthnicity}
                placeholder="Select ethnicity"
                open={pickerField === "ethnicity"}
                onPress={() => togglePicker("ethnicity")}
              >
                <OptionList
                  options={ETHNICITIES}
                  selected={draftEthnicity}
                  onSelect={(e) => { setDraftEthnicity(e); setPickerField(null); }}
                />
              </PickerField>

              <PickerField
                label="Citizenship"
                value={draftCitizenship}
                placeholder="Select citizenship"
                open={pickerField === "citizenship"}
                onPress={() => togglePicker("citizenship")}
              >
                <View style={styles.dropdown}>
                  <TextInput
                    style={styles.dropdownSearch}
                    placeholder="Search country…"
                    placeholderTextColor={P.textTertiary}
                    value={citizenshipSearch}
                    onChangeText={setCitizenshipSearch}
                    autoCorrect={false}
                  />
                  <ScrollView nestedScrollEnabled style={{ maxHeight: 200 }}>
                    {COUNTRIES.filter((c) => c.toLowerCase().includes(citizenshipSearch.toLowerCase())).map((c) => (
                      <TouchableOpacity
                        key={c}
                        style={styles.dropdownRow}
                        onPress={() => {
                          setDraftCitizenship(c);
                          setCitizenshipSearch("");
                          setPickerField(null);
                        }}
                      >
                        <Text style={[styles.dropdownText, draftCitizenship === c && styles.dropdownTextSelected]}>{c}</Text>
                        {draftCitizenship === c && <Ionicons name="checkmark" size={16} color={P.ink} />}
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              </PickerField>

              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Address</Text>
                <TextInput
                  style={[styles.input, styles.inputMultiline]}
                  value={draftAddress}
                  onChangeText={setDraftAddress}
                  placeholder="Enter your address"
                  placeholderTextColor={P.textTertiary}
                  multiline
                  numberOfLines={3}
                />
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      {tour.overlay}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: P.background },
  grow: { flex: 1 },
  iconBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  scrollContent: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 110 },

  // Profile card
  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: P.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: P.border,
    padding: 16,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: P.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImage: { width: 64, height: 64, borderRadius: 32 },
  avatarText: { color: P.surface, fontSize: 22, fontWeight: "700" },
  avatarBadge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: P.ink,
    borderWidth: 2,
    borderColor: P.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  profileName: { fontSize: 18, fontWeight: "700", color: P.ink },
  profileEmail: { fontSize: 13, color: P.textSecondary, marginTop: 2 },
  readyPill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    backgroundColor: P.greenTint,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginTop: 8,
  },
  readyText: { fontSize: 12, fontWeight: "600", color: P.green },
  editBtn: {
    borderWidth: 1,
    borderColor: P.border,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  editBtnText: { fontSize: 13, fontWeight: "600", color: P.ink },

  // SOS locked card
  lockCard: {
    backgroundColor: P.redTint,
    borderRadius: 16,
    padding: 14,
    marginTop: 12,
    gap: 8,
  },
  lockHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  lockTitle: { flex: 1, fontSize: 14, fontWeight: "700", color: P.ink },
  lockCount: { fontSize: 13, fontWeight: "600", color: P.textSecondary },
  track: { height: 6, borderRadius: 3, backgroundColor: P.surface, overflow: "hidden" },
  fill: { height: 6, borderRadius: 3, backgroundColor: P.red },
  lockMissing: { fontSize: 13, color: P.textSecondary },

  logoutWrap: { marginTop: 24 },

  // Edit profile sheet
  sheetOverlay: { flex: 1, justifyContent: "flex-end" },
  sheetBackdrop: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(27,31,36,0.4)" },
  sheet: {
    backgroundColor: P.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: "92%",
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: P.border,
  },
  sheetTitle: { flex: 1, textAlign: "center", fontSize: 17, fontWeight: "700", color: P.ink },
  saveWrap: { minWidth: 64, alignItems: "center" },
  saveText: { fontSize: 16, fontWeight: "700", color: P.ink },
  sheetBody: { paddingHorizontal: 16, paddingBottom: 32 },

  field: { marginTop: 16 },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: P.textTertiary,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    marginBottom: 6,
  },
  input: {
    backgroundColor: P.background,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: P.ink,
  },
  inputMultiline: { minHeight: 84, textAlignVertical: "top" },
  fieldBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: P.background,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  fieldText: { flex: 1, fontSize: 15, color: P.ink },
  fieldPlaceholder: { color: P.textTertiary },

  dropdown: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: P.border,
    borderRadius: 12,
    overflow: "hidden",
  },
  dropdownSearch: {
    borderBottomWidth: 1,
    borderBottomColor: P.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: P.ink,
  },
  dropdownRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  dropdownText: { fontSize: 15, color: P.ink },
  dropdownTextSelected: { fontWeight: "700" },
});
