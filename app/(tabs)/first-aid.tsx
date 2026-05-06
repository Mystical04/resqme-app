import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React from "react";
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import bloodicon from "@/assets/images/bloodicon.png";
import burnicon from "@/assets/images/burnicon.png";
import chokeicon from "@/assets/images/chokeicon.png";
import cpricon from "@/assets/images/cpricon.png";
import seizureicon from "@/assets/images/seizureicon.png";

const RED = "#DE2B2B";
const CREAM = "#FFEDED";
const DARK = "#361717";

const GUIDES = [
  {
    key: "cpr",
    title: "CPR Guides",
    desc: "For an unconscious person who is not breathing or has no pulse. Start these steps immediately.",
    icon: cpricon,
  },
  {
    key: "bleeding",
    title: "Bleeding Guides",
    desc: "For deep cuts or wounds with continuous, heavy blood loss. Act fast to apply pressure.",
    icon: bloodicon,
  },
  {
    key: "seizures",
    title: "Seizures Guides",
    desc: "For someone experiencing sudden, uncontrolled body movements.",
    icon: seizureicon,
  },
  {
    key: "choking",
    title: "Choking",
    desc: "For someone clutching their throat who cannot cough, speak, or breathe.",
    icon: chokeicon,
  },
  {
    key: "burns",
    title: "Burns",
    desc: "For severe skin damage caused by heat, fire, or chemicals. Act quickly to cool the area and prevent swelling.",
    icon: burnicon,
  },
] as const;

const ROUTES: Partial<Record<string, string>> = {
  cpr: "/cpr-guides",
  bleeding: "/bleeding-guides",
  seizures: "/seizures-guides",
  choking: "/choking-guides",
  burns: "/burns-guides",
};

export default function FirstAidScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <StatusBar style="light" backgroundColor={RED} />
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <View style={{ width: 24 }} />
          <Text style={styles.headerTitle}>First Aid Guides</Text>
          <View style={styles.headerRight}>
            <TouchableOpacity onPress={() => router.push("/citations")} hitSlop={8} style={styles.infoBtn}>
              <Text style={styles.infoBtnText}>i</Text>
            </TouchableOpacity>
            <TouchableOpacity hitSlop={8}>
              <Ionicons name="notifications" size={24} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Body */}
        <ScrollView
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.sectionTitle}>First Aid Guides</Text>

          {GUIDES.map((guide) => (
            <TouchableOpacity
              key={guide.key}
              style={styles.card}
              activeOpacity={0.75}
              onPress={() => {
                const route = ROUTES[guide.key];
                if (route) router.push(route as never);
              }}
            >
              <Image
                source={guide.icon}
                style={styles.cardIcon}
                resizeMode="contain"
              />
              <View style={styles.cardText}>
                <Text style={styles.cardTitle}>{guide.title}</Text>
                <Text style={styles.cardDesc} numberOfLines={2}>
                  {guide.desc}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#BBBBBB" />
            </TouchableOpacity>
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
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  infoBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  infoBtnText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 15,
  },

  body: {
    padding: 16,
    paddingBottom: 100,
  },
  sectionTitle: {
    color: DARK,
    fontSize: 22,
    fontWeight: "bold",
    marginBottom: 16,
  },

  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 4,
    minHeight: 72,
  },
  cardIcon: {
    width: 40,
    height: 40,
    marginRight: 12,
    flexShrink: 0,
  },
  cardText: {
    flex: 1,
    marginRight: 8,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#070707",
    marginBottom: 2,
  },
  cardDesc: {
    fontSize: 12,
    color: "#555",
    lineHeight: 17,
  },
});
