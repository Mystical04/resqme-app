import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { CERT_SHORT, type CertType } from "@/convex/certLabels";
import { Palette as P } from "@/constants/theme";

/** Green "Verified · Nurse · BLS · PALS" pill listing every credential an admin approved. */
export function VerifiedBadge({ types }: { types: CertType[] }) {
  if (types.length === 0) return null;
  const label = `Verified · ${types.map((t) => CERT_SHORT[t]).join(" · ")}`;
  return (
    <View style={styles.pill} accessible accessibilityLabel={`${label}. Checked by the ResQMe admin.`}>
      <Ionicons name="shield-checkmark" size={12} color={P.green} />
      <Text style={styles.text} numberOfLines={2}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    backgroundColor: P.greenTint,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    flexShrink: 1,
  },
  text: { fontSize: 12, fontWeight: "600", color: P.green, flexShrink: 1 },
});
