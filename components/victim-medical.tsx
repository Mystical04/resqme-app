import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "convex/react";
import React, { useState } from "react";
import { Linking, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Palette as P } from "@/constants/theme";

const NOT_PROVIDED = "Not provided";

function yesNo(v: boolean | null) {
  return v === null ? null : v ? "Yes" : "No";
}

/** Victim's Medical ID for an accepted responder: a summary row that opens the full details. */
export function VictimMedicalRow({ alertId }: { alertId: Id<"alerts"> | undefined }) {
  const insets = useSafeAreaInsets();
  const medical = useQuery(api.alerts.getVictimMedical, alertId ? { alertId } : "skip");
  const [open, setOpen] = useState(false);

  if (!medical) return null;

  // Most urgent facts first, so the row alone is useful at a glance
  const summary = medical.filled
    ? [
        medical.bloodType && `Blood ${medical.bloodType}`,
        medical.allergy && `Allergy: ${medical.allergy}`,
        medical.medicalCondition && medical.medicalCondition,
      ].filter(Boolean).join(" · ") || "No critical info given"
    : "Not filled in by the victim";

  return (
    <>
      <TouchableOpacity
        style={styles.row}
        onPress={() => setOpen(true)}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={`Victim medical ID. ${medical.doNotResuscitate ? "Do not resuscitate. " : ""}${summary}`}
        accessibilityHint="Opens the victim's full medical information"
      >
        <View style={styles.rowIcon}>
          <Ionicons name="medkit" size={20} color={P.red} />
        </View>
        <View style={styles.rowText}>
          <View style={styles.rowTitleLine}>
            <Text style={styles.rowTitle}>Medical ID</Text>
            {medical.doNotResuscitate && (
              <View style={styles.dnrBadge}>
                <Text style={styles.dnrBadgeText}>DNR</Text>
              </View>
            )}
          </View>
          <Text style={[styles.rowSummary, !medical.filled && styles.muted]} numberOfLines={1}>{summary}</Text>
        </View>
        <Text style={styles.rowView}>View</Text>
        <Ionicons name="chevron-forward" size={18} color={P.textTertiary} />
      </TouchableOpacity>

      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={[styles.modal, { paddingTop: insets.top }]}>
          <View style={styles.header}>
            <Text style={styles.headerTitle} accessibilityRole="header">Victim Medical ID</Text>
            <TouchableOpacity
              onPress={() => setOpen(false)}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Close medical ID"
              hitSlop={8}
            >
              <Ionicons name="close" size={24} color={P.ink} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
            {!medical.filled && (
              <View style={styles.banner}>
                <Ionicons name="information-circle" size={20} color={P.amber} />
                <Text style={styles.bannerText}>
                  The victim hasn&apos;t filled in their Medical ID. If you can, ask them or a bystander about
                  allergies, conditions and medication.
                </Text>
              </View>
            )}

            {medical.doNotResuscitate && (
              <View style={[styles.banner, styles.dnrBanner]}>
                <Ionicons name="alert-circle" size={20} color={P.red} />
                <Text style={[styles.bannerText, { color: P.red, fontWeight: "700" }]}>Do not resuscitate (DNR)</Text>
              </View>
            )}

            <Section title="Critical info">
              <Item label="Blood type" value={medical.bloodType} critical />
              <Item label="Allergies" value={medical.allergy} critical />
              <Item label="Medical conditions" value={medical.medicalCondition} critical />
              {medical.full && <Item label="Current medications" value={medical.currentMedications} critical />}
            </Section>

            <Section title="Notes for responders">
              <Item label="Notes" value={medical.emergencyMedicalNotes} />
            </Section>

            <Section title="About the victim">
              <Item label="Age" value={medical.age !== null ? String(medical.age) : null} />
              <Item label="Gender" value={medical.gender} />
              {medical.full && <Item label="Height" value={medical.height && `${medical.height} cm`} />}
              {medical.full && <Item label="Weight" value={medical.weight && `${medical.weight} kg`} />}
            </Section>

            <Section title="Directives">
              <Item label="Do not resuscitate" value={yesNo(medical.doNotResuscitate)} />
              {medical.full && <Item label="Organ donor" value={yesNo(medical.organDonor)} />}
            </Section>

            {medical.full ? (
              <Section title="Medical care">
                <Item label="Doctor" value={medical.primaryDoctorName} />
                <Item
                  label="Doctor's phone"
                  value={medical.primaryDoctorPhone}
                  onPress={medical.primaryDoctorPhone ? () => Linking.openURL(`tel:${medical.primaryDoctorPhone}`) : undefined}
                />
                <Item label="Preferred hospital" value={medical.preferredHospital} />
              </Section>
            ) : (
              <View style={styles.locked} accessible>
                <Ionicons name="lock-closed" size={18} color={P.textSecondary} />
                <Text style={styles.lockedText}>
                  Medication, height and weight, organ donor, doctor and hospital are only shown to verified responders.
                  Get verified in Account → Verified responder.
                </Text>
              </View>
            )}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} accessibilityRole="header">{title}</Text>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

function Item({ label, value, critical, onPress }: {
  label: string;
  value: string | null;
  critical?: boolean;
  onPress?: () => void;
}) {
  const body = (
    <>
      <Text style={styles.itemLabel}>{label}</Text>
      <Text style={[styles.itemValue, critical && value ? styles.critical : null, !value && styles.muted, onPress && styles.link]}>
        {value || NOT_PROVIDED}
      </Text>
    </>
  );
  return onPress ? (
    <TouchableOpacity style={styles.item} onPress={onPress} accessibilityRole="button" accessibilityLabel={`Call doctor, ${value}`}>
      {body}
    </TouchableOpacity>
  ) : (
    <View style={styles.item} accessible accessibilityLabel={`${label}: ${value || NOT_PROVIDED}`}>
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    backgroundColor: P.background,
    borderRadius: 14,
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginBottom: 14,
    gap: 10,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: P.redTint,
    alignItems: "center",
    justifyContent: "center",
  },
  rowText: { flex: 1 },
  rowTitleLine: { flexDirection: "row", alignItems: "center", gap: 6 },
  rowTitle: { fontSize: 15, fontWeight: "600", color: P.ink },
  rowSummary: { fontSize: 13, color: P.textSecondary, marginTop: 2 },
  rowView: { fontSize: 14, fontWeight: "600", color: P.red },
  dnrBadge: { backgroundColor: P.red, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 },
  dnrBadgeText: { color: P.surface, fontSize: 11, fontWeight: "700" },

  modal: { flex: 1, backgroundColor: P.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: P.surface,
    borderBottomWidth: 1,
    borderBottomColor: P.border,
  },
  headerTitle: { fontSize: 18, fontWeight: "700", color: P.ink },
  closeBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  content: { padding: 16, gap: 18 },

  banner: {
    flexDirection: "row",
    gap: 10,
    backgroundColor: P.amberTint,
    borderRadius: 12,
    padding: 12,
  },
  dnrBanner: { backgroundColor: P.redTint, alignItems: "center" },
  bannerText: { flex: 1, fontSize: 14, lineHeight: 20, color: P.ink },

  locked: { flexDirection: "row", gap: 10, backgroundColor: P.surface, borderRadius: 12, padding: 14 },
  lockedText: { flex: 1, fontSize: 14, lineHeight: 20, color: P.textSecondary },

  section: { gap: 8 },
  sectionTitle: { fontSize: 13, fontWeight: "700", color: P.textSecondary, textTransform: "uppercase" },
  card: { backgroundColor: P.surface, borderRadius: 12, paddingHorizontal: 14 },
  item: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: P.border },
  itemLabel: { fontSize: 13, color: P.textSecondary, marginBottom: 2 },
  itemValue: { fontSize: 16, color: P.ink },
  critical: { fontWeight: "700", color: P.red },
  muted: { color: P.textTertiary, fontStyle: "italic", fontWeight: "400" },
  link: { color: "#1A73E8", textDecorationLine: "underline" },
});
