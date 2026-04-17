import React from "react";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function FirstAidScreen() {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#FFEDED" }} edges={["top"]}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ fontSize: 18, fontWeight: "bold", color: "#361717" }}>
          First-Aid Guides
        </Text>
      </View>
    </SafeAreaView>
  );
}
