import DateTimePicker from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import { useSosTimer, type TimerOption } from "@/context/sos-timer-context";
import { useFallTimer } from "@/context/fall-timer-context";
import { useFallDetection } from "@/context/fall-detection-context";
import * as Contacts from "expo-contacts";
import * as Notifications from "expo-notifications";
import { api } from "@/convex/_generated/api";
import { useAuth, useUser } from "@clerk/clerk-expo";
import { useMutation, useQuery } from "convex/react";
import { useRouter } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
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

const RED   = "#DE2B2B";
const CREAM = "#FFEDED";
const DARK  = "#070707";

const GENDERS = ["Male", "Female"];

const ETHNICITIES = [
  "Malay", "Chinese", "Indian",
  "Indigenous Sabah", "Indigenous Sarawak", "Others",
];

const COUNTRIES = [
  "Malaysia",
  "Afghanistan", "Albania", "Algeria", "Argentina", "Australia", "Austria",
  "Bangladesh", "Belgium", "Bolivia", "Brazil", "Brunei",
  "Cambodia", "Canada", "Chile", "China", "Colombia", "Croatia",
  "Czech Republic", "Denmark", "Egypt", "Ethiopia",
  "Finland", "France", "Germany", "Ghana", "Greece",
  "Hong Kong", "Hungary", "India", "Indonesia", "Iran", "Iraq", "Ireland",
  "Israel", "Italy", "Japan", "Jordan", "Kazakhstan", "Kenya", "Kuwait",
  "Laos", "Lebanon", "Libya", "Luxembourg",
  "Mexico", "Morocco", "Myanmar", "Netherlands", "New Zealand",
  "Nigeria", "Norway", "Pakistan", "Palestine", "Peru",
  "Philippines", "Poland", "Portugal", "Qatar",
  "Romania", "Russia", "Saudi Arabia", "Singapore",
  "South Africa", "South Korea", "Spain", "Sri Lanka",
  "Sweden", "Switzerland", "Taiwan", "Tanzania", "Thailand",
  "Turkey", "Uganda", "Ukraine", "United Arab Emirates",
  "United Kingdom", "United States", "Venezuela", "Vietnam",
  "Yemen", "Zimbabwe",
];

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "Not set";
  const [y, m, d] = iso.split("-").map(Number);
  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  return `${String(d).padStart(2, "0")} ${months[m - 1]} ${y}`;
}

