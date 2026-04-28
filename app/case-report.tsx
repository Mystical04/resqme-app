import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useQuery } from "convex/react";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

const RED    = "#DE2B2B";
const GREEN  = "#0E7626";
const DARK   = "#131313";
const CARD   = "#2E2E2E";
const BORDER = "#636363";

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString("en-MY", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function formatDuration(ms: number): { min: number; sec: number } {
  const totalSec = Math.floor(Math.abs(ms) / 1000);
  return { min: Math.floor(totalSec / 60), sec: totalSec % 60 };
}

function formatDeltaLabel(ms: number, suffix: string): string {
  const { min, sec } = formatDuration(ms);
  if (min === 0) return `+${sec} sec ${suffix}`;
  return `+${min} min ${sec} sec ${suffix}`;
}

function formatResolvedDate(ts: number): string {
  const date = new Date(ts);
  const today = new Date();
  const timeStr = formatTime(ts);
  if (date.toDateString() === today.toDateString()) return `Today, ${timeStr}`;
  return `${date.toLocaleDateString("en-MY", { day: "numeric", month: "short" })}, ${timeStr}`;
}

const CATEGORY_LABEL: Record<string, string> = {
  medical:     "Medical Emergency",
  physical:    "Physical Assault",
  security:    "Security Threat",
  fire_hazard: "Fire Hazard",
  unsure:      "Emergency (Unsure)",
};

const CATEGORY_BADGE: Record<string, { bg: string; text: string }> = {
  medical:     { bg: "#FFC4A7", text: "#CC0000" },
  physical:    { bg: "#FFD0A7", text: "#8B3000" },
  security:    { bg: "#A7C4FF", text: "#001E8B" },
  fire_hazard: { bg: "#FFA7A7", text: "#8B0000" },
  unsure:      { bg: "#D0D0D0", text: "#333333" },
};

function InfoRow({
  label,
  badge,
  textValue,
  rightAlign,
}: {
  label: string;
  badge?: { text: string; bg: string; color: string };
  textValue?: string;
  rightAlign?: boolean;
}) {
  return (
    <View style={infoStyles.row}>
      <Text style={infoStyles.label}>{label}</Text>
      {badge ? (
        <View style={[infoStyles.badge, { backgroundColor: badge.bg }]}>
          <Text style={[infoStyles.badgeText, { color: badge.color }]}>{badge.text}</Text>
        </View>
      ) : (
        <Text
          style={[infoStyles.textValue, rightAlign && infoStyles.textRight]}
          numberOfLines={2}
        >
          {textValue ?? "—"}
        </Text>
      )}
    </View>
  );
}

function TimelineRow({
  dotColor,
  label,
  time,
  delta,
  isLast,
}: {
  dotColor: string;
  label: string;
  time: string;
  delta?: string;
  isLast?: boolean;
}) {
  return (
    <View style={tlStyles.row}>
      <View style={tlStyles.dotCol}>
        <View style={[tlStyles.dot, { backgroundColor: dotColor }]} />
        {!isLast && <View style={tlStyles.line} />}
      </View>
      <View style={tlStyles.content}>
        <Text style={tlStyles.label}>{label}</Text>
        {delta && <Text style={tlStyles.delta}>{delta}</Text>}
        <Text style={tlStyles.time}>{time}</Text>
      </View>
    </View>
  );
}

export default function CaseReportScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ alertId: string; back?: string }>();
  const alertId = params.alertId as Id<"alerts"> | undefined;
  const back = params.back === "1";

  const report = useQuery(api.alerts.getCaseReport, alertId ? { alertId } : "skip");
  const [locationName, setLocationName] = useState("Locating…");

  const caseId = "#" + (params.alertId ?? "").slice(-6).toUpperCase();

  useEffect(() => {
    if (!report?.latitude || !report?.longitude) return;
    Location.reverseGeocodeAsync({ latitude: report.latitude, longitude: report.longitude })
      .then((results) => {
        if (results.length > 0) {
          const r = results[0];
          setLocationName(r.name ?? r.street ?? r.district ?? r.city ?? "Unknown location");
        }
      })
      .catch(() => {});
  }, [report?.latitude, report?.longitude]);

  if (report === undefined) {
    return (
      <View style={[styles.root, styles.centered]}>
        <StatusBar style="light" />
        <ActivityIndicator color={RED} size="large" />
      </View>
    );
  }

  if (!report) {
    return (
      <View style={[styles.root, styles.centered]}>
        <StatusBar style="light" />
        <Text style={styles.errorText}>Report not found.</Text>
        <TouchableOpacity style={styles.homeBtn} onPress={() => router.replace("/(tabs)")}>
          <Text style={styles.homeBtnText}>Back to Home</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const { triggeredAt, respondedAt, arrivedAt, resolvedAt } = report;

  const totalDurationMs   = resolvedAt ? resolvedAt - triggeredAt : null;
  const responseTimeMs    = respondedAt ? respondedAt - triggeredAt : null;
  const acceptToArriveMs  = respondedAt && arrivedAt ? arrivedAt - respondedAt : null;
  const onSceneMs         = arrivedAt && resolvedAt ? resolvedAt - arrivedAt : null;

  const totalDuration = totalDurationMs ? formatDuration(totalDurationMs) : null;
  const responseTime  = responseTimeMs  ? formatDuration(responseTimeMs)  : null;
  const onSceneMin    = onSceneMs ? Math.round(onSceneMs / 60000) : null;

  const categoryKey   = report.type !== "fall_detected" ? (report.category ?? null) : null;
  const categoryLabel = categoryKey ? (CATEGORY_LABEL[categoryKey] ?? "Unknown") : null;
  const categoryBadge = categoryKey ? (CATEGORY_BADGE[categoryKey] ?? CATEGORY_BADGE.unsure) : null;
  const typeLabel     = report.type === "fall_detected" ? "Fall Detected SOS" : "Manual SOS";
  const resolvedDateStr = resolvedAt ? formatResolvedDate(resolvedAt) : "—";

  return (
    <View style={styles.root}>
      <StatusBar style="light" />

      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        {back ? (
          <TouchableOpacity onPress={() => router.back()} style={styles.headerSide} activeOpacity={0.7}>
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
        ) : (
          <View style={styles.headerSide} />
        )}
        <Text style={styles.headerTitle}>Case Report</Text>
        <View style={styles.headerSide} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Resolved banner */}
        <View style={styles.banner}>
          <View style={styles.bannerIcon}>
            <Text style={styles.bannerCheck}>✓</Text>
          </View>
          <View style={styles.bannerText}>
            <Text style={styles.bannerTitle}>Your emergency has been resolved</Text>
            <Text style={styles.bannerSub}>{resolvedDateStr}  {locationName}</Text>
          </View>
        </View>

        {/* Case ID card */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.sectionMuted}>Case ID</Text>
            <Text style={styles.sectionMuted}>{caseId}</Text>
          </View>
          <View style={styles.divider} />

          <InfoRow
            label="Emergency type"
            badge={categoryBadge && categoryLabel
              ? { text: categoryLabel, bg: categoryBadge.bg, color: categoryBadge.text }
              : undefined}
            textValue={categoryLabel ?? "—"}
          />
          <View style={styles.subDivider} />

          <InfoRow
            label="How it was triggered"
            badge={{ text: typeLabel, bg: "#99C0FF", color: "#1822E9" }}
          />
          <View style={styles.subDivider} />

          <InfoRow label="Location" textValue={locationName} rightAlign />
          <View style={styles.subDivider} />

          <InfoRow label="Shared with" textValue="—" rightAlign />
          <View style={styles.subDivider} />

          <InfoRow
            label="Final Status"
            badge={{ text: "Resolved", bg: "#66FF80", color: "#005B02" }}
          />
        </View>

        {/* Timeline card */}
        <View style={styles.card}>
          <Text style={styles.cardSectionTitle}>TIMELINE</Text>
          <View style={styles.divider} />

          <View style={styles.timeline}>
            <TimelineRow
              dotColor={RED}
              label="SOS triggered"
              time={formatTime(triggeredAt)}
              isLast={!respondedAt}
            />
            {respondedAt && (
              <TimelineRow
                dotColor="#FFBB47"
                label="Responder accepted"
                time={formatTime(respondedAt)}
                delta={responseTimeMs ? formatDeltaLabel(responseTimeMs, "after SOS") : undefined}
                isLast={!arrivedAt}
              />
            )}
            {arrivedAt && (
              <TimelineRow
                dotColor="#FF6B00"
                label="Responder arrived"
                time={formatTime(arrivedAt)}
                delta={acceptToArriveMs ? formatDeltaLabel(acceptToArriveMs, "after accepted") : undefined}
                isLast={!resolvedAt}
              />
            )}
            {resolvedAt && (
              <TimelineRow
                dotColor="#07D000"
                label="Case Resolved"
                time={formatTime(resolvedAt)}
                delta={onSceneMs ? formatDeltaLabel(onSceneMs, "on scene") : undefined}
                isLast
              />
            )}
          </View>
        </View>

        {/* Responder card */}
        {report.responderName && (
          <View style={styles.card}>
            <Text style={styles.cardSectionTitle}>RESPONDER</Text>
            <View style={styles.divider} />
            <View style={styles.responderRow}>
              <View style={styles.responderInfo}>
                <Text style={styles.responderName}>{report.responderName}</Text>
                {responseTimeMs && (
                  <Text style={styles.responderSub}>
                    {`Responded in ${formatDeltaLabel(responseTimeMs, "").replace("+", "").trim()}`}
                  </Text>
                )}
              </View>
              {onSceneMin !== null && (
                <View style={styles.onSceneBadge}>
                  <Text style={styles.onSceneText}>On scene {onSceneMin} min</Text>
                </View>
              )}
            </View>
          </View>
        )}

        {/* Stats row */}
        <View style={styles.statsRow}>
          <View style={[styles.statCard, { marginRight: 6 }]}>
            <Text style={styles.statLabel}>TOTAL DURATION</Text>
            {totalDuration ? (
              <>
                <Text style={styles.statBigNum}>{totalDuration.min}</Text>
                <Text style={styles.statUnit}>minutes</Text>
              </>
            ) : (
              <Text style={styles.statBigNum}>—</Text>
            )}
          </View>
          <View style={[styles.statCard, { marginLeft: 6 }]}>
            <Text style={styles.statLabel}>RESPONSE TIME</Text>
            {responseTime ? (
              <>
                <View style={styles.responseTimeRow}>
                  <Text style={styles.statBigNum}>{responseTime.min}</Text>
                  <Text style={styles.statUnitInline}>m</Text>
                  <Text style={styles.statBigNum}> {responseTime.sec}</Text>
                  <Text style={styles.statUnitInline}>s</Text>
                </View>
                <Text style={styles.statUnit}>SOS accepted</Text>
              </>
            ) : (
              <Text style={styles.statBigNum}>—</Text>
            )}
          </View>
        </View>

        {/* Back to Home */}
        {!back && (
          <TouchableOpacity
            style={styles.homeBtn}
            onPress={() => router.replace("/(tabs)")}
            activeOpacity={0.85}
          >
            <Text style={styles.homeBtnText}>Back to Home</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    </View>
  );
}

const infoStyles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  label: { fontSize: 13, color: "rgba(255,255,255,0.55)", flex: 1 },
  textValue: { fontSize: 13, color: "#fff", fontWeight: "500" },
  textRight: { textAlign: "right", flex: 1 },
  badge: { borderRadius: 13, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontSize: 12, fontWeight: "600" },
});

