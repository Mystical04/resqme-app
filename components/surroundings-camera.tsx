import { Ionicons } from "@expo/vector-icons";
import { CameraView } from "expo-camera";
import React from "react";
import { Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { Palette as P } from "@/constants/theme";
import { CLIP_SECONDS } from "@/hooks/use-surroundings-recording";

type Props = {
  attachCamera: (view: CameraView | null) => void;
  muted: boolean;
  lyingFlat: boolean;
  onCameraReady: () => void;
  onMountError: () => void;
  onStop: () => void;
};

/** Live surroundings recording card: small back-camera preview, stops by itself at 30 s. */
export function SurroundingsCamera({ attachCamera, muted, lyingFlat, onCameraReady, onMountError, onStop }: Props) {
  return (
    <View style={styles.card} pointerEvents="auto">
      <CameraView
        ref={attachCamera}
        style={styles.preview}
        facing="back"
        mode="video"
        mute={muted}
        videoQuality={Platform.OS === "ios" ? "4:3" : "480p"}
        onCameraReady={onCameraReady}
        onMountError={onMountError}
      />
      <View style={styles.text}>
        <Text style={styles.title}>● Recording surroundings</Text>
        {lyingFlat && (
          <Text style={styles.warning}>Camera is facing the ground. Lift the phone and slowly turn around.</Text>
        )}
        <Text style={styles.hint}>
          {`Hold the phone up and slowly turn around: signs, shops, landmarks. Stops by itself after ${CLIP_SECONDS} s.`}
          {muted ? " No sound: microphone not allowed." : ""}
        </Text>
        <TouchableOpacity style={styles.stop} onPress={onStop} activeOpacity={0.8}>
          <Ionicons name="stop" size={14} color="#FFFFFF" />
          <Text style={styles.stopText}>Stop and send</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    gap: 10,
    backgroundColor: P.surface,
    borderRadius: 14,
    padding: 8,
    elevation: 4,
  },
  preview: { width: 90, height: 120, borderRadius: 10, overflow: "hidden" },
  text: { flex: 1, gap: 4, justifyContent: "center" },
  title: { fontSize: 13, fontWeight: "700", color: P.red },
  hint: { fontSize: 12, color: P.textSecondary },
  warning: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
    backgroundColor: P.red,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    overflow: "hidden",
  },
  stop: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    backgroundColor: P.red,
    borderRadius: 32,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginTop: 2,
  },
  stopText: { fontSize: 12, color: "#FFFFFF", fontWeight: "700" },
});
