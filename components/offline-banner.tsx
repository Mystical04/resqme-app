import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useIsOffline } from "@/hooks/use-is-offline";

// App-wide notice shown while the connection to the ResQMe server is lost
export function OfflineBanner() {
  const insets = useSafeAreaInsets();
  const offline = useIsOffline();
  if (!offline) return null;

  return (
    <View pointerEvents="none" style={[styles.banner, { top: insets.top + 4 }]}>
      <Ionicons name="cloud-offline-outline" size={14} color="#fff" />
      <Text style={styles.text}>No connection — reconnecting. SOS can still be sent by SMS or 999.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: "absolute",
    left: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(7,7,7,0.88)",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    zIndex: 1000,
    elevation: 20,
  },
  text: { flex: 1, color: "#fff", fontSize: 12 },
});
