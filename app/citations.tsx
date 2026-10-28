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

import { ScreenHeader } from "@/components/screen-header";
import { Palette as P } from "@/constants/theme";

type Citation = {
  title: string;
  author: string;
  year: string;
  url: string;
};

type Section = {
  category: string;
  items: Citation[];
};

const CITATIONS: Section[] = [
  {
    category: "CPR",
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
    <View style={styles.container}>
      <StatusBar style="dark" />
      <ScreenHeader
        title="Sources & references"
        subtitle="Where our first aid guidance comes from"
        onBack={() => router.back()}
      />

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={styles.intro}>
          <Ionicons name="shield-checkmark-outline" size={20} color={P.green} />
          <Text style={styles.introText}>
            All first aid content in this app is based on official guidelines from recognised
            medical authorities.
          </Text>
        </View>

        {CITATIONS.map((section) => (
          <View key={section.category}>
            <Text style={styles.sectionLabel}>{section.category}</Text>
            <View style={styles.listCard}>
              {section.items.map((item, idx) => (
                <TouchableOpacity
                  key={idx}
                  style={[styles.row, idx > 0 && styles.rowBorder]}
                  activeOpacity={0.7}
                  onPress={() => WebBrowser.openBrowserAsync(item.url).catch(() => {})}
                  accessibilityLabel={`Open source: ${item.title}`}
                >
                  <View style={styles.rowText}>
                    <Text style={styles.citationTitle}>{item.title}</Text>
                    <Text style={styles.citationMeta}>
                      {item.author} · {item.year}
                    </Text>
                  </View>
                  <Ionicons name="open-outline" size={18} color={P.textTertiary} />
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: P.background },
  body: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 60 },

  intro: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    backgroundColor: P.greenTint,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  introText: { flex: 1, fontSize: 13, color: P.ink, lineHeight: 19 },

  sectionLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: P.textTertiary,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    marginTop: 28,
    marginBottom: 10,
  },
  listCard: {
    backgroundColor: P.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: P.border,
    overflow: "hidden",
  },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  rowBorder: { borderTopWidth: 1, borderTopColor: P.border },
  rowText: { flex: 1 },
  citationTitle: { fontSize: 14, fontWeight: "600", color: P.ink, lineHeight: 20, marginBottom: 3 },
  citationMeta: { fontSize: 12, color: P.textTertiary },
});
