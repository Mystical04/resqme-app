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

import iconBaby from "@/assets/images/iconbaby.png";
import iconChildren from "@/assets/images/iconchildren.png";
import iconAdult from "@/assets/images/seizureicon.png";

const RED = "#DE2B2B";
const CREAM = "#FFEDED";
const DARK = "#361717";

const GUIDES = [
  {
    key: "adult",
    label: "Adult",
    icon: iconAdult,
  },
  {
    key: "child",
    label: "Child",
    icon: iconChildren,
  },
  {
    key: "baby",
    label: "Baby",
    icon: iconBaby,
  },
] as const;

export default function CprGuidesScreen() {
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
          <Text style={styles.headerTitle}>CPR</Text>
          <TouchableOpacity hitSlop={8}>
            <Ionicons name="notifications" size={24} color="#fff" />
          </TouchableOpacity>
        </View>

        {/* Body */}
        <ScrollView
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.pageTitle}>Cardiopulmonary Resuscitation</Text>

          {GUIDES.map((guide) => (
            <TouchableOpacity
              key={guide.key}
              style={styles.card}
              activeOpacity={0.75}
              onPress={() => {
                if (guide.key === "adult") router.push("/cpr-adult");
                if (guide.key === "child") router.push("/cpr-child");
                if (guide.key === "baby") router.push("/cpr-baby");
              }}
            >
              <Image
                source={guide.icon}
                style={styles.cardIcon}
                resizeMode="contain"
              />
              <Text style={styles.cardLabel}>{guide.label}</Text>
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

  body: {
    padding: 16,
    paddingBottom: 40,
  },
  pageTitle: {
    color: DARK,
    fontSize: 22,
    fontWeight: "bold",
    marginBottom: 20,
  },

  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 14,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 4,
    minHeight: 72,
  },
  cardIcon: {
    width: 44,
    height: 44,
    marginRight: 16,
    flexShrink: 0,
  },
  cardLabel: {
    flex: 1,
    fontSize: 20,
    fontWeight: "600",
    color: "#070707",
  },
});
