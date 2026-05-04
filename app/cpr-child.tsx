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
import { SafeAreaView } from "react-native-safe-area-context";

import step1 from "@/assets/images/Cpr_child/step1.png";
import step2 from "@/assets/images/Cpr_child/step2.png";
import step3 from "@/assets/images/Cpr_child/step3.png";
import step4 from "@/assets/images/Cpr_child/step4.png";
import step5 from "@/assets/images/Cpr_child/step5.png";
import step6 from "@/assets/images/Cpr_child/step6.png";
import step7 from "@/assets/images/Cpr_child/step7.png";
import step8 from "@/assets/images/Cpr_child/step8.png";
import step9 from "@/assets/images/Cpr_child/step9.png";

const RED = "#DE2B2B";
const CREAM = "#FFEDED";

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
      "Scan the scene for hazards such as traffic, fire, electricity, or unstable structures. Your safety is the priority — never become an additional victim. Only approach the child when the scene is confirmed safe.",
    image: step1,
  },
  {
    num: 2,
    title: "Check for Response",
    detail:
      'Tap the child\'s shoulders firmly and call their name or ask loudly "Are you okay?" If there is no response, the child is unresponsive. Shout for help from nearby bystanders immediately.',
    image: step2,
  },
  {
    num: 3,
    title: "Open the Airway",
    detail:
      "Place one hand on the forehead and two fingers under the bony part of the chin. Gently tilt the head back to a neutral-to-slight sniffing position to open the airway. Avoid over-extending the neck.",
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
      'Call 999 or direct a bystander: "You — call 999 now!" Ask another person to locate an AED suitable for children. If alone, give 5 cycles of CPR first before calling, then return to CPR immediately.',
    image: step5,
  },
  {
    num: 6,
    title: "Position Your Hands",
    detail:
      "Kneel beside the child. For older children, use the heel of one hand on the lower half of the breastbone; for younger children, use two fingers. Keep fingers raised off the ribs.",
    image: step6,
  },
  {
    num: 7,
    title: "30 Chest Compressions",
    detail:
      "Compress the chest to at least one-third of its depth (approximately 5 cm). Use straight arms and release fully after each compression without losing hand contact. Maintain a rate of 100–120 compressions per minute.",
    image: step7,
  },
  {
    num: 8,
    title: "2 Rescue Breaths",
    detail:
      "Tilt the head back and pinch the nose shut. Seal your lips around the mouth and give a gentle breath lasting 1 second — just enough to see the chest rise. Give 2 breaths, then immediately return to compressions.",
    image: step8,
  },
  {
    num: 9,
    title: "Continue Until Help Arrives",
    detail:
      "Repeat the 30:2 cycle of compressions and rescue breaths continuously until: emergency services take over, the child starts breathing normally, a paediatric AED is ready to use, or you are physically unable to continue.",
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
          <Text style={styles.numText}>{step.num}</Text>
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
              color="#aaa"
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

export default function CprChildScreen() {
  const router = useRouter();
  const [openStep, setOpenStep] = useState<number | null>(1);
  const [fullscreenImage, setFullscreenImage] = useState<ImageSourcePropType | null>(null);

  function toggleStep(num: number) {
    setOpenStep((prev) => (prev === num ? null : num));
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <StatusBar style="light" backgroundColor={RED} />
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} hitSlop={8}>
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>CPR</Text>
          <TouchableOpacity hitSlop={8}>
            <Ionicons name="notifications" size={24} color="#fff" />
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.hero}>
            <Text style={styles.heroEyebrow}>Child / Teenager</Text>
            <Text style={styles.heroTitle}>CPR Steps</Text>
            <Text style={styles.heroSub}>
              9 critical steps to perform cardiopulmonary resuscitation on a
              child or teenager (ages 1–17)
            </Text>

            <View style={styles.factsRow}>
              <View style={styles.factItem}>
                <Text style={styles.factValue}>100–120</Text>
                <Text style={styles.factLabel}>beats / min</Text>
              </View>
              <View style={styles.factDivider} />
              <View style={styles.factItem}>
                <Text style={styles.factValue}>~5 cm</Text>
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
              color="#E06C1A"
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: RED },
  container: { flex: 1, backgroundColor: CREAM },

  header: {
    backgroundColor: RED,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 16,
  },
  headerTitle: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "bold",
    flex: 1,
    textAlign: "center",
  },

  body: {
    paddingBottom: 40,
  },

  hero: {
    backgroundColor: RED,
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  heroEyebrow: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 13,
    fontWeight: "600",
    letterSpacing: 1.5,
    textTransform: "uppercase",
    marginBottom: 2,
  },
  heroTitle: {
    color: "#fff",
    fontSize: 30,
    fontWeight: "800",
    marginBottom: 6,
  },
  heroSub: {
    color: "rgba(255,255,255,0.82)",
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 16,
  },
  factsRow: {
    flexDirection: "row",
    backgroundColor: "rgba(0,0,0,0.18)",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  factItem: {
    flex: 1,
    alignItems: "center",
  },
  factValue: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
  },
  factLabel: {
    color: "rgba(255,255,255,0.65)",
    fontSize: 11,
    marginTop: 2,
  },
  factDivider: {
    width: 1,
    backgroundColor: "rgba(255,255,255,0.25)",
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
    paddingTop: 10,
  },
  numBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: RED,
    alignItems: "center",
    justifyContent: "center",
  },
  numBadgeOpen: {
    shadowColor: RED,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 6,
    elevation: 6,
  },
  numText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "700",
  },
  connector: {
    flex: 1,
    width: 2,
    backgroundColor: "#F5BFBF",
    marginTop: 4,
  },

  rightCol: {
    flex: 1,
  },

  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 4,
    elevation: 2,
  },
  cardOpen: {
    borderWidth: 1.5,
    borderColor: RED + "40",
    shadowOpacity: 0.13,
    elevation: 5,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  stepTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111",
  },

  expandContent: {
    marginTop: 12,
  },
  imageWrapper: {
    marginBottom: 10,
  },
  stepImage: {
    width: "100%",
    height: 200,
    borderRadius: 8,
    backgroundColor: "#f8f8f8",
  },
  zoomHint: {
    position: "absolute",
    bottom: 8,
    right: 8,
    backgroundColor: "rgba(0,0,0,0.45)",
    borderRadius: 4,
    padding: 4,
  },
  detail: {
    fontSize: 13,
    color: "#444",
    lineHeight: 20,
  },

  warningBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#FFF3E0",
    borderRadius: 10,
    padding: 14,
    marginHorizontal: 16,
    marginBottom: 16,
    borderLeftWidth: 3,
    borderLeftColor: "#E06C1A",
  },
  warningText: {
    flex: 1,
    fontSize: 13,
    color: "#5A3500",
    lineHeight: 19,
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
