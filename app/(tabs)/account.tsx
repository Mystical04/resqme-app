import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import React, { useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const RED = "#DE2B2B";
const CREAM = "#FFEDED";
const DARK = "#070707";
const INDIGO = "#535FFF";

function SectionHeader({ title }: { title: string }) {
  return <Text style={styles.sectionHeader}>{title}</Text>;
}

function InfoRow({
  label,
  value,
  editable = false,
}: {
  label: string;
  value: React.ReactNode;
  editable?: boolean;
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
      {editable && (
        <TouchableOpacity style={styles.editBtn}>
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
}: {
  label: string;
  description?: string;
  value: string;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardContent}>
        <Text style={styles.cardValue}>{label}</Text>
        {description && (
          <Text style={styles.cardDescription}>{description}</Text>
        )}
      </View>
      <TouchableOpacity style={styles.timerBtn}>
        <Text style={styles.timerText}>{value}</Text>
        <Ionicons name="chevron-down" size={16} color={DARK} />
      </TouchableOpacity>
    </View>
  );
}

export default function AccountScreen() {
  const [responderDuty, setResponderDuty] = useState(true);
  const [fallDetection, setFallDetection] = useState(true);
  const [appNotifications, setAppNotifications] = useState(false);
  const [contacts, setContacts] = useState(false);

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
        <InfoRow label="Citizenship" value="Malaysian" editable />
        <InfoRow label="Date of Birth" value="03 November 2004" editable />
        <InfoRow label="Gender" value="Male" editable />
        <InfoRow label="Ethnicity" value="Malay" editable />
        <InfoRow
          label="Address"
          value="335, Jalan Ambang, Taman Perkiara Wangsa"
          editable
        />

        {/* Apps Preferences */}
        <SectionHeader title="Apps Preferences" />

        <ToggleRow
          label="Responder Duty Toggle"
          description="Turn off if you don't want to receive help broadcast."
          value={responderDuty}
          onValueChange={setResponderDuty}
        />
        <ToggleRow
          label="Fall Detection Sensor"
          description="Enable this to reduce false alarms"
          value={fallDetection}
          onValueChange={setFallDetection}
        />
        <TimerRow
          label="Set emergency timer"
          description="Countdown for broadcast"
          value="20 sec"
        />
        <TimerRow
          label="Set fall detection timer"
          description="Indicates countdown for broadcast"
          value="20 sec"
        />

        {/* Permission Settings */}
        <SectionHeader title="Permission Settings" />

        <ToggleRow
          label="App notifications"
          value={appNotifications}
          onValueChange={setAppNotifications}
        />
        <ToggleRow
          label="Contacts"
          value={contacts}
          onValueChange={setContacts}
        />

        {/* Action Buttons */}
        <TouchableOpacity style={styles.actionBtn}>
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
});
