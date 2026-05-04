import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React from "react";
import * as WebBrowser from "expo-web-browser";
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

type Citation = {
  title: string;
  author: string;
  year: string;
  url: string;
};

type Section = {
  category: string;
  accent: string;
  items: Citation[];
};

const CITATIONS: Section[] = [
  {
    category: "CPR",
    accent: RED,
    items: [
      {
        title: "Basic Life Support Training Manual (Second Edition)",
        author: "Ministry of Health Malaysia",
        year: "2023",
        url: "https://www.moh.gov.my/images/04-penerbitan/garis-panduan-kkm/BLS%20TRAINING%20MANUAL%20Second%20Edition%20PDF%202023.pdf",
      },
      {
        title: "CPR — Cardiopulmonary Resuscitation",
        author: "Gleneagles Hospital Malaysia",
        year: "2024",
        url: "https://gleneagles.com.my/accident-emergency/cpr",
      },
      {
        title: "Paediatric CPR — Core Feature",
        author: "Institut Jantung Negara (National Heart Institute)",
        year: "2025",
        url: "https://www.ijn.com.my/wp-content/uploads/2025/06/4.-Core-Feature-Paediatric-CPR-_compressed.pdf",
      },
    ],
  },
  {
    category: "Bleeding",
    accent: RED,
    items: [
      {
        title: "Wound Dressing, Bandaging & Soft Tissue Injuries",
        author: "St John Ambulance Malaysia (Penang)",
        year: "2018",
        url: "http://nea.sjampenang.org.my/wp-content/uploads/2018/04/Wound-Dressing-Bandaging-Soft-Tissue-Injuries.pdf",
      },
    ],
  },
  {
    category: "Seizures",
    accent: RED,
    items: [
      {
        title: "Guidelines for the Management of Epilepsy in Malaysia",
        author: "Malaysian Neurological Association",
        year: "2010",
        url: "https://www.neuro.org.my/assets/guideline/2010Epilepsy.pdf",
      },
    ],
  },
];

export default function CitationsScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <StatusBar style="light" backgroundColor={RED} />
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} hitSlop={8}>
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Citations</Text>
          <TouchableOpacity hitSlop={8}>
            <Ionicons name="notifications" size={24} color="#fff" />
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.pageTitle}>Sources &{"\n"}References</Text>
          <Text style={styles.intro}>
            All first aid content in this app is based on official guidelines
            from recognised medical authorities.
          </Text>

          {CITATIONS.map((section) => (
            <View key={section.category} style={styles.section}>
              <View style={styles.catHeader}>
                <View style={[styles.catAccent, { backgroundColor: section.accent }]} />
                <Text style={styles.catTitle}>{section.category}</Text>
              </View>

              {section.items.map((item, idx) => (
                <View key={idx} style={styles.card}>
                  <View style={styles.cardBody}>
                    <Text style={styles.citationTitle}>{item.title}</Text>
                    <Text style={styles.citationMeta}>
                      {item.author} · {item.year}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.linkBtn}
                    activeOpacity={0.75}
                    onPress={() => WebBrowser.openBrowserAsync(item.url)}
                  >
                    <Ionicons name="open-outline" size={14} color={RED} />
                    <Text style={styles.linkText}>View Source</Text>
                  </TouchableOpacity>
                </View>
              ))}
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
    paddingBottom: 60,
  },
  pageTitle: {
    color: DARK,
    fontSize: 26,
    fontWeight: "bold",
    lineHeight: 34,
    marginBottom: 8,
  },
  intro: {
    fontSize: 13,
    color: "#666",
    lineHeight: 20,
    marginBottom: 28,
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
    padding: 14,
    marginBottom: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
  },
  cardBody: {
    marginBottom: 10,
  },
  citationTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#111",
    lineHeight: 20,
    marginBottom: 4,
  },
  citationMeta: {
    fontSize: 12,
    color: "#888",
  },
  linkBtn: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "#FFF0F0",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    gap: 5,
  },
  linkText: {
    fontSize: 12,
    fontWeight: "600",
    color: RED,
  },
});
