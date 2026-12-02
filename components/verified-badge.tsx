import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { CERT_LABELS, type CertType } from "@/convex/certLabels";
import { Palette as P } from "@/constants/theme";

/** Green "Verified · Doctor" pill for a responder whose certificate an admin approved. */
export function VerifiedBadge({ type }: { type: CertType }) {
  const label = `Verified · ${CERT_LABELS[type]}`;
  return (
    <View style={styles.pill} accessible accessibilityLabel={`${label}. Certificate checked by the ResQMe admin.`}>
      <Ionicons name="shield-checkmark" size={12} color={P.green} />
      <Text style={styles.text} numberOfLines={1}>{label}</Text>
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
