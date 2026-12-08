import { useAuth, useUser } from "@clerk/clerk-expo";
import { Ionicons } from "@expo/vector-icons";
import * as Contacts from "expo-contacts";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useState } from "react";
import {
  Alert,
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
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ScreenHeader } from "@/components/screen-header";
import { TourButton, useTour } from "@/components/tour";
import { SectionLabel, SettingsGroup, SettingsRow } from "@/components/settings-list";
import { Palette as P } from "@/constants/theme";
import { useAppLock } from "@/context/app-lock-context";
import { useFallDetection } from "@/context/fall-detection-context";
import { useFallTimer } from "@/context/fall-timer-context";
import { useSosTimer, type TimerOption } from "@/context/sos-timer-context";
import { api } from "@/convex/_generated/api";
import { useCachedQuery } from "@/hooks/use-cached-query";
import { disableFastSos, enableFastSos, isFastSosEnabled } from "@/utils/fast-sos-contacts";
import { Notifications } from "@/utils/notifications";

const TIMER_OPTIONS: TimerOption[] = [10, 20, 30];

/** Settings moved out of Account: emergency behaviour, alerts, privacy and security. */
export default function SettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { userId } = useAuth();
  const { user } = useUser();

  const { sosTimer, setSosTimer } = useSosTimer();
  const { fallTimer, setFallTimer } = useFallTimer();
  const {
    appNotificationsEnabled,
    setAppNotificationsEnabled,
    isFallDetectionEnabled,
    setIsFallDetectionEnabled,
  } = useFallDetection();
  const appLock = useAppLock();
  const [timerPicker, setTimerPicker] = useState<"sos" | "fall" | null>(null);

  // ── Fast SOS contacts ─────────────────────────────────────────────────────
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

  // ── Permissions ───────────────────────────────────────────────────────────
  const [contactsAccess, setContactsAccess] = useState(false);
  useEffect(() => {
    Contacts.getPermissionsAsync().then(({ granted }) => setContactsAccess(granted));
  }, []);

  async function handleContactsToggle(value: boolean) {
    if (!value) {
      setContactsAccess(false);
      return;
    }
    const { granted } = await Contacts.requestPermissionsAsync();
    if (granted) setContactsAccess(true);
    else Alert.alert("Permission required", "Contacts access is blocked. Please enable it in your device Settings.");
  }

  async function handleNotificationToggle(value: boolean) {
    if (value && Notifications) {
      const { granted } = await Notifications.requestPermissionsAsync();
      if (granted) setAppNotificationsEnabled(true);
      else Alert.alert("Permission required", "Notifications are blocked. Please enable them in your device Settings.");
    } else {
      setAppNotificationsEnabled(value);
    }
  }

  // ── Two-factor authentication ─────────────────────────────────────────────
  const [totpModalVisible, setTotpModalVisible] = useState(false);
  const [totpSecret, setTotpSecret] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [totpLoading, setTotpLoading] = useState(false);
  const [totpError, setTotpError] = useState("");
  // Shown once after setup: each code logs in once if the phone with the authenticator app is lost
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);

  async function handle2FAToggle(value: boolean) {
    if (!value) {
      Alert.alert(
        "Turn off two-factor authentication?",
        "Your account will be less secure without it.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Turn off",
            style: "destructive",
            onPress: async () => {
              try {
                await user?.disableTOTP();
              } catch {
                Alert.alert("Error", "Could not turn off two-factor authentication. Please try again.");
              }
            },
          },
        ],
      );
      return;
    }
    try {
      const totp = await user?.createTOTP();
      setTotpSecret(totp?.secret ?? "");
      setTotpCode("");
      setTotpError("");
      setBackupCodes(null);
      setTotpModalVisible(true);
    } catch (e) {
      console.error("createTOTP error:", e);
      Alert.alert("Error", "Could not start setup. Please try again.");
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
      const totp = await user?.verifyTOTP({ code: totpCode });
      // Clerk returns backup codes with the first verification (if enabled in the Clerk dashboard)
      if (totp?.backupCodes?.length) setBackupCodes(totp.backupCodes);
      else setTotpModalVisible(false);
    } catch {
      setTotpError("Invalid code. Please try again.");
    } finally {
      setTotpLoading(false);
    }
  }

  const pickerValue = timerPicker === "sos" ? sosTimer : fallTimer;

  const tour = useTour([
    { key: "emergency", title: "Emergency", text: "Fall detection sends an SOS if your phone senses a hard fall. The countdowns give you time to cancel by mistake." },
    { key: "alerts", title: "Notifications", text: "Keep this on so you get SOS alerts from your contacts and people nearby." },
    { key: "privacy", title: "Privacy & security", text: "App Lock asks for your fingerprint or face to open the app. Fast SOS contacts lets the login page alert your contacts. 2FA adds a code when you log in." },
  ]);

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <ScreenHeader title="Settings" onBack={() => router.back()} right={<TourButton onPress={tour.start} />} />

      <ScrollView
        {...tour.scrollProps}
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 32 }]}
        showsVerticalScrollIndicator={false}
      >
        <SectionLabel title="Emergency" />
        <View ref={tour.target("emergency")} collapsable={false}>
        <SettingsGroup>
          <SettingsRow
            icon="body-outline"
            label="Fall detection"
            toggle={{ value: isFallDetectionEnabled, onChange: setIsFallDetectionEnabled }}
          />
          <SettingsRow
            icon="timer-outline"
            label="SOS countdown"
            value={`${sosTimer} sec`}
            onPress={() => setTimerPicker("sos")}
          />
          <SettingsRow
            icon="stopwatch-outline"
            label="Fall detection countdown"
            value={`${fallTimer} sec`}
            onPress={() => setTimerPicker("fall")}
            disabled={!isFallDetectionEnabled}
          />
        </SettingsGroup>
        </View>

        <SectionLabel title="Alerts" />
        <View ref={tour.target("alerts")} collapsable={false}>
        <SettingsGroup>
          <SettingsRow
            icon="notifications-outline"
            label="App notifications"
            toggle={{ value: appNotificationsEnabled, onChange: handleNotificationToggle }}
          />
        </SettingsGroup>
        </View>

        <SectionLabel title="Privacy & security" />
        <View ref={tour.target("privacy")} collapsable={false}>
        <SettingsGroup>
          <SettingsRow
            icon="finger-print-outline"
            label="App Lock"
            toggle={{ value: appLock.enabled, onChange: (v) => { appLock.setEnabled(v); } }}
          />
          <SettingsRow
            icon="chatbubble-ellipses-outline"
            label="Fast SOS contacts"
            toggle={{ value: fastSos, onChange: toggleFastSos }}
          />
          <SettingsRow
            icon="key-outline"
            label="Two-factor authentication"
            toggle={{ value: user?.twoFactorEnabled ?? false, onChange: handle2FAToggle }}
          />
          <SettingsRow
            icon="people-outline"
            label="Contacts access"
            toggle={{ value: contactsAccess, onChange: handleContactsToggle }}
          />
        </SettingsGroup>
        </View>
      </ScrollView>

      {/* Countdown picker */}
      <Modal visible={timerPicker !== null} transparent animationType="slide" onRequestClose={() => setTimerPicker(null)}>
        <View style={styles.sheetOverlay}>
          <Pressable style={styles.sheetBackdrop} onPress={() => setTimerPicker(null)} />
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>
              {timerPicker === "sos" ? "SOS countdown" : "Fall detection countdown"}
            </Text>
            <Text style={styles.sheetSub}>Time to cancel before the SOS is sent</Text>
            <View style={styles.sheetOptions}>
              {TIMER_OPTIONS.map((seconds) => {
                const selected = pickerValue === seconds;
                return (
                  <TouchableOpacity
                    key={seconds}
                    style={[styles.option, selected && styles.optionSelected]}
                    onPress={() => {
                      if (timerPicker === "sos") setSosTimer(seconds);
                      else setFallTimer(seconds);
                      setTimerPicker(null);
                    }}
                  >
                    <Text style={[styles.optionText, selected && styles.optionTextSelected]}>
                      {seconds} seconds
                    </Text>
                    {selected && <Ionicons name="checkmark" size={18} color={P.ink} />}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      {/* Two-factor setup */}
      <Modal visible={totpModalVisible} transparent animationType="slide" onRequestClose={() => setTotpModalVisible(false)}>
        <KeyboardAvoidingView style={styles.sheetOverlay} behavior={Platform.OS === "ios" ? "padding" : "height"}>
          <Pressable style={styles.sheetBackdrop} onPress={() => setTotpModalVisible(false)} />
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.sheetHandle} />
            {backupCodes ? (
              <>
                <Text style={styles.sheetTitle}>Save your backup codes</Text>
                <Text style={styles.step}>
                  Two-factor authentication is on. If you lose this phone, each code below lets you log in once.
                  Write them down or screenshot them now. They won't be shown again.
                </Text>
                <View style={styles.secretBox}>
                  <Text style={styles.secret} selectable>{backupCodes.join("\n")}</Text>
                </View>
                <TouchableOpacity style={styles.primaryBtn} onPress={() => setTotpModalVisible(false)}>
                  <Text style={styles.primaryText}>I've saved them</Text>
                </TouchableOpacity>
              </>
            ) : (
            <>
            <Text style={styles.sheetTitle}>Set up two-factor authentication</Text>
            <Text style={styles.step}>1. Open an authenticator app (Google Authenticator, Authy…)</Text>
            <Text style={styles.step}>2. Add an account and enter this key:</Text>
            <View style={styles.secretBox}>
              <Text style={styles.secret} selectable>{totpSecret}</Text>
            </View>
            <Text style={styles.step}>3. Enter the 6-digit code it shows:</Text>
            <TextInput
              style={styles.codeInput}
              value={totpCode}
              onChangeText={(t) => {
                setTotpCode(t.replace(/\D/g, ""));
                setTotpError("");
              }}
              placeholder="000000"
              placeholderTextColor={P.textTertiary}
              keyboardType="number-pad"
              maxLength={6}
              autoFocus
            />
            {totpError ? <Text style={styles.error}>{totpError}</Text> : null}
            <TouchableOpacity style={styles.primaryBtn} onPress={handleVerifyTOTP} disabled={totpLoading}>
              <Text style={styles.primaryText}>{totpLoading ? "Verifying…" : "Verify"}</Text>
            </TouchableOpacity>
            </>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
      {tour.overlay}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: P.background },
  body: { paddingHorizontal: 16 },

  sheetOverlay: { flex: 1, justifyContent: "flex-end" },
  sheetBackdrop: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(27,31,36,0.4)" },
  sheet: {
    backgroundColor: P.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 10,
    gap: 8,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: P.border,
    alignSelf: "center",
    marginBottom: 8,
  },
  sheetTitle: { fontSize: 18, fontWeight: "700", color: P.ink },
  sheetSub: { fontSize: 13, color: P.textSecondary },
  sheetOptions: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: P.border,
    borderRadius: 14,
    overflow: "hidden",
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: P.border,
  },
  optionSelected: { backgroundColor: P.background },
  optionText: { fontSize: 15, color: P.ink },
  optionTextSelected: { fontWeight: "700" },

  step: { fontSize: 14, color: P.ink, lineHeight: 20 },
  secretBox: { backgroundColor: P.background, borderRadius: 12, padding: 12, alignItems: "center" },
  secret: { fontSize: 15, fontWeight: "700", color: P.ink, letterSpacing: 2 },
  codeInput: {
    borderWidth: 1,
    borderColor: P.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 18,
    letterSpacing: 6,
    color: P.ink,
    textAlign: "center",
  },
  error: { fontSize: 13, color: P.red },
  primaryBtn: {
    backgroundColor: P.ink,
    borderRadius: 12,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  primaryText: { color: P.surface, fontSize: 15, fontWeight: "700" },
});
