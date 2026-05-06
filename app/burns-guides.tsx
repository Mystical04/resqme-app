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

import step1 from "@/assets/images/Burns-guides/step1.png";
import step2 from "@/assets/images/Burns-guides/step2.png";
import step3 from "@/assets/images/Burns-guides/step3.png";
import step4 from "@/assets/images/Burns-guides/step4.png";
import step5 from "@/assets/images/Burns-guides/step5.png";
import step6 from "@/assets/images/Burns-guides/step6.png";
import step7 from "@/assets/images/Burns-guides/step7.png";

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
    title: "Cool Under Running Water",
    detail:
      "Hold the burned area under cool (not cold) running water for at least 10–20 minutes. This reduces pain, limits tissue damage, and prevents the burn from deepening. Do not use ice, ice packs, butter, or toothpaste — these trap heat or introduce bacteria and will worsen the injury.",
    image: step1,
  },
  {
    num: 2,
    title: "Remove Hot or Wet Clothing",
    detail:
      "Carefully remove any clothing or footwear from around the burn — but only if it is not stuck to the skin. Hot or wet fabric retains heat and continues to burn tissue. Do not pull fabric that has adhered to the wound; leave it in place and let medical professionals remove it.",
    image: step2,
  },
  {
    num: 3,
    title: "Remove Jewellery and Tight Items",
    detail:
      "Remove rings, watches, bracelets, and any tight clothing near the burn site before swelling begins. Swelling from a burn can make these impossible to remove later and may restrict blood flow, causing additional injury to the surrounding tissue.",
    image: step3,
  },
  {
    num: 4,
    title: "Watch for Signs of Shock",
    detail:
      "If the person becomes pale, cold, or clammy, feels faint or dizzy, or has a rapid weak pulse, lay them down and elevate their legs (unless the burn is on the legs or face). Shock can develop rapidly after a serious burn. Call 999 immediately if you suspect shock.",
    image: step4,
  },
  {
    num: 5,
    title: "For Large or Serious Burns",
    detail:
      "Call 999 immediately if the burn is larger than the palm of the victim's hand, or if it affects the face, hands, feet, genitals, or major joints. Do not attempt to treat large or deep burns yourself — they require emergency hospital care. Keep the person warm and still while waiting for help.",
    image: step5,
  },
  {
    num: 6,
    title: "Apply Dressing and Light Bandage",
    detail:
      "Cover the burn loosely with a sterile non-adhesive dressing, or clean cling film laid flat (do not wrap). A light bandage can hold the dressing in place. Do not wrap tightly — pressure on a burn causes pain and can impede circulation and worsen swelling.",
    image: step6,
  },
  {
    num: 7,
    title: "Do Not Apply Creams or Ointments",
    detail:
      "Do not apply butter, toothpaste, ice, or any cream, oil, or ointment to the burn. These trap heat inside the wound, introduce bacteria, and interfere with medical assessment. Only cool running water and sterile, non-adhesive dressings are appropriate for initial burn first aid.",
    image: step7,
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

export default function BurnsGuidesScreen() {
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
          <Text style={styles.headerTitle}>Burns</Text>
          <TouchableOpacity hitSlop={8}>
            <Ionicons name="notifications" size={24} color="#fff" />
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.hero}>
            <Text style={styles.heroEyebrow}>First Aid</Text>
            <Text style={styles.heroTitle}>Burns</Text>
            <Text style={styles.heroSub}>
              7 steps to treat a burn caused by heat, fire, or chemicals
            </Text>

            <View style={styles.factsRow}>
              <View style={styles.factItem}>
                <Text style={styles.factValue}>10 min</Text>
                <Text style={styles.factLabel}>cool water</Text>
              </View>
              <View style={styles.factDivider} />
              <View style={styles.factItem}>
                <Text style={styles.factValue}>No</Text>
                <Text style={styles.factLabel}>creams/ice</Text>
              </View>
              <View style={styles.factDivider} />
              <View style={styles.factItem}>
                <Text style={styles.factValue}>Call 999</Text>
                <Text style={styles.factLabel}>if large</Text>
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
              This guide is for reference only. For large, deep, or chemical
              burns,{" "}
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