const tlStyles = StyleSheet.create({
  row: { flexDirection: "row", paddingHorizontal: 12, paddingTop: 12 },
  dotCol: { alignItems: "center", marginRight: 14, width: 14 },
  dot: { width: 14, height: 14, borderRadius: 7 },
  line: { width: 2, flex: 1, backgroundColor: "rgba(255,255,255,0.18)", marginTop: 4, minHeight: 28 },
  content: { flex: 1, paddingBottom: 8 },
  label: { fontSize: 13, color: "#fff", fontWeight: "500" },
  delta: { fontSize: 11, color: "#FFBB47", marginTop: 2 },
  time: { fontSize: 12, color: "rgba(255,255,255,0.55)", marginTop: 2 },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: DARK },
  centered: { justifyContent: "center", alignItems: "center", gap: 16 },
  errorText: { color: "#fff", fontSize: 16 },

  header: {
    backgroundColor: RED,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  headerSide:  { width: 36, alignItems: "center" },
  headerTitle: { color: "#fff", fontSize: 20, fontWeight: "700" },

  scroll: { flex: 1 },
  scrollContent: { padding: 16, gap: 12 },

  banner: {
    backgroundColor: GREEN,
    borderRadius: 11,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  bannerIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "rgba(255,255,255,0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  bannerCheck: { color: "#fff", fontSize: 28, fontWeight: "700" },
  bannerText: { flex: 1 },
  bannerTitle: { color: "#fff", fontSize: 15, fontWeight: "600" },
  bannerSub: { color: "rgba(255,255,255,0.75)", fontSize: 12, marginTop: 3 },

  card: {
    backgroundColor: CARD,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: BORDER,
    overflow: "hidden",
  },
  cardHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  sectionMuted: { fontSize: 13, color: "rgba(255,255,255,0.55)" },
  divider: { height: 1, backgroundColor: BORDER },
  subDivider: { height: 1, backgroundColor: "rgba(99,99,99,0.4)", marginHorizontal: 12 },
  cardSectionTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#fff",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },

  timeline: { paddingBottom: 12 },

  responderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 14,
  },
  responderInfo: { flex: 1 },
  responderName: { fontSize: 14, color: "#fff", fontWeight: "500" },
  responderSub: { fontSize: 12, color: "rgba(255,255,255,0.55)", marginTop: 3 },
  onSceneBadge: {
    backgroundColor: "#C3FCCC",
    borderRadius: 13,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  onSceneText: { fontSize: 12, fontWeight: "600", color: "#151615" },

  statsRow: { flexDirection: "row" },
  statCard: {
    flex: 1,
    backgroundColor: CARD,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 14,
    minHeight: 100,
    justifyContent: "space-between",
  },
  statLabel: { fontSize: 12, color: "rgba(255,255,255,0.55)", fontWeight: "300" },
  statBigNum: { fontSize: 32, color: "#fff", fontWeight: "500" },
  statUnit: { fontSize: 13, color: "rgba(255,255,255,0.55)", fontWeight: "300" },
  responseTimeRow: { flexDirection: "row", alignItems: "flex-end" },
  statUnitInline: { fontSize: 20, color: "#fff", fontWeight: "500", marginBottom: 4 },

  homeBtn: {
    backgroundColor: GREEN,
    borderRadius: 48,
    height: 64,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  homeBtnText: { color: "#fff", fontSize: 20, fontWeight: "700" },
});
