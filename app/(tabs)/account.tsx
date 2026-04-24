import DateTimePicker from "@react-native-community/datetimepicker";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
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

const RED = "#DE2B2B";
const CREAM = "#FFEDED";
const DARK = "#070707";
const INDIGO = "#535FFF";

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

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "Not set";
  const [y, m, d] = iso.split("-").map(Number);
  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  return `${String(d).padStart(2, "0")} ${months[m - 1]} ${y}`;
}

function SectionHeader({ title }: { title: string }) {
  return <Text style={styles.sectionHeader}>{title}</Text>;
}

function InfoRow({
  label,
  value,
  onEdit,
}: {
  label: string;
  value: React.ReactNode;
  onEdit?: () => void;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardContent}>
        <Text style={styles.cardLabel}>{label}</Text>
        {typeof value === "string" ? (
          <Text style={styles.cardValue}>{value}</Text>
        ) : (
          value
        )}
      </View>
      {onEdit && (
        <TouchableOpacity style={styles.editBtn} onPress={onEdit}>
          <MaterialIcons name="edit" size={20} color={DARK} />
        </TouchableOpacity>
      )}
    </View>
  );
}

function ToggleRow({
  label,
  description,
  value,
  onValueChange,
}: {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardContent}>
        <Text style={styles.cardValue}>{label}</Text>
        {description && (
          <Text style={styles.cardDescription}>{description}</Text>
        )}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: "#d5d5d5", true: RED }}
        thumbColor="#fff"
      />
    </View>
  );
}

