import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "convex/react";
import { useVideoPlayer, VideoView } from "expo-video";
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

function timeAgo(ms: number) {
  const min = Math.round((Date.now() - ms) / 60000);
  return min < 1 ? "just now" : `${min} min ago`;
}

type Tab = "medical" | "surroundings";

/**
 * One button in the responder's drawer for everything about the victim, so the map stays clear:
 * it opens a full screen with the Medical ID and the victim's surroundings videos.
 */
export function VictimDetailsRow({ alertId }: { alertId: Id<"alerts"> | undefined }) {
  const insets = useSafeAreaInsets();
  const medical = useQuery(api.alerts.getVictimMedical, alertId ? { alertId } : "skip");
  const clips = useQuery(api.alertMedia.list, alertId ? { alertId } : "skip") ?? [];
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("medical");
  // Videos the responder hasn't looked at yet get a red dot
  const [seenClips, setSeenClips] = useState(0);
  const newClips = clips.length > seenClips;

  if (!medical) return null;

  function openTab(t: Tab) {
    setTab(t);
    if (t === "surroundings") setSeenClips(clips.length);
  }

  // Most urgent facts first, so the row alone is useful at a glance
  const summary = medical.filled
    ? [
        medical.bloodType && `Blood ${medical.bloodType}`,
        medical.allergy && `Allergy: ${medical.allergy}`,
        medical.medicalCondition && medical.medicalCondition,
      ].filter(Boolean).join(" · ") || "No critical medical info given"
    : "Medical ID not filled in by the victim";

  return (
    <>
      <TouchableOpacity
        style={styles.row}
        onPress={() => { openTab(newClips ? "surroundings" : "medical"); setOpen(true); }}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={`Victim details. ${medical.doNotResuscitate ? "Do not resuscitate. " : ""}${summary}. ${clips.length} surroundings video${clips.length !== 1 ? "s" : ""}.`}
        accessibilityHint="Opens the victim's medical information and surroundings videos"
      >
        <View style={styles.rowIcon}>
          <Ionicons name="person" size={20} color={P.red} />
        </View>
        <View style={styles.rowText}>
          <View style={styles.rowTitleLine}>
            <Text style={styles.rowTitle}>Victim details</Text>
            {medical.doNotResuscitate && (
              <View style={styles.dnrBadge}>
                <Text style={styles.dnrBadgeText}>DNR</Text>
              </View>
            )}
            {clips.length > 0 && (
              <View style={[styles.videoBadge, newClips && styles.videoBadgeNew]}>
                <Ionicons name="videocam" size={11} color={newClips ? P.surface : P.ink} />
                <Text style={[styles.videoBadgeText, newClips && { color: P.surface }]}>
                  {newClips ? "New video" : clips.length}
                </Text>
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
            <Text style={styles.headerTitle} accessibilityRole="header">Victim details</Text>
            <TouchableOpacity
              onPress={() => setOpen(false)}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Close victim details"
              hitSlop={8}
            >
              <Ionicons name="close" size={24} color={P.ink} />
            </TouchableOpacity>
          </View>

          {/* Tabs */}
          <View style={styles.tabs} accessibilityRole="tablist">
            {([["medical", "Medical ID", "medkit"], ["surroundings", `Surroundings (${clips.length})`, "videocam"]] as const).map(
              ([key, label, icon]) => {
                const active = tab === key;
                return (
                  <TouchableOpacity
                    key={key}
                    style={[styles.tab, active && styles.tabActive]}
                    onPress={() => openTab(key)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                  >
                    <Ionicons name={icon} size={16} color={active ? P.surface : P.ink} />
                    <Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>
                    {key === "surroundings" && newClips && !active && <View style={styles.dot} />}
                  </TouchableOpacity>
                );
              },
            )}
          </View>

          {tab === "surroundings" ? (
            <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
              <View style={styles.banner}>
                <Ionicons name="eye" size={20} color={P.amber} />
                <Text style={styles.bannerText}>
                  Watch and listen for landmarks: shop or building names, signs, road names, announcements, traffic.
                  The victim&apos;s phone records these during the SOS; the newest is last.
                </Text>
              </View>
              {clips.length === 0 ? (
                <Text style={styles.empty}>
                  No video yet. The victim&apos;s phone records their surroundings during the SOS.
                  Videos appear here by themselves.
                </Text>
              ) : (
                clips.map((c, i) => (
                  <View key={c._id} style={styles.clip}>
                    <Text style={styles.clipTitle}>Video {i + 1}</Text>
                    <Text style={styles.clipMeta}>Up to 30 s with sound · sent {timeAgo(c.uploadedAt)}</Text>
                    {c.url && <ClipPlayer url={c.url} />}
                  </View>
                ))
              )}
            </ScrollView>
          ) : (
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
          )}
        </View>
      </Modal>
    </>
  );
}

// Plays in the app (no download); tap the video for controls, sound and full screen
function ClipPlayer({ url }: { url: string }) {
  const player = useVideoPlayer(url);
  return <VideoView player={player} style={styles.video} contentFit="contain" nativeControls />;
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

  videoBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: P.border,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  videoBadgeNew: { backgroundColor: P.red },
  videoBadgeText: { fontSize: 11, fontWeight: "700", color: P.ink },

  tabs: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: P.surface,
    borderBottomWidth: 1,
    borderBottomColor: P.border,
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: P.border,
  },
  tabActive: { backgroundColor: P.ink, borderColor: P.ink },
  tabText: { fontSize: 14, fontWeight: "600", color: P.ink },
  tabTextActive: { color: P.surface },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: P.red },

  empty: { fontSize: 15, lineHeight: 22, color: P.textSecondary, textAlign: "center", marginTop: 24 },
  clip: {
    backgroundColor: P.surface,
    borderRadius: 12,
    padding: 14,
  },
  video: { width: "100%", height: 260, borderRadius: 8, backgroundColor: "#000", marginTop: 10 },
  clipTitle: { fontSize: 16, fontWeight: "600", color: P.ink },
  clipMeta: { fontSize: 13, color: P.textSecondary, marginTop: 2 },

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
