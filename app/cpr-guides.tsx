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

import iconBaby from "@/assets/images/iconbaby.png";
import iconChildren from "@/assets/images/iconchildren.png";
import iconAdult from "@/assets/images/seizureicon.png";
import { ScreenHeader } from "@/components/screen-header";
import { SectionLabel, SettingsGroup } from "@/components/settings-list";
import { Palette as P } from "@/constants/theme";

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
    <View style={styles.container}>
      <StatusBar style="dark" />
      <ScreenHeader
        title="CPR"
        subtitle="Cardiopulmonary resuscitation"
        onBack={() => router.back()}
      />

      <ScrollView
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
      >
        <SectionLabel title="Choose age group" />
        <SettingsGroup>
          {GUIDES.map((guide) => (
            <TouchableOpacity
              key={guide.key}
              style={styles.row}
              activeOpacity={0.7}
              onPress={() => {
                if (guide.key === "adult") router.push("/cpr-adult");
                if (guide.key === "child") router.push("/cpr-child");
                if (guide.key === "baby") router.push("/cpr-baby");
              }}
            >
              <View style={styles.iconTile}>
                <Image
                  source={guide.icon}
                  style={styles.cardIcon}
                  resizeMode="contain"
                />
              </View>
              <Text style={styles.cardLabel}>{guide.label}</Text>
              <Ionicons name="chevron-forward" size={18} color={P.textTertiary} />
            </TouchableOpacity>
          ))}
        </SettingsGroup>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: P.background },

  body: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },

  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 68,
  },
  iconTile: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: P.background,
    alignItems: "center",
    justifyContent: "center",
  },
  cardIcon: {
    width: 30,
    height: 30,
  },
  cardLabel: {
    flex: 1,
    fontSize: 17,
    fontWeight: "600",
    color: P.ink,
  },
});
