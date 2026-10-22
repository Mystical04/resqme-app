import { useFallDetection } from "@/context/fall-detection-context";
import { useFallTimer } from "@/context/fall-timer-context";
import { useSosTimer, type TimerOption } from "@/context/sos-timer-context";
import { api } from "@/convex/_generated/api";
import { useCachedQuery } from "@/hooks/use-cached-query";
import { useProfileCompletion } from "@/hooks/use-profile-completion";
import { Notifications } from "@/utils/notifications";
import { disableFastSos, enableFastSos, isFastSosEnabled } from "@/utils/fast-sos-contacts";
import { useAuth, useUser } from "@clerk/clerk-expo";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useMutation, useQuery } from "convex/react";
import * as Contacts from "expo-contacts";
import { useRouter } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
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
const GREEN = "#2BB56F";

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

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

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

function strValue(
  loading: boolean,
  value: string | null | undefined,
  formatter?: (v: string) => string,
): string {
  if (loading) return "…";
  if (!value) return "Not set";
  return formatter ? formatter(value) : value;
}

function SelectModal({
  visible,
  title,
  options,
  selected,
  searchable,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  options: string[];
  selected: string;
  searchable?: boolean;
  onSelect: (val: string) => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState("");
  const filtered = searchable
    ? options.filter((o) => o.toLowerCase().includes(search.toLowerCase()))
    : options;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color={DARK} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>{title}</Text>
            <View style={{ width: 22 }} />
          </View>

          {searchable && (
            <TextInput
              style={styles.searchInput}
              placeholder="Search country…"
              placeholderTextColor="#aaa"
              value={search}
              onChangeText={setSearch}
            />
          )}

          <FlatList
            data={filtered}
            keyExtractor={(item) => item}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[
                  styles.optionRow,
                  item === selected && styles.optionRowSelected,
                ]}
                onPress={() => {
                  onSelect(item);
                  setSearch("");
                }}
              >
                <Text
                  style={[
                    styles.optionText,
                    item === selected && styles.optionTextSelected,
                  ]}
                >
                  {item}
                </Text>
                {item === selected && (
                  <Ionicons name="checkmark" size={18} color={RED} />
                )}
              </TouchableOpacity>
            )}
          />
        </View>
      </View>
    </Modal>
  );
}

function SectionLabel({ title }: { title: string }) {
  return <Text style={styles.sectionLabel}>{title}</Text>;
}

function SettingsRow({
  icon,
  iconBg,
  label,
  description,
  value,
  toggle,
  onPress,
  disabled,
  isLast,
}: {
  icon: IoniconName;
  iconBg: string;
  label: string;
  description?: string;
  value?: string;
  toggle?: { value: boolean; onChange: (v: boolean) => void };
  onPress?: () => void;
  disabled?: boolean;
  isLast?: boolean;
}) {
  const inner = (
    <View style={[styles.settingsRow, disabled && { opacity: 0.4 }]}>
      <View style={[styles.iconWrap, { backgroundColor: iconBg }]}>
        <Ionicons name={icon} size={17} color="#fff" />
      </View>
      <View style={styles.rowContent}>
        <Text style={styles.rowLabel}>{label}</Text>
        {description && <Text style={styles.rowDesc}>{description}</Text>}
      </View>
      {value !== undefined && (
        <Text style={styles.rowValue} numberOfLines={1}>
          {value}
        </Text>
      )}
      {toggle ? (
        <Switch
          value={toggle.value}
          onValueChange={toggle.onChange}
          trackColor={{ false: "#d5d5d5", true: RED }}
          thumbColor="#fff"
          disabled={disabled}
        />
      ) : onPress ? (
        <Ionicons name="chevron-forward" size={16} color="#bbb" />
      ) : null}
    </View>
  );

  return (
    <>
      {onPress ? (
        <TouchableOpacity
          onPress={onPress}
          disabled={disabled}
          activeOpacity={0.7}
        >
          {inner}
        </TouchableOpacity>
      ) : (
        inner
      )}
      {!isLast && <View style={styles.rowDivider} />}
    </>
  );
}

