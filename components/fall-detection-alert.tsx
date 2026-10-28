import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFallDetection } from "@/context/fall-detection-context";
import { Palette as P } from "@/constants/theme";

const RED = P.red;

export function FallDetectionAlert() {
  const { isAlertVisible, countdown, dismissFallAlert } = useFallDetection();

  return (
    <Modal
      visible={isAlertVisible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => dismissFallAlert(false)}
    >
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.iconWrap}>
            <Ionicons name="warning" size={44} color={RED} />
          </View>

          <Text style={styles.title}>Fall Detected</Text>
          <Text style={styles.message}>
            ResQMe detected a fall.{"\n"}Are you in a dire situation?
          </Text>

          <View style={styles.timerWrap}>
            <Text style={styles.timerText}>
              Auto-broadcasting SOS in{" "}
              <Text style={styles.timerCount}>{countdown}s</Text>
            </Text>
          </View>

          <View style={styles.btnRow}>
            <TouchableOpacity
              style={[styles.btn, styles.noBtn]}
              onPress={() => dismissFallAlert(false)}
              activeOpacity={0.8}
            >
              <Text style={[styles.btnText, styles.noBtnText]}>No, I'm OK</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.btn, styles.yesBtn]}
              onPress={() => dismissFallAlert(true)}
              activeOpacity={0.8}
            >
              <Text style={[styles.btnText, styles.yesBtnText]}>Yes, SOS</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 28,
  },
  card: {
    backgroundColor: P.surface,
    borderRadius: 20,
    padding: 28,
    width: "100%",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 12,
  },
  iconWrap: {
    backgroundColor: P.redTint,
    borderRadius: 50,
    width: 80,
    height: 80,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    color: P.ink,
    marginBottom: 10,
  },
  message: {
    fontSize: 15,
    color: P.textSecondary,
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 16,
  },
  timerWrap: {
    backgroundColor: P.redTint,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginBottom: 24,
  },
  timerText: {
    fontSize: 13,
    color: P.textSecondary,
  },
  timerCount: {
    color: RED,
    fontWeight: "700",
  },
  btnRow: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
  },
  btn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  noBtn: { backgroundColor: P.background },
  yesBtn: { backgroundColor: RED },
  btnText: { fontSize: 15, fontWeight: "700" },
  noBtnText: { color: P.ink },
  yesBtnText: { color: P.surface },
});
