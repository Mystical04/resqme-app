import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const RED   = "#DE2B2B";
const CREAM = "#FFEDED";
const DARK  = "#361717";

const LAST_UPDATED = "30 April 2026";
const APP_NAME     = "ResQMe";
const ORG_NAME     = "ResQMe Project Team, UTHM";

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

type Section = {
  num: string;
  title: string;
  icon: IoniconName;
  body: string;
};

const SECTIONS: Section[] = [
  {
    num: "1",
    title: "Acceptance of Terms",
    icon: "document-text-outline",
    body: `By downloading, installing, or using ${APP_NAME}, you agree to be bound by these Terms of Service and Liability Waiver. If you do not agree, do not use this application.`,
  },
  {
    num: "2",
    title: "Description of Service",
    icon: "information-circle-outline",
    body: `${APP_NAME} is a community-based emergency response application developed for use within Universiti Tun Hussein Onn Malaysia (UTHM). It enables users to broadcast SOS alerts, detect falls, access first aid guides, and manage a Digital Medical ID. It relies on volunteer responders and is not a professional emergency service.`,
  },
  {
    num: "3",
    title: "Not a Substitute for Emergency Services",
    icon: "call-outline",
    body: `${APP_NAME} does NOT replace official emergency services. In any life-threatening situation, contact the emergency number (999 in Malaysia) immediately. Response times and availability of volunteer responders cannot be guaranteed.`,
  },
  {
    num: "4",
    title: "User Responsibilities",
    icon: "person-outline",
    body: `You agree to:\n• Use the app only for genuine emergencies or authorised testing.\n• Keep your profile information accurate and up to date.\n• Not misuse SOS alerts, fall detection, or responder features.\n• Maintain the security of your account credentials.\n\nMisuse of the SOS broadcast feature may result in account suspension.`,
  },
  {
    num: "5",
    title: "Volunteer Responder Obligations",
    icon: "people-outline",
    body: `Accepting a responder role is entirely voluntary. You are never obligated to accept any SOS request. By accepting:\n• You confirm you are in a safe condition to assist.\n• You agree to act in good faith and to the best of your ability.\n• You will not be held liable for outcomes beyond your control provided you acted in good faith.`,
  },
  {
    num: "6",
    title: "Liability Waiver",
    icon: "shield-outline",
    body: `To the fullest extent permitted by law, ${ORG_NAME} and its contributors disclaim all liability for:\n• Delays or failure to respond to alerts.\n• Actions or inactions of volunteer responders.\n• Inaccurate location data or technical failures.\n• Any injury, loss, or damage arising from reliance on this app.\n\nYou use ${APP_NAME} at your own risk.`,
  },
  {
    num: "7",
    title: "Data & Privacy",
    icon: "lock-closed-outline",
    body: `${APP_NAME} collects your name, email, location, and health profile data solely to facilitate emergency response. Your data is stored securely and is never sold to third parties. Location is only shared with accepted responders during an active alert. By using the app you consent to this collection and use.`,
  },
  {
    num: "8",
    title: "Modifications",
    icon: "create-outline",
    body: `${ORG_NAME} reserves the right to modify these Terms at any time. Continued use of the app after changes constitutes acceptance of the revised Terms. Significant changes will be communicated through the app.`,
  },
  {
    num: "9",
    title: "Governing Law",
    icon: "scale-outline",
    body: `These Terms are governed by the laws of Malaysia. Any disputes shall be subject to the exclusive jurisdiction of the courts of Malaysia.`,
  },
];

export default function TermsScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <StatusBar style="light" backgroundColor={RED} />
      <View style={styles.container}>

        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} hitSlop={8}>
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Terms of Service</Text>
          <TouchableOpacity hitSlop={8}>
            <Ionicons name="notifications" size={24} color="#fff" />
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}
        >
          {/* Page title */}
          <Text style={styles.pageTitle}>Terms of Service{"\n"}& Liability Waiver</Text>
          <Text style={styles.lastUpdated}>Last updated: {LAST_UPDATED}</Text>

          {/* Emergency notice */}
          <View style={styles.noticeBanner}>
            <View style={styles.noticeIconWrap}>
              <Ionicons name="alert-circle" size={22} color={RED} />
            </View>
            <View style={styles.noticeContent}>
              <Text style={styles.noticeHeading}>Important Notice</Text>
              <Text style={styles.noticeText}>
                {APP_NAME} is a community-based tool and does{" "}
                <Text style={styles.noticeBold}>not</Text> replace
                professional emergency services. Always call{" "}
                <Text style={styles.noticeBold}>999</Text> in a
                life-threatening situation.
              </Text>
            </View>
          </View>

          {/* Section cards */}
          {SECTIONS.map((sec) => (
            <View key={sec.num} style={styles.card}>
              {/* Card header */}
              <View style={styles.cardHeader}>
                <View style={styles.numBadge}>
                  <Text style={styles.numText}>{sec.num}</Text>
                </View>
                <Ionicons name={sec.icon} size={18} color={RED} style={styles.sectionIcon} />
                <Text style={styles.cardTitle}>{sec.title}</Text>
              </View>

              <View style={styles.divider} />

              {/* Card body */}
              <Text style={styles.cardBody}>{sec.body}</Text>
            </View>
          ))}

          {/* Footer */}
          <View style={styles.footerCard}>
            <Ionicons name="mail-outline" size={16} color="#888" style={{ marginRight: 6 }} />
            <Text style={styles.footerText}>
              Questions? Contact the {ORG_NAME}.
            </Text>
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:      { flex: 1, backgroundColor: RED },
  container: { flex: 1, backgroundColor: CREAM },

  header: {
    backgroundColor: RED,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 16,
  },
  headerTitle: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "bold",
    flex: 1,
    textAlign: "center",
  },

  body: {
    padding: 16,
    paddingBottom: 48,
  },

  pageTitle: {
    color: DARK,
    fontSize: 24,
    fontWeight: "bold",
    lineHeight: 32,
    marginBottom: 4,
  },
  lastUpdated: {
    fontSize: 12,
    color: "#888",
    marginBottom: 16,
  },

  /* Notice banner */
  noticeBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#fff8f8",
    borderWidth: 1,
    borderColor: "#f5c0c0",
    borderRadius: 10,
    padding: 12,
    marginBottom: 20,
  },
  noticeIconWrap: {
    marginRight: 10,
    marginTop: 1,
  },
  noticeContent: { flex: 1 },
  noticeHeading: {
    fontSize: 13,
    fontWeight: "700",
    color: RED,
    marginBottom: 4,
  },
  noticeText: {
    fontSize: 12,
    color: "#444",
    lineHeight: 18,
  },
  noticeBold: {
    fontWeight: "700",
    color: RED,
  },

  /* Section card */
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 4,
    elevation: 3,
    overflow: "hidden",
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: "#fafafa",
  },
  numBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: RED,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
    flexShrink: 0,
  },
  numText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "700",
  },
  sectionIcon: {
    marginRight: 6,
  },
  cardTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: "700",
    color: DARK,
  },

  divider: {
    height: 1,
    backgroundColor: "#f0f0f0",
  },

  cardBody: {
    fontSize: 13,
    color: "#444",
    lineHeight: 21,
    padding: 14,
  },

  /* Footer */
  footerCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: "#ddd",
  },
  footerText: {
    fontSize: 12,
    color: "#888",
    textAlign: "center",
  },
});
