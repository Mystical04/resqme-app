import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const RED = "#DE2B2B";
const CREAM = "#FFEDED";
const DARK = "#361717";

type FaqItem = { q: string; a: string };
type Category = { id: string; title: string; accent: string; items: FaqItem[] };

const CATEGORIES: Category[] = [
  {
    id: "general",
    title: "General",
    accent: "#DE2B2B",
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
    title: "Emergency & Fall Detection",
    accent: "#D67321",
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
        a: "If no responders accept within a set time, the app notifies your emergency contacts and suggests calling 999 for professional emergency services.",
      },
    ],
  },
  {
    id: "responder",
    title: "Responder Duties",
    accent: "#1A7FC1",
    items: [
      {
        q: "Am I obligated to accept an SOS request?",
        a: "No. Accepting SOS requests is entirely voluntary. You will never be penalized for declining. Only accept if you are safe and able to help.",
      },
      {
        q: "What if I am in class or taking an exam?",
        a: "You are not required to respond. Simply decline the request. You can also set your status to 'Unavailable' in your profile so you won't receive alert notifications.",
      },
    ],
  },
];

export default function FaqScreen() {
  const router = useRouter();
  const [openKey, setOpenKey] = useState<string | null>(null);

  function toggleItem(key: string) {
    setOpenKey((prev) => (prev === key ? null : key));
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <StatusBar style="light" backgroundColor={RED} />
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} hitSlop={8}>
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>FAQ</Text>
          <TouchableOpacity hitSlop={8}>
            <Ionicons name="notifications" size={24} color="#fff" />
          </TouchableOpacity>
        </View>

        {/* Body */}
        <ScrollView
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.pageTitle}>Frequently Asked{"\n"}Questions</Text>

          {CATEGORIES.map((cat) => (
            <View key={cat.id} style={styles.section}>
              {/* Category header */}
              <View style={styles.catHeader}>
                <View
                  style={[styles.catAccent, { backgroundColor: cat.accent }]}
                />
                <Text style={styles.catTitle}>{cat.title}</Text>
              </View>

              {/* FAQ items */}
              {cat.items.map((item, idx) => {
                const key = `${cat.id}-${idx}`;
                const isOpen = openKey === key;
                return (
                  <TouchableOpacity
                    key={key}
                    style={[styles.card, isOpen && styles.cardOpen]}
                    activeOpacity={0.8}
                    onPress={() => toggleItem(key)}
                  >
                    <View style={styles.cardRow}>
                      <View
                        style={[
                          styles.iconCircle,
                          isOpen && { backgroundColor: cat.accent },
                        ]}
                      >
                        <Ionicons
                          name={isOpen ? "remove" : "add"}
                          size={16}
                          color={isOpen ? "#fff" : "#555"}
                        />
                      </View>
                      <Text
                        style={[
                          styles.question,
                          isOpen && { color: DARK, fontWeight: "700" },
                        ]}
                      >
                        {item.q}
                      </Text>
                    </View>
                    {isOpen && (
                      <View
                        style={[
                          styles.answerWrapper,
                          { borderLeftColor: cat.accent },
                        ]}
                      >
                        <Text style={styles.answer}>{item.a}</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: RED },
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
    paddingBottom: 100,
  },
  pageTitle: {
    color: DARK,
    fontSize: 26,
    fontWeight: "bold",
    lineHeight: 34,
    marginBottom: 24,
  },

  section: {
    marginBottom: 24,
  },
  catHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  catAccent: {
    width: 4,
    height: 18,
    borderRadius: 2,
    marginRight: 8,
  },
  catTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#222",
  },

  card: {
    backgroundColor: "#fff",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
  },
  cardOpen: {
    shadowOpacity: 0.14,
    elevation: 5,
  },
  cardRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  iconCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#F0F0F0",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
    flexShrink: 0,
  },
  question: {
    flex: 1,
    fontSize: 14,
    color: "#333",
    lineHeight: 20,
  },

  answerWrapper: {
    marginTop: 10,
    paddingLeft: 12,
    borderLeftWidth: 3,
    borderLeftColor: RED,
    marginLeft: 36,
  },
  answer: {
    fontSize: 13,
    color: "#555",
    lineHeight: 20,
  },
});
