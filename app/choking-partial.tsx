import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useState } from "react";
import {
  Image,
  ImageSourcePropType,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import step1 from "@/assets/images/Choking-guides/step1.png";
import step2 from "@/assets/images/Choking-guides/step2.png";
import step3 from "@/assets/images/Choking-guides/step3.png";
import step4 from "@/assets/images/Choking-guides/step4.png";
import step5 from "@/assets/images/Choking-guides/step5.png";
import { ScreenHeader } from "@/components/screen-header";
import { Palette as P } from "@/constants/theme";

type Step = {
  num: number;
  title: string;
  detail: string;
  image: ImageSourcePropType;
};

const STEPS: Step[] = [
  {
    num: 1,
    title: "Assure the Victim",
    detail:
      "Stay calm and reassure the person. Encourage them to keep breathing slowly and to cough forcefully — a strong cough is the most effective way to clear a partial obstruction. Do not slap their back if they can still breathe, speak, or cough effectively.",
    image: step1,
  },
  {
    num: 2,
    title: "Regularly Check Vital Signs",
    detail:
      "Monitor the person's breathing, colour, and level of consciousness. Watch for signs that the obstruction is worsening — weak or silent cough, high-pitched breathing sounds (stridor), bluish lips, or loss of consciousness. Note the time the choking began.",
    image: step2,
  },
  {
    num: 3,
    title: "Start CPR if Unconscious",
    detail:
      "If the person becomes unresponsive, lower them carefully to the ground. Call 999 immediately. Begin CPR — 30 chest compressions followed by 2 rescue breaths. Before each rescue breath, look into the mouth and remove any visible object. Continue CPR until emergency services arrive.",
    image: step3,
  },
  {
    num: 4,
    title: "If Breathing, No Back Blows",
    detail:
      "For a partial obstruction where the person is still breathing, speaking, or coughing, do NOT give back blows or abdominal thrusts — these interventions are reserved for complete obstructions. Interfering with a partial obstruction can convert it into a complete blockage.",
    image: step4,
  },
  {
    num: 5,
    title: "Find Medical Attention",
    detail:
      "Even if the object is expelled, always seek medical evaluation afterwards. Call 999 if the person cannot breathe, the cough becomes silent, or they lose consciousness. Internal injury from the obstruction or from any first-aid manoeuvres should be assessed by a healthcare professional.",
    image: step5,
  },
];

function StepCard({
  step,
  isOpen,
  onToggle,
  isLast,
  onImagePress,
}: {
  step: Step;
  isOpen: boolean;
  onToggle: () => void;
  isLast: boolean;
  onImagePress: (img: ImageSourcePropType) => void;
}) {
  return (
    <View style={styles.stepRow}>
      <View style={styles.leftCol}>
        <View style={[styles.numBadge, isOpen && styles.numBadgeOpen]}>
          <Text style={[styles.numText, isOpen && styles.numTextOpen]}>{step.num}</Text>
        </View>
        {!isLast && <View style={styles.connector} />}
      </View>

      <View style={styles.rightCol}>
        <TouchableOpacity
          onPress={onToggle}
          style={[styles.card, isOpen && styles.cardOpen]}
          activeOpacity={0.85}
        >
          <View style={styles.cardHeader}>
            <Text style={[styles.stepTitle, { flex: 1, marginRight: 8 }]}>{step.title}</Text>
            <Ionicons
              name={isOpen ? "chevron-up" : "chevron-down"}
              size={15}
              color={P.textTertiary}
            />
          </View>

          {isOpen && (
            <View style={styles.expandContent}>
              <TouchableOpacity
                onPress={() => onImagePress(step.image)}
                activeOpacity={0.85}
                style={styles.imageWrapper}
              >
                <Image
                  source={step.image}
                  style={styles.stepImage}
                  resizeMode="contain"
                />
                <View style={styles.zoomHint}>
                  <Ionicons name="expand-outline" size={14} color="#fff" />
                </View>
              </TouchableOpacity>
              <Text style={styles.detail}>{step.detail}</Text>
            </View>
          )}
        </TouchableOpacity>
        {!isLast && <View style={{ height: 8 }} />}
      </View>
    </View>
  );
}

export default function ChokingPartialScreen() {
  const router = useRouter();
  const [openStep, setOpenStep] = useState<number | null>(1);
  const [fullscreenImage, setFullscreenImage] = useState<ImageSourcePropType | null>(null);

  function toggleStep(num: number) {
    setOpenStep((prev) => (prev === num ? null : num));
  }

  return (
    <View style={styles.safe}>
      <StatusBar style="dark" />
      <View style={styles.container}>
        <ScreenHeader title="Choking" onBack={() => router.back()} />

        <ScrollView
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.hero}>
            <Text style={styles.heroEyebrow}>First Aid</Text>
            <Text style={styles.heroTitle}>Partial Obstruction</Text>
            <Text style={styles.heroSub}>
              5 steps to help someone with a partial airway obstruction who can
              still breathe or cough
            </Text>

            <View style={styles.factsRow}>
              <View style={styles.factItem}>
                <Text style={styles.factValue}>Breathe</Text>
                <Text style={styles.factLabel}>& cough</Text>
              </View>
              <View style={styles.factDivider} />
              <View style={styles.factItem}>
                <Text style={styles.factValue}>No</Text>
                <Text style={styles.factLabel}>back blows</Text>
              </View>
              <View style={styles.factDivider} />
              <View style={styles.factItem}>
                <Text style={styles.factValue}>CPR if</Text>
                <Text style={styles.factLabel}>unconscious</Text>
              </View>
            </View>
          </View>

          <View style={styles.stepsSection}>
            {STEPS.map((step, idx) => (
              <StepCard
                key={step.num}
                step={step}
                isOpen={openStep === step.num}
                onToggle={() => toggleStep(step.num)}
                isLast={idx === STEPS.length - 1}
                onImagePress={(img) => setFullscreenImage(img)}
              />
            ))}
          </View>

          <View style={styles.warningBox}>
            <Ionicons
              name="warning"
              size={18}
              color={P.amber}
              style={{ marginRight: 8, flexShrink: 0, marginTop: 1 }}
            />
            <Text style={styles.warningText}>
              This guide is for reference only. If the obstruction becomes
              complete or the person loses consciousness,{" "}
              <Text style={{ fontWeight: "700" }}>call 999 immediately</Text>.
            </Text>
          </View>
        </ScrollView>
      </View>

      <Modal
        visible={!!fullscreenImage}
        transparent
        animationType="fade"
        onRequestClose={() => setFullscreenImage(null)}
      >
        <View style={styles.fsOverlay}>
          <TouchableOpacity
            style={styles.fsClose}
            onPress={() => setFullscreenImage(null)}
            hitSlop={12}
          >
            <Ionicons name="close" size={28} color="#fff" />
          </TouchableOpacity>
          {fullscreenImage && (
            <Image source={fullscreenImage} style={styles.fsImage} resizeMode="contain" />
          )}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: P.background },
  container: { flex: 1, backgroundColor: P.background },

  body: {
    paddingBottom: 40,
  },

  hero: {
    backgroundColor: P.surface,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: P.border,
  },
  heroEyebrow: {
    color: P.red,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    marginBottom: 4,
  },
  heroTitle: {
    color: P.ink,
    fontSize: 26,
    fontWeight: "700",
    marginBottom: 6,
  },
  heroSub: {
    color: P.textSecondary,
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 16,
  },
  factsRow: {
    flexDirection: "row",
    backgroundColor: P.background,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  factItem: {
    flex: 1,
    alignItems: "center",
  },
  factValue: {
    color: P.ink,
    fontSize: 16,
    fontWeight: "700",
  },
  factLabel: {
    color: P.textSecondary,
    fontSize: 12,
    marginTop: 2,
    textAlign: "center",
  },
  factDivider: {
    width: 1,
    backgroundColor: P.border,
    marginHorizontal: 4,
  },

  stepsSection: {
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 8,
  },

  stepRow: {
    flexDirection: "row",
  },
  leftCol: {
    width: 44,
    alignItems: "center",
    paddingTop: 12,
  },
  numBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: P.redTint,
    alignItems: "center",
    justifyContent: "center",
  },
  numBadgeOpen: {
    backgroundColor: P.red,
  },
  numText: {
    color: P.red,
    fontSize: 14,
    fontWeight: "700",
  },
  numTextOpen: {
    color: P.surface,
  },
  connector: {
    flex: 1,
    width: 2,
    backgroundColor: P.border,
    marginTop: 4,
  },

  rightCol: {
    flex: 1,
  },

  card: {
    backgroundColor: P.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: P.border,
    padding: 14,
  },
  cardOpen: {
    borderColor: P.textTertiary,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  stepTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: P.ink,
    lineHeight: 22,
  },

  expandContent: {
    marginTop: 12,
  },
  imageWrapper: {
    marginBottom: 12,
  },
  stepImage: {
    width: "100%",
    height: 200,
    borderRadius: 10,
    backgroundColor: P.background,
  },
  zoomHint: {
    position: "absolute",
    bottom: 8,
    right: 8,
    backgroundColor: "rgba(0,0,0,0.45)",
    borderRadius: 6,
    padding: 4,
  },
  detail: {
    fontSize: 15,
    color: P.ink,
    lineHeight: 24,
  },

  warningBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: P.amberTint,
    borderRadius: 12,
    padding: 14,
    marginHorizontal: 16,
    marginBottom: 16,
  },
  warningText: {
    flex: 1,
    fontSize: 14,
    color: P.ink,
    lineHeight: 21,
  },

  fsOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.92)",
    alignItems: "center",
    justifyContent: "center",
  },
  fsClose: {
    position: "absolute",
    top: 48,
    right: 20,
    zIndex: 10,
  },
  fsImage: {
    width: "100%",
    height: "80%",
  },
});