const TIMER_OPTIONS = ["10 seconds", "20 seconds", "30 seconds"];
const LABEL_TO_SECONDS: Record<string, TimerOption> = {
  "10 seconds": 10,
  "20 seconds": 20,
  "30 seconds": 30,
};
const SECONDS_TO_LABEL: Record<number, string> = {
  10: "10 seconds",
  20: "20 seconds",
  30: "30 seconds",
};

export default function AccountScreen() {
  const convexUser = useQuery(api.users.getCurrentUser);
  const userProfile = useQuery(api.users.getProfile);
  const isLoading = convexUser === undefined || userProfile === undefined;
  const completion = useProfileCompletion();
  const updateProfile = useMutation(api.users.updateProfile);
  const setAvailability = useMutation(api.users.setAvailability);
  const { sosTimer, setSosTimer } = useSosTimer();
  const { fallTimer, setFallTimer } = useFallTimer();
  const {
    appNotificationsEnabled,
    setAppNotificationsEnabled,
    isFallDetectionEnabled,
    setIsFallDetectionEnabled,
  } = useFallDetection();
  const { signOut, userId } = useAuth();
  const { user } = useUser();

  // Fast SOS contacts: emergency numbers kept on this phone for the login page's Fast SOS
  const emergencyContacts = useCachedQuery("emergencyContacts", api.emergencyContacts.list);
  const [fastSos, setFastSos] = useState(false);
  useEffect(() => {
    if (userId) isFastSosEnabled(userId).then(setFastSos);
  }, [userId]);

  function toggleFastSos(value: boolean) {
    if (!userId) return;
    if (!value) {
      disableFastSos().then(() => setFastSos(false));
      return;
    }
    const numbers = (emergencyContacts ?? []).map((c) => c.phoneNumber);
    if (numbers.length === 0) {
      Alert.alert("No emergency contacts", "Add emergency contacts first, then turn this on.");
      return;
    }
    Alert.alert(
      "Allow Fast SOS to text your contacts?",
      "Your emergency contacts' phone numbers will be kept encrypted on this phone, even after you sign out, " +
        "so Fast SOS on the login page can text them your location.\n\n" +
        "Only the numbers are kept, and anyone holding your phone could see them in the SMS screen. " +
        "They are removed when you turn this off or another account signs in on this phone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Turn on",
          onPress: () =>
            enableFastSos(userId, numbers)
              .then(() => setFastSos(true))
              .catch(() => Alert.alert("Could not turn on", "Please try again.")),
        },
      ],
    );
  }
  const router = useRouter();

  async function handleLogOut() {
    await SecureStore.deleteItemAsync("rememberMe");
    await signOut();
    router.replace("/login");
  }

  const [contacts, setContacts] = useState(false);

  async function handleContactsToggle(value: boolean) {
    if (value) {
      const { granted } = await Contacts.requestPermissionsAsync();
      if (granted) {
        setContacts(true);
      } else {
        Alert.alert(
          "Permission Required",
          "Contacts access is blocked. Please enable it in your device Settings.",
          [{ text: "OK" }],
        );
      }
    } else {
      setContacts(false);
    }
  }

  const [pickerField, setPickerField] = useState<string | null>(null);

  useEffect(() => {
    Contacts.getPermissionsAsync().then(({ granted }) => {
      setContacts(granted);
    });
  }, []);

  const [totpModalVisible, setTotpModalVisible] = useState(false);
  const [totpSecret, setTotpSecret] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [totpLoading, setTotpLoading] = useState(false);
  const [totpError, setTotpError] = useState("");

  async function handle2FAToggle(value: boolean) {
    if (!value) {
      Alert.alert(
        "Disable Two-Factor Authentication",
        "Your account will be less secure without 2FA. Are you sure?",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Disable",
            style: "destructive",
            onPress: async () => {
              try {
                await user?.disableTOTP();
              } catch {
                Alert.alert(
                  "Error",
                  "Could not disable 2FA. Please try again.",
                );
              }
            },
          },
        ],
      );
    } else {
      try {
        const totp = await user?.createTOTP();
        setTotpSecret(totp?.secret ?? "");
        setTotpCode("");
        setTotpError("");
        setTotpModalVisible(true);
      } catch (e) {
        console.error("createTOTP error:", e);
        Alert.alert("Error", "Could not start 2FA setup. Please try again.");
      }
    }
  }

  async function handleVerifyTOTP() {
    if (totpCode.length !== 6) {
      setTotpError("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setTotpLoading(true);
    setTotpError("");
    try {
      await user?.verifyTOTP({ code: totpCode });
      setTotpModalVisible(false);
    } catch {
      setTotpError("Invalid code. Please try again.");
    } finally {
      setTotpLoading(false);
    }
  }

  async function handleNotificationToggle(value: boolean) {
    if (value && Notifications) {
      const { granted } = await Notifications.requestPermissionsAsync();
      if (granted) {
        setAppNotificationsEnabled(true);
      } else {
        Alert.alert(
          "Permission Required",
          "Notifications are blocked. Please enable them in your device Settings to receive fall detection alerts.",
          [{ text: "OK" }],
        );
      }
    } else {
      setAppNotificationsEnabled(value);
    }
  }

  // Edit info modal state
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
    } catch {
      Alert.alert("Error", "Failed to save. Please try again.");
    } finally {
      setSaving(false);
    }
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

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <StatusBar style="light" />

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerBtn} />
        <Text style={styles.headerTitle}>Account</Text>
        <TouchableOpacity style={styles.headerBtn}>
          <Ionicons name="notifications" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Profile Card */}
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            {isLoading ? (
              <ActivityIndicator color="#fff" />
            ) : user?.imageUrl ? (
              <Image
                source={{ uri: user.imageUrl }}
                style={styles.avatarImage}
              />
            ) : (
              <Text style={styles.avatarText}>{initials}</Text>
            )}
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.profileName} numberOfLines={1}>
              {isLoading ? "Loading…" : displayName || "No name set"}
            </Text>
            <Text style={styles.profileEmail} numberOfLines={1}>
              {email}
            </Text>
            <View style={styles.verifiedBadge}>
              <Ionicons name="checkmark-circle" size={13} color="#07D000" />
              <Text style={styles.verifiedText}>Verified</Text>
            </View>
            <TouchableOpacity
              onPress={openEditInfo}
              style={styles.editInfoBtn}
              disabled={isLoading}
            >
              <Ionicons name="pencil-outline" size={12} color={RED} />
              <Text style={styles.editInfoText}>Edit info</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Profile completion — SOS is locked until every account detail is filled */}
        {completion && (
          <TouchableOpacity
            style={styles.completionCard}
            onPress={openEditInfo}
            disabled={isLoading || completion.missing.length === 0}
            activeOpacity={0.8}
          >
            <View style={styles.completionHeader}>
              <Ionicons
                name={completion.missing.length ? "lock-closed" : "shield-checkmark"}
                size={16}
                color={completion.missing.length ? RED : GREEN}
              />
              <Text style={styles.completionTitle}>
                {completion.missing.length ? "Complete your profile" : "Profile complete"}
              </Text>
              <Text style={styles.completionCount}>
                {Math.round((completion.done / completion.total) * 100)}%
              </Text>
            </View>
            <View style={styles.completionTrack}>
              <View
                style={[
                  styles.completionFill,
                  {
                    width: `${(completion.done / completion.total) * 100}%`,
                    backgroundColor: completion.missing.length ? RED : GREEN,
                  },
                ]}
              />
            </View>
            <Text style={styles.completionText}>
              {completion.missing.length
                ? `SOS is locked until responders have your details. Missing: ${completion.missing.join(", ")}.`
                : "Responders will get your details in an emergency. SOS is ready."}
            </Text>
            {completion.missing.length > 0 && (
              <Text style={styles.editInfoText}>Complete now ›</Text>
            )}
          </TouchableOpacity>
        )}

        {/* Account */}
        <SectionLabel title="Account" />
        <View style={styles.group}>
          <SettingsRow
            icon="person-outline"
            iconBg="#344CB7"
            label="Display Name"
            value={strValue(isLoading, convexUser?.name)}
          />
          <SettingsRow
            icon="call-outline"
            iconBg="#2BB56F"
            label="Phone Number"
            value={strValue(isLoading, userProfile?.phoneNumber)}
          />
          <SettingsRow
            icon="flag-outline"
            iconBg="#1A7FC1"
            label="Citizenship"
            value={strValue(isLoading, userProfile?.citizenship)}
          />
          <SettingsRow
            icon="calendar-outline"
            iconBg="#7B4FD8"
            label="Date of Birth"
            value={strValue(isLoading, userProfile?.dateOfBirth, formatDate)}
          />
          <SettingsRow
            icon="male-female-outline"
            iconBg="#17A2A2"
            label="Gender"
            value={strValue(isLoading, userProfile?.gender)}
          />
          <SettingsRow
            icon="earth-outline"
            iconBg="#E06C1A"
            label="Ethnicity"
            value={strValue(isLoading, userProfile?.ethnicity)}
          />
          <SettingsRow
            icon="location-outline"
            iconBg="#2BB56F"
            label="Address"
            value={strValue(isLoading, userProfile?.address)}
            isLast
          />
        </View>

        {/* Emergency Settings */}
        <SectionLabel title="Emergency Settings" />
        <View style={styles.group}>
          <SettingsRow
            icon="shield-checkmark-outline"
            iconBg={RED}
            label="Responder Duty"
            description="Turn off to stop receiving help broadcasts"
            toggle={{
              value: convexUser?.isAvailable ?? false,
              onChange: (v) => {
                setAvailability({ isAvailable: v }).catch(() =>
                  Alert.alert("Could not update duty", "Please check your connection and try again."),
                );
              },
            }}
          />
          <SettingsRow
            icon="body-outline"
            iconBg="#E06C1A"
            label="Fall Detection"
            description="Detect falls via accelerometer"
            toggle={{
              value: isFallDetectionEnabled,
              onChange: setIsFallDetectionEnabled,
            }}
          />
          <SettingsRow
            icon="chatbubble-ellipses-outline"
            iconBg="#2BB56F"
            label="Fast SOS Contacts"
            description="Let Fast SOS on the login page text your emergency contacts"
            toggle={{ value: fastSos, onChange: toggleFastSos }}
          />
          <SettingsRow
            icon="timer-outline"
            iconBg={RED}
            label="SOS Timer"
            description="Countdown before broadcast"
            value={SECONDS_TO_LABEL[sosTimer]}
            onPress={() => setPickerField("emergencyTimer")}
          />
          <SettingsRow
            icon="stopwatch-outline"
            iconBg="#E06C1A"
            label="Fall Detection Timer"
            description="Countdown before broadcast"
            value={SECONDS_TO_LABEL[fallTimer]}
            onPress={() => setPickerField("fallTimer")}
            disabled={!isFallDetectionEnabled}
            isLast
          />
        </View>

        {/* Notifications & Permissions */}
        <SectionLabel title="Notifications & Permissions" />
        <View style={styles.group}>
          <SettingsRow
            icon="notifications-outline"
            iconBg="#1A7FC1"
            label="App Notifications"
            toggle={{
              value: appNotificationsEnabled,
              onChange: handleNotificationToggle,
            }}
          />
          <SettingsRow
            icon="people-outline"
            iconBg="#2BB56F"
            label="Contacts Access"
            toggle={{
              value: contacts,
              onChange: handleContactsToggle,
            }}
            isLast
          />
        </View>

        {/* Security */}
        <SectionLabel title="Security" />
        <View style={styles.group}>
          <SettingsRow
            icon="lock-closed-outline"
            iconBg={RED}
            label="Two-Factor Authentication"
            description={
              user?.twoFactorEnabled
                ? "TOTP authenticator enabled"
                : "Not enabled"
            }
            toggle={{
              value: user?.twoFactorEnabled ?? false,
              onChange: handle2FAToggle,
            }}
            isLast
          />
        </View>

        {/* Support */}
        <SectionLabel title="Support" />
        <View style={styles.group}>
          <SettingsRow
            icon="help-circle-outline"
            iconBg="#1A7FC1"
            label="FAQ"
            onPress={() => router.push("/faq")}
          />
          <SettingsRow
            icon="document-text-outline"
            iconBg="#888"
            label="Terms of Service"
            onPress={() => router.push("/terms")}
            isLast
          />
        </View>

        {/* Log Out */}
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogOut}>
          <Ionicons
            name="log-out-outline"
            size={18}
            color={RED}
            style={{ marginRight: 8 }}
          />
          <Text style={styles.logoutText}>Log Out</Text>
        </TouchableOpacity>

        <View style={{ height: 24 }} />
      </ScrollView>

      {/* Edit Info Modal */}
      <Modal
        visible={editInfoVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          Keyboard.dismiss();
          setPickerField(null);
          setEditInfoVisible(false);
        }}
      >
        <KeyboardAvoidingView
          style={styles.dateOverlay}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <Pressable
            style={styles.dateOverlayBackdrop}
            onPress={() => {
              Keyboard.dismiss();
              setPickerField(null);
              setEditInfoVisible(false);
            }}
          />
          <View style={[styles.modalCard, { maxHeight: "92%" }]}>
            <View style={styles.modalHeader}>
              <TouchableOpacity
                onPress={() => {
                  Keyboard.dismiss();
                  setPickerField(null);
                  setEditInfoVisible(false);
                }}
              >
                <Ionicons name="close" size={22} color={DARK} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>Edit Info</Text>
              <TouchableOpacity onPress={saveAllFields} disabled={saving}>
                <Text style={styles.doneText}>
                  {saving ? "Saving…" : "Save"}
                </Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: 24 }}
              showsVerticalScrollIndicator={false}
            >
              {/* Display Name */}
              <View style={styles.editFieldGroup}>
                <Text style={styles.editFieldLabel}>Display Name</Text>
                <TextInput
                  style={styles.editFieldInput}
                  value={draftName}
                  onChangeText={setDraftName}
                  placeholder="Enter your name"
                  placeholderTextColor="#aaa"
                  autoCapitalize="words"
                />
              </View>

              {/* Phone Number */}
              <View style={styles.editFieldGroup}>
                <Text style={styles.editFieldLabel}>Phone Number</Text>
                <TextInput
                  style={styles.editFieldInput}
                  value={draftPhone}
                  onChangeText={setDraftPhone}
                  placeholder="+60 12-345 6789"
                  placeholderTextColor="#aaa"
                  keyboardType="phone-pad"
                />
              </View>

              {/* Date of Birth */}
              <View style={styles.editFieldGroup}>
                <Text style={styles.editFieldLabel}>Date of Birth</Text>
                <TouchableOpacity
                  style={styles.editFieldRow}
                  onPress={() =>
                    setPickerField(
                      pickerField === "dateOfBirth" ? null : "dateOfBirth",
                    )
                  }
                >
                  <Text
                    style={{
                      fontSize: 14,
                      color: draftDOBStr ? DARK : "#aaa",
                      flex: 1,
                    }}
                  >
                    {draftDOBStr ? formatDate(draftDOBStr) : "Not set"}
                  </Text>
                  <Ionicons
                    name={
                      pickerField === "dateOfBirth"
                        ? "chevron-down"
                        : "chevron-forward"
                    }
                    size={16}
                    color="#bbb"
                  />
                </TouchableOpacity>
                {pickerField === "dateOfBirth" && (
                  <DateTimePicker
                    value={draftDOB}
                    mode="date"
                    display={Platform.OS === "ios" ? "inline" : "default"}
                    themeVariant="light"
                    onChange={(event, date) => {
                      if (Platform.OS === "android") {
                        if (event.type === "set" && date) {
                          setDraftDOB(date);
                          const y = date.getFullYear();
                          const mo = String(date.getMonth() + 1).padStart(
                            2,
                            "0",
                          );
                          const d = String(date.getDate()).padStart(2, "0");
                          setDraftDOBStr(`${y}-${mo}-${d}`);
                        }
                        setPickerField(null);
                      } else {
                        if (date) {
                          setDraftDOB(date);
                          const y = date.getFullYear();
                          const mo = String(date.getMonth() + 1).padStart(
                            2,
                            "0",
                          );
                          const d = String(date.getDate()).padStart(2, "0");
                          setDraftDOBStr(`${y}-${mo}-${d}`);
                        }
                      }
                    }}
                    maximumDate={new Date()}
                    style={
                      Platform.OS === "ios" ? { width: "100%" } : undefined
                    }
                  />
                )}
              </View>

              {/* Gender */}
              <View style={styles.editFieldGroup}>
                <Text style={styles.editFieldLabel}>Gender</Text>
                <TouchableOpacity
                  style={styles.editFieldRow}
                  onPress={() =>
                    setPickerField(pickerField === "gender" ? null : "gender")
                  }
                >
                  <Text
                    style={{
                      fontSize: 14,
                      color: draftGender ? DARK : "#aaa",
                      flex: 1,
                    }}
                  >
                    {draftGender || "Select gender"}
                  </Text>
                  <Ionicons
                    name={
                      pickerField === "gender"
                        ? "chevron-down"
                        : "chevron-forward"
                    }
                    size={16}
                    color="#bbb"
                  />
                </TouchableOpacity>
                {pickerField === "gender" && (
                  <View style={styles.inlineDropdown}>
                    {GENDERS.map((g) => (
                      <TouchableOpacity
                        key={g}
                        style={[
                          styles.inlineOption,
                          draftGender === g && styles.inlineOptionSelected,
                        ]}
                        onPress={() => {
                          setDraftGender(g);
                          setPickerField(null);
                        }}
                      >
                        <Text
                          style={[
                            styles.inlineOptionText,
                            draftGender === g &&
                              styles.inlineOptionTextSelected,
                          ]}
                        >
                          {g}
                        </Text>
                        {draftGender === g && (
                          <Ionicons name="checkmark" size={16} color={RED} />
                        )}
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>

              {/* Ethnicity */}
              <View style={styles.editFieldGroup}>
                <Text style={styles.editFieldLabel}>Ethnicity</Text>
                <TouchableOpacity
                  style={styles.editFieldRow}
                  onPress={() =>
                    setPickerField(
                      pickerField === "ethnicity" ? null : "ethnicity",
                    )
                  }
                >
                  <Text
                    style={{
                      fontSize: 14,
                      color: draftEthnicity ? DARK : "#aaa",
                      flex: 1,
                    }}
                  >
                    {draftEthnicity || "Select ethnicity"}
                  </Text>
                  <Ionicons
                    name={
                      pickerField === "ethnicity"
                        ? "chevron-down"
                        : "chevron-forward"
                    }
                    size={16}
                    color="#bbb"
                  />
                </TouchableOpacity>
                {pickerField === "ethnicity" && (
                  <View style={styles.inlineDropdown}>
                    {ETHNICITIES.map((e) => (
                      <TouchableOpacity
                        key={e}
                        style={[
                          styles.inlineOption,
                          draftEthnicity === e && styles.inlineOptionSelected,
                        ]}
                        onPress={() => {
                          setDraftEthnicity(e);
                          setPickerField(null);
                        }}
                      >
                        <Text
                          style={[
                            styles.inlineOptionText,
                            draftEthnicity === e &&
                              styles.inlineOptionTextSelected,
                          ]}
                        >
                          {e}
                        </Text>
                        {draftEthnicity === e && (
                          <Ionicons name="checkmark" size={16} color={RED} />
                        )}
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>

              {/* Citizenship */}
              <View style={styles.editFieldGroup}>
                <Text style={styles.editFieldLabel}>Citizenship</Text>
                <TouchableOpacity
                  style={styles.editFieldRow}
                  onPress={() => {
                    if (pickerField === "citizenship") {
                      setCitizenshipSearch("");
                      setPickerField(null);
                    } else {
                      setPickerField("citizenship");
                    }
                  }}
                >
                  <Text
                    style={{
                      fontSize: 14,
                      color: draftCitizenship ? DARK : "#aaa",
                      flex: 1,
                    }}
                  >
                    {draftCitizenship || "Select citizenship"}
                  </Text>
                  <Ionicons
                    name={
                      pickerField === "citizenship"
                        ? "chevron-down"
                        : "chevron-forward"
                    }
                    size={16}
                    color="#bbb"
                  />
                </TouchableOpacity>
                {pickerField === "citizenship" && (
                  <View style={styles.inlineDropdown}>
                    <TextInput
                      style={styles.inlineSearch}
                      placeholder="Search country…"
                      placeholderTextColor="#aaa"
                      value={citizenshipSearch}
                      onChangeText={setCitizenshipSearch}
                      autoCorrect={false}
                    />
                    <ScrollView nestedScrollEnabled style={{ maxHeight: 200 }}>
                      {COUNTRIES.filter((c) =>
                        c
                          .toLowerCase()
                          .includes(citizenshipSearch.toLowerCase()),
                      ).map((c) => (
                        <TouchableOpacity
                          key={c}
                          style={[
                            styles.inlineOption,
                            draftCitizenship === c &&
                              styles.inlineOptionSelected,
                          ]}
                          onPress={() => {
                            setDraftCitizenship(c);
                            setCitizenshipSearch("");
                            setPickerField(null);
                          }}
                        >
                          <Text
                            style={[
                              styles.inlineOptionText,
                              draftCitizenship === c &&
                                styles.inlineOptionTextSelected,
                            ]}
                          >
                            {c}
                          </Text>
                          {draftCitizenship === c && (
                            <Ionicons name="checkmark" size={16} color={RED} />
                          )}
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>
                )}
              </View>

              {/* Address */}
              <View style={styles.editFieldGroup}>
                <Text style={styles.editFieldLabel}>Address</Text>
                <TextInput
                  style={[
                    styles.editFieldInput,
                    { minHeight: 80, textAlignVertical: "top" },
                  ]}
                  value={draftAddress}
                  onChangeText={setDraftAddress}
                  placeholder="Enter your address"
                  placeholderTextColor="#aaa"
                  multiline
                  numberOfLines={3}
                />
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Emergency timer picker */}
      <SelectModal
        visible={pickerField === "emergencyTimer"}
        title="Set Emergency Timer"
        options={TIMER_OPTIONS}
        selected={SECONDS_TO_LABEL[sosTimer]}
        onSelect={(val) => {
          setSosTimer(LABEL_TO_SECONDS[val]);
          setPickerField(null);
        }}
        onClose={() => setPickerField(null)}
      />

      {/* Fall detection timer picker */}
      <SelectModal
        visible={pickerField === "fallTimer"}
        title="Set Fall Detection Timer"
        options={TIMER_OPTIONS}
        selected={SECONDS_TO_LABEL[fallTimer]}
        onSelect={(val) => {
          setFallTimer(LABEL_TO_SECONDS[val]);
          setPickerField(null);
        }}
        onClose={() => setPickerField(null)}
      />

      {/* TOTP setup modal */}
      <Modal
        visible={totpModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setTotpModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.dateOverlay}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <Pressable
            style={styles.dateOverlayBackdrop}
            onPress={() => setTotpModalVisible(false)}
          />
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setTotpModalVisible(false)}>
                <Ionicons name="close" size={22} color={DARK} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>Enable 2FA</Text>
              <TouchableOpacity
                onPress={handleVerifyTOTP}
                disabled={totpLoading}
              >
                <Text style={styles.doneText}>
                  {totpLoading ? "Verifying…" : "Verify"}
                </Text>
              </TouchableOpacity>
            </View>
            <View style={styles.totpContent}>
              <Text style={styles.totpInstruction}>
                1. Open your authenticator app (Google Authenticator, Authy,
                etc.)
              </Text>
              <Text style={styles.totpInstruction}>
                2. Add a new account → enter the key below manually.
              </Text>
              <View style={styles.totpSecretBox}>
                <Text style={styles.totpSecret} selectable>
                  {totpSecret}
                </Text>
              </View>
              <Text style={styles.totpInstruction}>
                3. Enter the 6-digit code shown in the app:
              </Text>
              <TextInput
                style={styles.addressInput}
                value={totpCode}
                onChangeText={(t) => {
                  setTotpCode(t.replace(/\D/g, ""));
                  setTotpError("");
                }}
                placeholder="000000"
                placeholderTextColor="#aaa"
                keyboardType="number-pad"
                maxLength={6}
                autoFocus
              />
              {totpError ? (
                <Text style={styles.totpError}>{totpError}</Text>
              ) : null}
            </View>
          </View>
        </KeyboardAvoidingView>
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
  scrollContent: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 100 },

  /* Profile card */
  profileCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
    marginBottom: 4,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: RED,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
    flexShrink: 0,
  },
  avatarImage: { width: 60, height: 60, borderRadius: 30 },
  avatarText: { color: "#fff", fontSize: 22, fontWeight: "bold" },
  profileInfo: { flex: 1 },
  profileName: {
    fontSize: 17,
    fontWeight: "700",
    color: DARK,
    marginBottom: 2,
  },
  profileEmail: { fontSize: 12, color: "#666", marginBottom: 4 },
  verifiedBadge: { flexDirection: "row", alignItems: "center", gap: 3 },
  verifiedText: { fontSize: 11, color: "#07D000", fontWeight: "600" },
  editInfoBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 8,
  },
  editInfoText: { fontSize: 13, color: RED, fontWeight: "600" },

  /* Profile completion */
  completionCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 16,
    marginTop: 12,
    gap: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  completionHeader: { flexDirection: "row", alignItems: "center", gap: 6 },
  completionTitle: { flex: 1, fontSize: 15, fontWeight: "700", color: DARK },
  completionCount: { fontSize: 13, fontWeight: "700", color: "#555" },
  completionTrack: { height: 8, borderRadius: 4, backgroundColor: CREAM, overflow: "hidden" },
  completionFill: { height: 8, borderRadius: 4 },
  completionText: { fontSize: 13, color: "#555", lineHeight: 18 },

  /* Section label */
  sectionLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#888",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginTop: 20,
    marginBottom: 6,
    paddingHorizontal: 2,
  },

  /* Settings group */
  group: {
    backgroundColor: "#fff",
    borderRadius: 12,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },

  /* Settings row */
  settingsRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: "#fff",
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
    flexShrink: 0,
  },
  rowContent: { flex: 1 },
  rowLabel: { fontSize: 14, color: DARK },
  rowDesc: { fontSize: 11, color: "#888", marginTop: 1 },
  rowValue: {
    fontSize: 13,
    color: "#888",
    maxWidth: 120,
    marginRight: 4,
    textAlign: "right",
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "#e0e0e0",
    marginLeft: 58,
  },

  /* Log out */
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 24,
    paddingVertical: 14,
    backgroundColor: "#fff",
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: RED,
  },
  logoutText: { fontSize: 14, fontWeight: "600", color: RED },

  /* Overlays */
  dateOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: "flex-end",
    zIndex: 100,
  },
  dateOverlayBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
  },

  /* Modals */
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: "70%",
    paddingBottom: 24,
  },
  dateCard: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 24,
    maxHeight: "85%",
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
  cancelText: { fontSize: 14, color: "#888" },
  doneText: { fontSize: 14, fontWeight: "bold", color: RED },

  searchInput: {
    marginHorizontal: 12,
    marginVertical: 8,
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: DARK,
  },

  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  optionRowSelected: { backgroundColor: "#fff5f5" },
  optionText: { fontSize: 14, color: DARK },
  optionTextSelected: { color: RED, fontWeight: "600" },

  totpContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    gap: 8,
  },
  totpInstruction: { fontSize: 13, color: DARK, lineHeight: 18 },
  totpSecretBox: {
    backgroundColor: "#f4f4f4",
    borderRadius: 8,
    padding: 12,
    alignItems: "center",
  },
  totpSecret: {
    fontSize: 15,
    fontWeight: "600",
    color: DARK,
    letterSpacing: 2,
  },
  totpError: { fontSize: 12, color: RED, marginTop: 4 },

  addressInput: {
    marginHorizontal: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: DARK,
    textAlignVertical: "top",
    minHeight: 90,
  },

  /* Edit info modal fields */
  editFieldGroup: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  editFieldLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#888",
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  editFieldInput: {
    borderWidth: 1,
    borderColor: "#e0e0e0",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
    color: DARK,
    backgroundColor: "#fafafa",
  },
  editFieldRow: {
    borderWidth: 1,
    borderColor: "#e0e0e0",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fafafa",
  },

  /* Inline dropdown */
  inlineDropdown: {
    marginTop: 4,
    borderWidth: 1,
    borderColor: "#e0e0e0",
    borderRadius: 10,
    backgroundColor: "#fff",
    overflow: "hidden",
  },
  inlineSearch: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#e0e0e0",
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: DARK,
  },
  inlineOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#f0f0f0",
  },
  inlineOptionSelected: { backgroundColor: "#fff5f5" },
  inlineOptionText: { fontSize: 14, color: DARK },
  inlineOptionTextSelected: { color: RED, fontWeight: "600" },
});
