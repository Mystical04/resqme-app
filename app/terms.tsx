import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { ScreenHeader } from "@/components/screen-header";
import { Palette as P } from "@/constants/theme";
import { RESPONDER_TERMS } from "@/convex/responderTerms";

const LAST_UPDATED = "15 December 2026";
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
    // Same points the app asks responders to accept before Responder Duty.
    // TODO: wording to be reviewed by supervisor / legal.
    body: `Before going on Responder Duty you are asked to accept these points:\n${RESPONDER_TERMS.map((t) => `• ${t.title}. ${t.body}`).join("\n")}`,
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
    <View style={styles.container}>
      <StatusBar style="dark" />
      <ScreenHeader
        title="Terms of Service"
        subtitle={`Last updated ${LAST_UPDATED}`}
        onBack={() => router.back()}
      />

      <ScrollView
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
      >
        {/* Emergency notice */}
        <View style={styles.noticeBanner}>
          <Ionicons name="alert-circle" size={20} color={P.red} />
          <Text style={styles.noticeText}>
            {APP_NAME} does <Text style={styles.noticeBold}>not</Text> replace
            professional emergency services. Always call{" "}
            <Text style={styles.noticeBold}>999</Text> in a life-threatening
            situation.
          </Text>
        </View>

        {/* Sections */}
        {SECTIONS.map((sec) => (
          <View key={sec.num} style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.iconTile}>
                <Ionicons name={sec.icon} size={18} color={P.ink} />
              </View>
              <Text style={styles.cardTitle}>
                {sec.num}. {sec.title}
              </Text>
            </View>
            <Text style={styles.cardBody}>{sec.body}</Text>
          </View>
        ))}

        <Text style={styles.footerText}>
          Questions? Contact the {ORG_NAME}.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: P.background },

  body: {
    padding: 20,
    paddingBottom: 48,
  },

  noticeBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: P.redTint,
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
  },
  noticeText: {
    flex: 1,
    fontSize: 14,
    color: P.ink,
    lineHeight: 21,
  },
  noticeBold: {
    fontWeight: "700",
    color: P.red,
  },

  card: {
    backgroundColor: P.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: P.border,
    padding: 16,
    marginBottom: 10,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 10,
  },
  iconTile: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: P.background,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: "700",
    color: P.ink,
  },
  cardBody: {
    fontSize: 14,
    color: P.textSecondary,
    lineHeight: 22,
  },

  footerText: {
    fontSize: 13,
    color: P.textTertiary,
    textAlign: "center",
    marginTop: 12,
  },
});
