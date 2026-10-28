import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { ScreenHeader } from "@/components/screen-header";
import { SectionLabel, SettingsGroup } from "@/components/settings-list";
import { Palette as P } from "@/constants/theme";

const OPTIONS = [
  { key: "partial", label: "Partial Obstruction" },
  { key: "complete", label: "Complete Obstruction" },
] as const;

export default function ChokingGuidesScreen() {
  const router = useRouter();

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <ScreenHeader title="Choking" onBack={() => router.back()} />

      <ScrollView
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
      >
        <SectionLabel title="Choose type" />
        <SettingsGroup>
          {OPTIONS.map((opt) => (
            <TouchableOpacity
              key={opt.key}
              style={styles.row}
              activeOpacity={0.7}
              onPress={() => {
                if (opt.key === "partial") router.push("/choking-partial");
                if (opt.key === "complete") router.push("/choking-complete");
              }}
            >
              <Text style={styles.cardLabel}>{opt.label}</Text>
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
    paddingHorizontal: 16,
    minHeight: 64,
  },
  cardLabel: {
    flex: 1,
    fontSize: 17,
    fontWeight: "600",
    color: P.ink,
  },
});
