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

import { ScreenHeader } from "@/components/screen-header";
import { TourButton, useTour } from "@/components/tour";
import { Palette as P } from "@/constants/theme";
import { EMERGENCY_NUMBER, callEmergency } from "@/utils/sos";

import bloodicon from "@/assets/images/bloodicon.png";
import burnicon from "@/assets/images/burnicon.png";
import chokeicon from "@/assets/images/chokeicon.png";
import cpricon from "@/assets/images/cpricon.png";
import seizureicon from "@/assets/images/seizureicon.png";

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
  const tour = useTour([
    { key: "call", title: "Call 999 first", text: "For anything life-threatening, tap here to call 999, then follow a guide while you wait." },
    { key: "guides", title: "Guides", text: "Pick the situation. Each guide shows short steps with pictures. Tap a step to open it." },
    { key: "sources", title: "Sources", text: "See where the first aid steps come from." },
  ]);

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <ScreenHeader
        title="First aid guides"
        subtitle="Step-by-step help until responders arrive"
        right={
          <>
            <TouchableOpacity
              ref={tour.target("sources")}
              onPress={() => router.push("/citations")}
              style={styles.iconBtn}
              accessibilityLabel="Sources"
            >
              <Ionicons name="information-circle-outline" size={23} color={P.ink} />
            </TouchableOpacity>
            <TourButton onPress={tour.start} />
          </>
        }
      />

      <ScrollView {...tour.scrollProps} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {/* First aid never replaces emergency services */}
        <TouchableOpacity ref={tour.target("call")} style={styles.callout} onPress={callEmergency} activeOpacity={0.8}>
          <View style={styles.calloutIcon}>
            <Ionicons name="call" size={16} color={P.surface} />
          </View>
          <Text style={styles.calloutText}>
            Life-threatening? <Text style={styles.calloutStrong}>Call {EMERGENCY_NUMBER} first</Text>, then follow a guide.
          </Text>
          <Ionicons name="chevron-forward" size={18} color={P.red} />
        </TouchableOpacity>

        <Text style={styles.sectionLabel}>Guides</Text>
        <View ref={tour.target("guides")} collapsable={false} style={styles.listCard}>
          {GUIDES.map((guide, index) => (
            <TouchableOpacity
              key={guide.key}
              style={[styles.row, index > 0 && styles.rowBorder]}
              activeOpacity={0.7}
              onPress={() => {
                const route = ROUTES[guide.key];
                if (route) router.push(route as never);
              }}
            >
              <View style={styles.iconTile}>
                <Image source={guide.icon} style={styles.icon} resizeMode="contain" />
              </View>
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>{guide.title}</Text>
                <Text style={styles.rowDesc} numberOfLines={2}>
                  {guide.desc}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={P.textTertiary} />
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
      {tour.overlay}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: P.background },
  iconBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },

  body: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 110 },

  callout: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: P.redTint,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  calloutIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: P.red,
    alignItems: "center",
    justifyContent: "center",
  },
  calloutText: { flex: 1, fontSize: 13, color: P.ink, lineHeight: 18 },
  calloutStrong: { fontWeight: "700", color: P.red },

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
  row: { flexDirection: "row", alignItems: "center", gap: 14, padding: 14 },
  rowBorder: { borderTopWidth: 1, borderTopColor: P.border },
  iconTile: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: P.background,
    alignItems: "center",
    justifyContent: "center",
  },
  icon: { width: 30, height: 30 },
  rowText: { flex: 1 },
  rowTitle: { fontSize: 15, fontWeight: "600", color: P.ink, marginBottom: 2 },
  rowDesc: { fontSize: 13, color: P.textSecondary, lineHeight: 18 },
});
