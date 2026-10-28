import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { ScreenHeader } from "@/components/screen-header";
import { SectionLabel, SettingsGroup } from "@/components/settings-list";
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
        a: "ResQMe uses your phone's accelerometer and gyroscope to detect sudden impact patterns consistent with a fall. If detected, a countdown timer starts and an alert broadcasts if you don't cancel it in time.",
      },
      {
        q: "What if I accidentally drop my phone?",
        a: "You have a configurable countdown timer (default: 20 seconds) to cancel the alert before it broadcasts. If you're safe, simply tap Cancel before the timer runs out.",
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
    ],
  },
];

export default function FaqScreen() {
  const router = useRouter();
  const [openKey, setOpenKey] = useState<string | null>(null);

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <ScreenHeader title="FAQ" onBack={() => router.back()} />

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
});