function strValue(
  loading: boolean,
  value: string | null | undefined,
  formatter?: (v: string) => string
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
        <Text style={styles.rowValue} numberOfLines={1}>{value}</Text>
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
        <TouchableOpacity onPress={onPress} disabled={disabled} activeOpacity={0.7}>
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
  const isLoading  = convexUser === undefined;
  const updateProfile  = useMutation(api.users.updateProfile);
  const setAvailability = useMutation(api.users.setAvailability);
  const { sosTimer, setSosTimer }   = useSosTimer();
  const { fallTimer, setFallTimer } = useFallTimer();
  const { appNotificationsEnabled, setAppNotificationsEnabled, isFallDetectionEnabled, setIsFallDetectionEnabled } = useFallDetection();
  const { signOut } = useAuth();
  const { user }   = useUser();
  const router     = useRouter();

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
          [{ text: "OK" }]
        );
      }
    } else {
      setContacts(false);
    }
  }

  const [pickerField, setPickerField] = useState<string | null>(null);

  useEffect(() => {
    Notifications.getPermissionsAsync().then(({ granted }) => {
      if (!granted) setAppNotificationsEnabled(false);
    });
    Contacts.getPermissionsAsync().then(({ granted }) => {
      setContacts(granted);
    });
  }, []);

  const [totpModalVisible, setTotpModalVisible] = useState(false);
  const [totpSecret, setTotpSecret] = useState("");
  const [totpCode, setTotpCode]     = useState("");
  const [totpLoading, setTotpLoading] = useState(false);
  const [totpError, setTotpError]   = useState("");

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
                Alert.alert("Error", "Could not disable 2FA. Please try again.");
              }
            },
          },
        ]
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
    if (value) {
      const { granted } = await Notifications.requestPermissionsAsync();
      if (granted) {
        setAppNotificationsEnabled(true);
      } else {
        Alert.alert(
          "Permission Required",
          "Notifications are blocked. Please enable them in your device Settings to receive fall detection alerts.",
          [{ text: "OK" }]
        );
      }
    } else {
      setAppNotificationsEnabled(false);
    }
  }

  const [dateDraft, setDateDraft]     = useState(new Date());
  const [addressDraft, setAddressDraft] = useState("");
  const [nameDraft, setNameDraft]     = useState("");

  function openField(field: string) {
    if (field === "name") {
      setNameDraft(convexUser?.name ?? "");
    } else if (field === "dateOfBirth") {
      const stored = convexUser?.dateOfBirth;
      if (stored) {
        const [y, m, d] = stored.split("-").map(Number);
        setDateDraft(new Date(y, m - 1, d));
      } else {
        const def = new Date();
        def.setFullYear(def.getFullYear() - 18);
        setDateDraft(def);
      }
    } else if (field === "address") {
      setAddressDraft(convexUser?.address ?? "");
    }
    setPickerField(field);
  }

  async function saveField(field: string, value: string) {
    switch (field) {
      case "name":        await updateProfile({ name: value.trim() || undefined }); break;
      case "citizenship": await updateProfile({ citizenship: value }); break;
      case "dateOfBirth": await updateProfile({ dateOfBirth: value }); break;
      case "gender":      await updateProfile({ gender: value }); break;
      case "ethnicity":   await updateProfile({ ethnicity: value }); break;
      case "address":     await updateProfile({ address: value }); break;
    }
    setPickerField(null);
  }

  const displayName = convexUser?.name ?? user?.fullName ?? "";
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase() || "?";
  const email = user?.primaryEmailAddress?.emailAddress ?? "";

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <StatusBar style="light" backgroundColor={RED} />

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
            ) : (
              <Text style={styles.avatarText}>{initials}</Text>
            )}
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.profileName} numberOfLines={1}>
              {isLoading ? "Loading…" : displayName || "No name set"}
            </Text>
            <Text style={styles.profileEmail} numberOfLines={1}>{email}</Text>
            <View style={styles.verifiedBadge}>
              <Ionicons name="checkmark-circle" size={13} color="#07D000" />
              <Text style={styles.verifiedText}>Verified</Text>
            </View>
          </View>
        </View>

        {/* Account */}
        <SectionLabel title="Account" />
        <View style={styles.group}>
          <SettingsRow
            icon="person-outline" iconBg="#344CB7"
            label="Display Name"
            value={strValue(isLoading, convexUser?.name)}
            onPress={() => openField("name")}
          />
          <SettingsRow
            icon="flag-outline" iconBg="#1A7FC1"
            label="Citizenship"
            value={strValue(isLoading, convexUser?.citizenship)}
            onPress={() => openField("citizenship")}
          />
          <SettingsRow
            icon="calendar-outline" iconBg="#7B4FD8"
            label="Date of Birth"
            value={strValue(isLoading, convexUser?.dateOfBirth, formatDate)}
            onPress={() => openField("dateOfBirth")}
          />
          <SettingsRow
            icon="male-female-outline" iconBg="#17A2A2"
            label="Gender"
            value={strValue(isLoading, convexUser?.gender)}
            onPress={() => openField("gender")}
          />
          <SettingsRow
            icon="earth-outline" iconBg="#E06C1A"
            label="Ethnicity"
            value={strValue(isLoading, convexUser?.ethnicity)}
            onPress={() => openField("ethnicity")}
          />
          <SettingsRow
            icon="location-outline" iconBg="#2BB56F"
            label="Address"
            value={strValue(isLoading, convexUser?.address)}
            onPress={() => openField("address")}
            isLast
          />
        </View>

        {/* Emergency Settings */}
        <SectionLabel title="Emergency Settings" />
        <View style={styles.group}>
          <SettingsRow
            icon="shield-checkmark-outline" iconBg={RED}
            label="Responder Duty"
            description="Turn off to stop receiving help broadcasts"
            toggle={{
              value: convexUser?.isAvailable ?? false,
              onChange: (v) => setAvailability({ isAvailable: v }),
            }}
          />
          <SettingsRow
            icon="body-outline" iconBg="#E06C1A"
            label="Fall Detection"
            description="Detect falls via accelerometer"
            toggle={{
              value: isFallDetectionEnabled,
              onChange: setIsFallDetectionEnabled,
            }}
          />
          <SettingsRow
            icon="timer-outline" iconBg={RED}
            label="SOS Timer"
            description="Countdown before broadcast"
            value={SECONDS_TO_LABEL[sosTimer]}
            onPress={() => setPickerField("emergencyTimer")}
          />
          <SettingsRow
            icon="stopwatch-outline" iconBg="#E06C1A"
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
            icon="notifications-outline" iconBg="#1A7FC1"
            label="App Notifications"
            toggle={{
              value: appNotificationsEnabled,
              onChange: handleNotificationToggle,
            }}
          />
          <SettingsRow
            icon="people-outline" iconBg="#2BB56F"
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
            icon="lock-closed-outline" iconBg={RED}
            label="Two-Factor Authentication"
            description={user?.twoFactorEnabled ? "TOTP authenticator enabled" : "Not enabled"}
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
            icon="help-circle-outline" iconBg="#1A7FC1"
            label="FAQ"
            onPress={() => router.push("/faq")}
          />
          <SettingsRow
            icon="document-text-outline" iconBg="#888"
            label="Terms of Service"
            onPress={() => router.push("/terms")}
            isLast
          />
        </View>

        {/* Log Out */}
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogOut}>
          <Ionicons name="log-out-outline" size={18} color={RED} style={{ marginRight: 8 }} />
          <Text style={styles.logoutText}>Log Out</Text>
        </TouchableOpacity>

        <View style={{ height: 24 }} />
      </ScrollView>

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

      {/* Citizenship picker */}
      <SelectModal
        visible={pickerField === "citizenship"}
        title="Citizenship"
        options={COUNTRIES}
        selected={convexUser?.citizenship ?? ""}
        searchable
        onSelect={(val) => saveField("citizenship", val)}
        onClose={() => setPickerField(null)}
      />

      {/* Gender picker */}
      <SelectModal
        visible={pickerField === "gender"}
        title="Gender"
        options={GENDERS}
        selected={convexUser?.gender ?? ""}
        onSelect={(val) => saveField("gender", val)}
        onClose={() => setPickerField(null)}
      />

      {/* Ethnicity picker */}
      <SelectModal
        visible={pickerField === "ethnicity"}
        title="Ethnicity"
        options={ETHNICITIES}
        selected={convexUser?.ethnicity ?? ""}
        onSelect={(val) => saveField("ethnicity", val)}
        onClose={() => setPickerField(null)}
      />

      {/* Date of Birth picker */}
      {Platform.OS === "ios" ? (
        <Modal
          visible={pickerField === "dateOfBirth"}
          transparent
          animationType="slide"
          onRequestClose={() => setPickerField(null)}
        >
          <Pressable style={styles.modalOverlay} onPress={() => setPickerField(null)}>
            <Pressable>
              <View style={styles.dateCard}>
                <View style={styles.modalHeader}>
                  <TouchableOpacity onPress={() => setPickerField(null)}>
                    <Text style={styles.cancelText}>Cancel</Text>
                  </TouchableOpacity>
                  <Text style={styles.modalTitle}>Date of Birth</Text>
                  <TouchableOpacity
                    onPress={() => {
                      const y = dateDraft.getFullYear();
                      const m = String(dateDraft.getMonth() + 1).padStart(2, "0");
                      const d = String(dateDraft.getDate()).padStart(2, "0");
                      saveField("dateOfBirth", `${y}-${m}-${d}`);
                    }}
                  >
                    <Text style={styles.doneText}>Done</Text>
                  </TouchableOpacity>
                </View>
                <DateTimePicker
                  value={dateDraft}
                  mode="date"
                  display="inline"
                  themeVariant="light"
                  onChange={(_, date) => {
                    if (date) setDateDraft(date);
                  }}
                  maximumDate={new Date()}
                  style={{ width: "100%" }}
                />
              </View>
            </Pressable>
          </Pressable>
        </Modal>
      ) : (
        pickerField === "dateOfBirth" && (
          <DateTimePicker
            value={dateDraft}
            mode="date"
            display="default"
            onChange={(event, date) => {
              if (event.type === "set" && date) {
                const y = date.getFullYear();
                const m = String(date.getMonth() + 1).padStart(2, "0");
                const d = String(date.getDate()).padStart(2, "0");
                saveField("dateOfBirth", `${y}-${m}-${d}`);
              } else {
                setPickerField(null);
              }
            }}
            maximumDate={new Date()}
          />
        )
      )}

      {/* Name overlay */}
      {pickerField === "name" && (
        <KeyboardAvoidingView
          style={styles.dateOverlay}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <Pressable
            style={styles.dateOverlayBackdrop}
            onPress={() => { Keyboard.dismiss(); setPickerField(null); }}
          />
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => { Keyboard.dismiss(); setPickerField(null); }}>
                <Ionicons name="close" size={22} color={DARK} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>Display Name</Text>
              <TouchableOpacity onPress={() => saveField("name", nameDraft)}>
                <Text style={styles.doneText}>Save</Text>
              </TouchableOpacity>
            </View>
            <TextInput
              style={[styles.addressInput, { minHeight: 48 }]}
              value={nameDraft}
              onChangeText={setNameDraft}
              placeholder="Enter your name"
              placeholderTextColor="#aaa"
              autoCapitalize="words"
              autoFocus
            />
          </View>
        </KeyboardAvoidingView>
      )}

      {/* Address overlay */}
      {pickerField === "address" && (
        <KeyboardAvoidingView
          style={styles.dateOverlay}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <Pressable
            style={styles.dateOverlayBackdrop}
            onPress={() => { Keyboard.dismiss(); setPickerField(null); }}
          />
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => { Keyboard.dismiss(); setPickerField(null); }}>
                <Ionicons name="close" size={22} color={DARK} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>Address</Text>
              <TouchableOpacity onPress={() => saveField("address", addressDraft)}>
                <Text style={styles.doneText}>Save</Text>
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.addressInput}
              value={addressDraft}
              onChangeText={setAddressDraft}
              placeholder="Enter your address"
              placeholderTextColor="#aaa"
              multiline
              numberOfLines={3}
              autoFocus
            />
          </View>
        </KeyboardAvoidingView>
      )}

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
              <TouchableOpacity onPress={handleVerifyTOTP} disabled={totpLoading}>
                <Text style={styles.doneText}>{totpLoading ? "Verifying…" : "Verify"}</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.totpContent}>
              <Text style={styles.totpInstruction}>
                1. Open your authenticator app (Google Authenticator, Authy, etc.)
              </Text>
              <Text style={styles.totpInstruction}>
                2. Add a new account → enter the key below manually.
              </Text>
              <View style={styles.totpSecretBox}>
                <Text style={styles.totpSecret} selectable>{totpSecret}</Text>
              </View>
              <Text style={styles.totpInstruction}>
                3. Enter the 6-digit code shown in the app:
              </Text>
              <TextInput
                style={styles.addressInput}
                value={totpCode}
                onChangeText={(t) => { setTotpCode(t.replace(/\D/g, "")); setTotpError(""); }}
                placeholder="000000"
                placeholderTextColor="#aaa"
                keyboardType="number-pad"
                maxLength={6}
                autoFocus
              />
              {totpError ? <Text style={styles.totpError}>{totpError}</Text> : null}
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
  headerBtn:   { width: 36, alignItems: "center" },
  headerTitle: { color: "#fff", fontSize: 18, fontWeight: "bold" },

  scroll:        { flex: 1, backgroundColor: CREAM },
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
  avatarText:   { color: "#fff", fontSize: 22, fontWeight: "bold" },
  profileInfo:  { flex: 1 },
  profileName:  { fontSize: 17, fontWeight: "700", color: DARK, marginBottom: 2 },
  profileEmail: { fontSize: 12, color: "#666", marginBottom: 4 },
  verifiedBadge: { flexDirection: "row", alignItems: "center", gap: 3 },
  verifiedText:  { fontSize: 11, color: "#07D000", fontWeight: "600" },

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
  rowLabel:   { fontSize: 14, color: DARK },
  rowDesc:    { fontSize: 11, color: "#888", marginTop: 1 },
  rowValue:   { fontSize: 13, color: "#888", maxWidth: 120, marginRight: 4, textAlign: "right" },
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
    top: 0, left: 0, right: 0, bottom: 0,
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
  modalTitle:  { fontSize: 16, fontWeight: "bold", color: DARK },
  cancelText:  { fontSize: 14, color: "#888" },
  doneText:    { fontSize: 14, fontWeight: "bold", color: RED },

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
  optionRowSelected:  { backgroundColor: "#fff5f5" },
  optionText:         { fontSize: 14, color: DARK },
  optionTextSelected: { color: RED, fontWeight: "600" },

  totpContent:     { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, gap: 8 },
  totpInstruction: { fontSize: 13, color: DARK, lineHeight: 18 },
  totpSecretBox: {
    backgroundColor: "#f4f4f4",
    borderRadius: 8,
    padding: 12,
    alignItems: "center",
  },
  totpSecret: { fontSize: 15, fontWeight: "600", color: DARK, letterSpacing: 2 },
  totpError:  { fontSize: 12, color: RED, marginTop: 4 },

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
});
