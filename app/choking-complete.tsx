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

import step1 from "@/assets/images/Choking2-guides/step1.png";
import step2 from "@/assets/images/Choking2-guides/step2.png";
import step3 from "@/assets/images/Choking2-guides/step3.png";
import step4 from "@/assets/images/Choking2-guides/step4.png";
import step5 from "@/assets/images/Choking2-guides/step5.png";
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
    title: "Five Back Blows",
    detail:
      "Stand to the side and slightly behind the person. Support their chest with one hand and lean them forward. Using the heel of your other hand, deliver up to five firm back blows between the shoulder blades. Check the mouth after each blow — if the object becomes visible, remove it carefully with your fingers. Stop as soon as the blockage clears.",
    image: step1,
  },
  {
    num: 2,
    title: "Five Chest Thrusts",
    detail:
      "If back blows do not clear the obstruction, perform up to five chest thrusts. Stand behind the person, place one fist (thumb-side in) against the centre of their breastbone, and cover it with your other hand. Pull sharply inward and upward. Check the mouth after each thrust. Alternate five back blows and five chest thrusts until the object is expelled or the person loses consciousness.",
    image: step2,
  },
  {
    num: 3,
    title: "Begin CPR",
    detail:
      "If the person becomes unconscious, call 999 immediately, then lower them carefully to the ground. Begin CPR: give 30 chest compressions at the centre of the chest, pushing down at least 5 cm at a rate of 100–120 per minute. After 30 compressions, tilt the head back, lift the chin, and attempt 2 rescue breaths. Before each rescue breath, look into the mouth and remove any visible object — do not perform blind finger sweeps.",
    image: step3,
  },
  {
    num: 4,
    title: "Continue CPR",
    detail:
      "Continue cycles of 30 chest compressions and 2 rescue breaths without interruption. Check for a visible obstruction before each rescue breath attempt. Do not stop CPR until: the person shows signs of life (normal breathing, movement), a trained responder or paramedic takes over, or you are too exhausted to continue. If an AED is available, apply it as soon as possible.",
    image: step4,
  },
  {
    num: 5,
    title: "Find Medical Assistance",
    detail:
      "Even if the obstruction is successfully cleared, always seek medical evaluation afterwards. Call 999 if the person does not recover consciousness, is not breathing normally, or shows signs of distress. Chest thrusts and back blows can cause internal injuries that require professional assessment, even when there are no obvious external signs of trauma.",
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

export default function ChokingCompleteScreen() {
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
            <Text style={styles.heroTitle}>Complete Obstruction</Text>
            <Text style={styles.heroSub}>
              5 steps to help someone with a complete airway obstruction who
              cannot breathe, speak, or cough
            </Text>

            <View style={styles.factsRow}>
              <View style={styles.factItem}>
                <Text style={styles.factValue}>5</Text>
                <Text style={styles.factLabel}>back blows</Text>
              </View>
              <View style={styles.factDivider} />
              <View style={styles.factItem}>
                <Text style={styles.factValue}>5</Text>
                <Text style={styles.factLabel}>chest thrusts</Text>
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
              This guide is for reference only. If the person loses
              consciousness,{" "}
              <Text style={{ fontWeight: "700" }}>call 999 immediately</Text>{" "}
              and begin CPR.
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