function TimerRow({
  label,
  description,
  value,
  onPress,
  disabled,
}: {
  label: string;
  description?: string;
  value: string;
  onPress?: () => void;
  disabled?: boolean;
}) {
  return (
    <View style={[styles.card, disabled && { opacity: 0.45 }]}>
      <View style={styles.cardContent}>
        <Text style={styles.cardValue}>{label}</Text>
        {description && (
          <Text style={styles.cardDescription}>{description}</Text>
        )}
      </View>
      <TouchableOpacity style={styles.timerBtn} onPress={onPress} disabled={disabled}>
        <Text style={styles.timerText}>{value}</Text>
        <Ionicons name="chevron-down" size={16} color={DARK} />
      </TouchableOpacity>
    </View>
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

function LoadingValue() {
  return <ActivityIndicator size="small" color="#aaa" />;
}

function fieldValue(
  loading: boolean,
  value: string | null | undefined,
  formatter?: (v: string) => string
): React.ReactNode {
  if (loading) return <LoadingValue />;
  if (!value) return "Not set";
  return formatter ? formatter(value) : value;
}

export default function AccountScreen() {
  const convexUser = useQuery(api.users.getCurrentUser);
  const isLoading = convexUser === undefined;
  const updateProfile = useMutation(api.users.updateProfile);
  const setAvailability = useMutation(api.users.setAvailability);
  const { sosTimer, setSosTimer } = useSosTimer();
  const { fallTimer, setFallTimer } = useFallTimer();
  const { appNotificationsEnabled, setAppNotificationsEnabled, isFallDetectionEnabled, setIsFallDetectionEnabled } = useFallDetection();
  const { signOut } = useAuth();
  const { user } = useUser();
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
          [{ text: "OK" }]
        );
      }
    } else {
      setContacts(false);
    }
  }

  const [pickerField, setPickerField] = useState<string | null>(null);

  // Sync toggles with actual OS permission state on mount.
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
  const [dateDraft, setDateDraft] = useState(new Date());
  const [addressDraft, setAddressDraft] = useState("");
  const [nameDraft, setNameDraft] = useState("");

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
      case "name":
        await updateProfile({ name: value.trim() || undefined });
        break;
      case "citizenship":
        await updateProfile({ citizenship: value });
        break;
      case "dateOfBirth":
        await updateProfile({ dateOfBirth: value });
        break;
      case "gender":
        await updateProfile({ gender: value });
        break;
      case "ethnicity":
        await updateProfile({ ethnicity: value });
        break;
      case "address":
        await updateProfile({ address: value });
        break;
    }
    setPickerField(null);
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <StatusBar style="light" backgroundColor={RED} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBtn}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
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
        <Text style={styles.pageTitle}>Account</Text>

        {/* Personal Details */}
        <SectionHeader title="Personal Details" />

        <InfoRow
          label="User Status"
          value={
            <View style={styles.verifiedRow}>
              <Ionicons name="checkmark-circle" size={16} color="#07D000" />
              <Text style={[styles.cardValue, { color: "#07D000" }]}>
                Verified
              </Text>
            </View>
          }
        />
        <InfoRow
          label="Display Name"
          value={fieldValue(isLoading, convexUser?.name)}
          onEdit={() => openField("name")}
        />
        <InfoRow
          label="Citizenship"
          value={fieldValue(isLoading, convexUser?.citizenship)}
          onEdit={() => openField("citizenship")}
        />
        <InfoRow
          label="Date of Birth"
          value={fieldValue(isLoading, convexUser?.dateOfBirth, formatDate)}
          onEdit={() => openField("dateOfBirth")}
        />
        <InfoRow
          label="Gender"
          value={fieldValue(isLoading, convexUser?.gender)}
          onEdit={() => openField("gender")}
        />
        <InfoRow
          label="Ethnicity"
          value={fieldValue(isLoading, convexUser?.ethnicity)}
          onEdit={() => openField("ethnicity")}
        />
        <InfoRow
          label="Address"
          value={fieldValue(isLoading, convexUser?.address)}
          onEdit={() => openField("address")}
        />

        {/* Apps Preferences */}
        <SectionHeader title="Apps Preferences" />

        <ToggleRow
          label="Responder Duty"
          description="Turn off if you don't want to receive help broadcast."
          value={convexUser?.isAvailable ?? false}
          onValueChange={(v) => setAvailability({ isAvailable: v })}
        />
        <ToggleRow
          label="Fall Detection Sensor"
          description="Enable this to reduce false alarms"
          value={isFallDetectionEnabled}
          onValueChange={setIsFallDetectionEnabled}
        />
        <TimerRow
          label="Set emergency timer"
          description="Countdown for broadcast"
          value={SECONDS_TO_LABEL[sosTimer]}
          onPress={() => setPickerField("emergencyTimer")}
        />
        <TimerRow
          label="Set fall detection timer"
          description="Indicates countdown for broadcast"
          value={SECONDS_TO_LABEL[fallTimer]}
          onPress={() => setPickerField("fallTimer")}
          disabled={!isFallDetectionEnabled}
        />

        {/* Permission Settings */}
        <SectionHeader title="Permission Settings" />

        <ToggleRow
          label="App notifications"
          value={appNotificationsEnabled}
          onValueChange={handleNotificationToggle}
        />
        <ToggleRow
          label="Contacts"
          value={contacts}
          onValueChange={handleContactsToggle}
        />

        {/* Security */}
        <SectionHeader title="Security" />
        <ToggleRow
          label="Two-Factor Authentication"
          description={user?.twoFactorEnabled ? "TOTP authenticator enabled" : "Not enabled"}
          value={user?.twoFactorEnabled ?? false}
          onValueChange={handle2FAToggle}
        />

        {/* Action Buttons */}
        <TouchableOpacity style={styles.actionBtn} onPress={handleLogOut}>
          <Text style={styles.actionBtnText}>Log Out</Text>
          <MaterialIcons name="logout" size={20} color="#fff" />
        </TouchableOpacity>

        <TouchableOpacity style={styles.actionBtn}>
          <Text style={styles.actionBtnText}>
            Terms of Service &amp; Liability Waiver
          </Text>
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

      {/* Date of Birth picker — iOS: inline modal; Android: bare native dialog */}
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

      {/* Address overlay — absolute like date picker, KeyboardAvoidingView pushes card above keyboard */}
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
  headerBtn: { width: 36, alignItems: "center" },
  headerTitle: { color: "#fff", fontSize: 18, fontWeight: "bold" },

  scroll: { flex: 1, backgroundColor: CREAM },
  scrollContent: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16 },

  pageTitle: {
    fontSize: 22,
    fontWeight: "bold",
    color: DARK,
    marginBottom: 12,
  },

  sectionHeader: {
    fontSize: 20,
    fontWeight: "bold",
    color: DARK,
    marginTop: 16,
    marginBottom: 8,
  },

  card: {
    backgroundColor: "#fff",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 6,
  },
  cardContent: { flex: 1 },
  cardLabel: { fontSize: 11, color: DARK, opacity: 0.5, marginBottom: 2 },
  cardValue: { fontSize: 13, color: DARK },
  cardDescription: {
    fontSize: 11,
    color: DARK,
    opacity: 0.5,
    marginTop: 2,
    flexShrink: 1,
  },

  verifiedRow: { flexDirection: "row", alignItems: "center", gap: 4 },

  editBtn: { padding: 4 },

  timerBtn: {
    backgroundColor: "#d5d5d5",
    borderRadius: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  timerText: { fontSize: 13, color: DARK },

  actionBtn: {
    backgroundColor: INDIGO,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 8,
  },
  actionBtnText: { fontSize: 13, color: "#fff" },

  // Date overlay (absolute, avoids iOS spinner-in-Modal bug)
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

  // Modals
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

  disableText: { fontSize: 13, fontWeight: "600", color: RED },

  totpContent: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, gap: 8 },
  totpInstruction: { fontSize: 13, color: DARK, lineHeight: 18 },
  totpSecretBox: {
    backgroundColor: "#f4f4f4",
    borderRadius: 8,
    padding: 12,
    alignItems: "center",
  },
  totpSecret: { fontSize: 15, fontWeight: "600", color: DARK, letterSpacing: 2 },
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
});
