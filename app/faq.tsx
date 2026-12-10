import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useState } from "react";
import { Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { ScreenHeader } from "@/components/screen-header";
import { SectionLabel, SettingsGroup, SettingsRow } from "@/components/settings-list";
import { ADMIN_PHONE, TECH_EMAIL, TECH_PHONE } from "@/constants/support";
import { Palette as P } from "@/constants/theme";

type FaqItem = { q: string; a: string };
type Category = { id: string; title: string; items: FaqItem[] };

const CATEGORIES: Category[] = [
  {
    id: "general",
    title: "General",
    items: [
      {
        q: "What is ResQMe?",
        a: "ResQMe is an emergency response app designed for UTHM campus. It connects victims in distress with nearby volunteer responders and provides first aid guides and Digital Medical ID management.",
      },
      {
        q: "Who can see my exact location?",
        a: "Your exact location is only shared with accepted volunteer responders during an active SOS alert. It is never visible to other users under normal circumstances.",
      },
    ],
  },
  {
    id: "emergency",
    title: "Emergency & fall detection",
    items: [
      {
        q: "How does Automated Fall Detection work?",
        a: "ResQMe uses your phone's motion sensor to spot a drop followed by a hard impact. If it detects a fall, a countdown starts and an SOS is sent if you don't answer in time. On Android it keeps working when the app is minimised or the screen is off, and shows a \"Fall detection is on\" notification. On iPhone it works only while the app is open.",
      },
      {
        q: "What if I accidentally drop my phone?",
        a: "You have a countdown (20 seconds by default, change it in Settings) before the SOS is sent. If you're safe, tap \"No, I'm OK\".",
      },
      {
        q: "Fall detection stops working after a while",
        a: "Some phones close background apps to save battery. Open your phone's Settings → Apps → ResQMe → Battery and choose \"Unrestricted\", and keep ResQMe's notifications turned on. After restarting your phone, open ResQMe once to start fall detection again.",
      },
      {
        q: "Who can see my Medical ID?",
        a: "Only a responder who accepts your SOS, so they can prepare the right first aid. Other users never see it.",
      },
      {
        q: "What happens if no volunteer responders are nearby?",
        a: "Your emergency contacts on ResQMe are notified as soon as you send an SOS. If no responder accepts, call 999 for professional emergency services.",
      },
    ],
  },
  {
    id: "responder",
    title: "Responder duties",
    items: [
      {
        q: "Am I obligated to accept an SOS request?",
        a: "No. Accepting SOS requests is entirely voluntary. You will never be penalized for declining. Only accept if you are safe and able to help.",
      },
      {
        q: "What if I am in class or taking an exam?",
        a: "You are not required to respond. Simply decline the request. You can also turn off Responder duty in Account so you won't receive alert notifications.",
      },
      {
        q: "How do I become a verified responder?",
        a: "Turn on Responder duty in Account (you must be 18 or older), then open Verified responder and submit your certificate. An admin reviews it, and you'll see the result there.",
      },
    ],
  },
  {
    id: "account",
    title: "Account & login",
    items: [
      {
        q: "I can't log in after entering the wrong password many times",
        a: "To stop others from guessing your password, your account locks for a while after too many wrong passwords or codes. The login screen shows how long to wait. If you can't wait, call the ResQMe admin to unlock it.",
      },
      {
        q: "Why is my account locked or blocked?",
        a: "Sending many SOS alerts in a short time locks the app for 5 minutes. If it happens again within a day, the account is blocked. An admin can also block an account that breaks the Terms of Service. Call the ResQMe admin to ask for your account to be restored. While blocked, you can still call 999 and text your emergency contacts.",
      },
      {
        q: "How do I turn on two-factor authentication?",
        a: "Go to Settings → Two-factor authentication and follow the steps with an authenticator app. Save the backup codes somewhere safe: each one lets you log in once if you lose your phone.",
      },
      {
        q: "How do I delete my account?",
        a: "Call the ResQMe admin. They will delete your account and all of your data.",
      },
    ],
  },
];

const call = (phone: string) => Linking.openURL(`tel:${phone}`).catch(() => {});

export default function FaqScreen() {
  const router = useRouter();
  const [openKey, setOpenKey] = useState<string | null>(null);

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <ScreenHeader title="Help & Support" onBack={() => router.back()} />

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {CATEGORIES.map((cat) => (
          <View key={cat.id}>
            <SectionLabel title={cat.title} />
            <SettingsGroup>
              {cat.items.map((item, idx) => {
                const key = `${cat.id}-${idx}`;
                const isOpen = openKey === key;
                return (
                  <TouchableOpacity
                    key={key}
                    style={styles.item}
                    activeOpacity={0.7}
                    onPress={() => setOpenKey(isOpen ? null : key)}
                  >
                    <View style={styles.questionRow}>
                      <Text style={[styles.question, isOpen && styles.questionOpen]}>{item.q}</Text>
                      <Ionicons
                        name={isOpen ? "chevron-up" : "chevron-down"}
                        size={18}
                        color={P.textTertiary}
                      />
                    </View>
                    {isOpen && <Text style={styles.answer}>{item.a}</Text>}
                  </TouchableOpacity>
                );
              })}
            </SettingsGroup>
          </View>
        ))}

        <SectionLabel title="Contact us" />
        <SettingsGroup>
          <SettingsRow icon="shield-checkmark-outline" label="ResQMe admin" value={ADMIN_PHONE} onPress={() => call(ADMIN_PHONE)} />
          <SettingsRow icon="construct-outline" label="Technical support" value={TECH_PHONE} onPress={() => call(TECH_PHONE)} />
          <SettingsRow
            icon="mail-outline"
            label="Support email"
            value={TECH_EMAIL}
            onPress={() => Linking.openURL(`mailto:${TECH_EMAIL}?subject=ResQMe support`).catch(() => {})}
          />
        </SettingsGroup>
        <Text style={styles.note}>
          Call the admin about a locked or blocked account, responder verification, deleting your account or
          reporting a user. Contact technical support about app problems. In an emergency, call 999.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: P.background },
  body: { paddingHorizontal: 20, paddingBottom: 100 },

  item: { paddingHorizontal: 16, paddingVertical: 14 },
  questionRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  question: { flex: 1, fontSize: 15, color: P.ink, lineHeight: 21 },
  questionOpen: { fontWeight: "600" },
  answer: { fontSize: 14, color: P.textSecondary, lineHeight: 21, marginTop: 8 },
  note: { fontSize: 13, color: P.textTertiary, lineHeight: 19, marginTop: 10, paddingHorizontal: 4 },
});
