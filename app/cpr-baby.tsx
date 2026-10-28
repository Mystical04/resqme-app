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

import step1 from "@/assets/images/Cpr_baby/step1.png";
import step2 from "@/assets/images/Cpr_baby/step2.png";
import step3 from "@/assets/images/Cpr_baby/step3.png";
import step4 from "@/assets/images/Cpr_baby/step4.png";
import step5 from "@/assets/images/Cpr_baby/step5.png";
import step6 from "@/assets/images/Cpr_baby/step6.png";
import step7 from "@/assets/images/Cpr_baby/step7.png";
import step8 from "@/assets/images/Cpr_baby/step8.png";
import step9 from "@/assets/images/Cpr_baby/step9.png";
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
    title: "Check for Danger",
    detail:
      "Scan the scene for any hazards before approaching. Your safety comes first — never become an additional victim. Only approach the baby when the area is confirmed safe.",
    image: step1,
  },
  {
    num: 2,
    title: "Check for Response",
    detail:
      "Tap the sole of the baby's foot and call out to them. Never shake a baby. If there is no response, the baby is unresponsive. Shout for help from nearby people immediately.",
    image: step2,
  },
  {
    num: 3,
    title: "Open the Airway",
    detail:
      "Place one hand on the forehead and one finger under the chin. Tilt the head to a neutral position — do NOT tilt back as far as with an adult. A baby's airway is easily blocked by over-extension.",
    image: step3,
  },
  {
    num: 4,
    title: "Check for Breathing",
    detail:
      "Look for chest rise, listen for breath sounds, and feel for air on your cheek for up to 10 seconds. Occasional gasping is NOT normal breathing. If not breathing normally, begin CPR immediately.",
    image: step4,
  },
  {
    num: 5,
    title: "Call 999",
    detail:
      'Call 999 or direct a bystander: "You — call 999 now!" If you are alone, give 5 cycles of CPR (about 2 minutes) before calling. Return to CPR immediately after the call.',
    image: step5,
  },
  {
    num: 6,
    title: "Position Your Fingers",
    detail:
      "Place the baby on a firm, flat surface. Position two fingers — your middle and ring fingers — on the centre of the chest, just below the nipple line. Keep your other hand on the baby's forehead to maintain the airway.",
    image: step6,
  },
  {
    num: 7,
    title: "30 Chest Compressions",
    detail:
      "Press down approximately 4 cm (about one-third of the chest depth) using two fingers. Release fully after each compression. Maintain a rate of 110–160 compressions per minute — fast and firm but gentle.",
    image: step7,
  },
  {
    num: 8,
    title: "2 Rescue Breaths",
    detail:
      "Cover both the baby's mouth and nose with your mouth to form a seal. Give 2 tiny, gentle puffs lasting about 1 second each — just enough to see the chest rise. Avoid blowing too hard as this can cause lung damage.",
    image: step8,
  },
  {
    num: 9,
    title: "Continue Until Help Arrives",
    detail:
      "Repeat the 30:2 cycle of compressions and rescue breaths continuously until: emergency services take over, the baby starts breathing normally, a paediatric AED is ready to use, or you are physically unable to continue.",
    image: step9,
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

export default function CprBabyScreen() {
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
        <ScreenHeader title="CPR" onBack={() => router.back()} />

        <ScrollView
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.hero}>
            <Text style={styles.heroEyebrow}>Baby</Text>
            <Text style={styles.heroTitle}>CPR Steps</Text>
            <Text style={styles.heroSub}>
              9 critical steps to perform cardiopulmonary resuscitation on a
              baby (under 1 year old)
            </Text>

            <View style={styles.factsRow}>
              <View style={styles.factItem}>
                <Text style={styles.factValue}>110–160</Text>
                <Text style={styles.factLabel}>beats / min</Text>
              </View>
              <View style={styles.factDivider} />
              <View style={styles.factItem}>
                <Text style={styles.factValue}>~4 cm</Text>
                <Text style={styles.factLabel}>depth</Text>
              </View>
              <View style={styles.factDivider} />
              <View style={styles.factItem}>
                <Text style={styles.factValue}>30 : 2</Text>
                <Text style={styles.factLabel}>ratio</Text>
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
              This guide is for reference only. Always{" "}
              <Text style={{ fontWeight: "700" }}>call 999 first</Text>. CPR
              buys time — professional medical care is essential.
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
