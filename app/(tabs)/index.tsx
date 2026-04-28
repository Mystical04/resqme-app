import { useAuth } from "@clerk/clerk-expo";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { useRouter } from "expo-router";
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

import { api } from "@/convex/_generated/api";
import { useQuery } from "convex/react";

import emergencyIcon from "@/assets/images/emergency_icon.png";
import emergencyPersonIcon from "@/assets/images/emergency_person_icon.png";
import faqIcon from "@/assets/images/faq_icon.png";
import firstAidIcon from "@/assets/images/first-aid.png";
import medicalCardIcon from "@/assets/images/medical_card_icon.png";
import socialIcon from "@/assets/images/social_icon.png";

function relativeTime(ts: number | undefined | null): string {
  if (!ts) return "Never";
  const diff = Math.floor((Date.now() - ts) / 1000); // seconds ago
  if (diff < 60) return "Just now";
  if (diff < 3600) {
    const m = Math.floor(diff / 60);
    return `${m} minute${m !== 1 ? "s" : ""} ago`;
  }
  if (diff < 86400) {
    const h = Math.floor(diff / 3600);
    return `${h} hour${h !== 1 ? "s" : ""} ago`;
  }
  const d = Math.floor(diff / 86400);
  return `${d} day${d !== 1 ? "s" : ""} ago`;
}

const RED = "#DE2B2B";
const CREAM = "#FFEDED";
const DARK = "#361717";

const QUICK_ITEMS = [
  { key: "faq", label: "FAQ", icon: faqIcon },
  { key: "contacts", label: "Emergency\nContacts", icon: emergencyPersonIcon },
  { key: "firstaid", label: "First Aid\nGuides", icon: firstAidIcon },
  { key: "facility", label: "Health\nFacilities", icon: socialIcon },
  { key: "medid", label: "Medical ID", icon: medicalCardIcon },
  { key: "history", label: "Emergency\nHistory", icon: emergencyIcon },
];

export default function HomeScreen() {
  const { signOut } = useAuth();
  const router = useRouter();
  const convexUser = useQuery(api.users.getCurrentUser);
  const displayEmail = convexUser?.email ?? "User";

  return (
    <SafeAreaView style={styles.safeAreaTop} edges={["top"]}>
      <StatusBar style="light" backgroundColor={RED} />
      <View style={styles.container}>
        {/* ── Header ── */}
        <View style={styles.header}>
          <View style={{ flex: 1, marginRight: 8 }}>
            <Text style={styles.headerRole}>ResQMe User</Text>
            <Text
              style={styles.headerName}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              Hello, {displayEmail}
            </Text>
            <Text style={styles.headerSub}>
              Last Login: {relativeTime(convexUser?.lastLoginAt)}
            </Text>
          </View>
          <View style={styles.headerRight}>
            <TouchableOpacity>
              <Ionicons name="notifications" size={24} color="#fff" />
            </TouchableOpacity>
            {/* TEMP: logout button for testing */}
            <TouchableOpacity
              onPress={() => signOut()}
              style={{
                backgroundColor: "#fff",
                borderRadius: 8,
                paddingHorizontal: 10,
                paddingVertical: 6,
              }}
            >
              <Text style={{ color: RED, fontWeight: "bold", fontSize: 12 }}>
                Log Out
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Scrollable body ── */}
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Carousel placeholder */}
          <View style={styles.carouselCard} />

          {/* Carousel dots */}
          <View style={styles.dotsRow}>
            {[0, 1, 2, 3, 4].map((i) => (
              <View key={i} style={[styles.dot, i === 0 && styles.dotActive]} />
            ))}
          </View>

          {/* Quick-access grid */}
          <View style={styles.gridCard}>
            <View style={styles.menuGrid}>
              {QUICK_ITEMS.map((item) => (
                <TouchableOpacity
                  key={item.key}
                  style={styles.menuItem}
                  onPress={() => {
                    if (item.key === "medid")          router.push("/medical-id");
                    else if (item.key === "contacts")  router.push("/(tabs)/contacts");
                    else if (item.key === "firstaid")  router.push("/(tabs)/first-aid");
                    else if (item.key === "history")   router.push("/emergency-history");
                  }}
                >
                  <Image
                    source={item.icon}
                    style={styles.menuIcon}
                    resizeMode="contain"
                  />
                  <Text style={styles.menuLabel}>{item.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.divider} />
            <TouchableOpacity style={styles.seeAllBtn}>
              <Text style={styles.seeAllText}>See All</Text>
            </TouchableOpacity>
          </View>

          {/* Health Bulletins */}
          <Text style={styles.sectionTitle}>Health Bulletins</Text>
          <View style={styles.bulletinsCard}>
            <View style={styles.bulletinsPlaceholder} />
            <View style={styles.readMoreRow}>
              <TouchableOpacity>
                <Text style={styles.readMoreText}>Read More</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={{ height: 16 }} />
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeAreaTop: {
    flex: 1,
    backgroundColor: RED,
  },
  container: {
    flex: 1,
    backgroundColor: CREAM,
  },

  // Header
  header: {
    backgroundColor: RED,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 16,
  },
  headerRole: { color: "#FFFFFF", fontSize: 10 },
  headerName: { color: "#FFFFFF", fontSize: 13, fontWeight: "bold" },
  headerSub: { color: "#FFFFFF", fontSize: 10 },
  headerRight: { flexDirection: "row", alignItems: "center", gap: 10 },
  helpText: { color: "#FFFFFF", fontSize: 16, fontWeight: "bold" },
  bellIcon: { width: 34, height: 34 },

  // Scroll
  scroll: { flex: 1 },
  scrollContent: { padding: 14 },

  // Carousel
  carouselCard: {
    height: 160,
    backgroundColor: "#BBB8B8",
    borderRadius: 11,
  },
  dotsRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 10,
    marginBottom: 16,
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#BBB8B8",
  },
  dotActive: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: RED,
  },

  // Quick-access grid card
  gridCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 11,
    paddingTop: 8,
    marginBottom: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
  menuGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 4,
    paddingBottom: 4,
  },
  menuItem: {
    width: "33.33%",
    alignItems: "center",
    paddingVertical: 12,
  },
  menuIcon: { width: 48, height: 48, marginBottom: 6 },
  menuLabel: { color: DARK, fontSize: 12, textAlign: "center", lineHeight: 16 },
  divider: { height: 1, backgroundColor: "#E0E0E0", marginHorizontal: 12 },
  seeAllBtn: { alignItems: "center", paddingVertical: 12 },
  seeAllText: { color: DARK, fontSize: 15, fontWeight: "bold" },

  // Health Bulletins
  sectionTitle: {
    color: DARK,
    fontSize: 15,
    fontWeight: "bold",
    marginBottom: 10,
  },
  bulletinsCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 11,
    overflow: "hidden",
  },
  bulletinsPlaceholder: { height: 120, backgroundColor: "#BBB8B8" },
  readMoreRow: {
    alignItems: "flex-end",
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  readMoreText: { color: "#0077FF", fontSize: 15, fontWeight: "bold" },
});
