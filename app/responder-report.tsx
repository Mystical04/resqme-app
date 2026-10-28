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

import { ScreenHeader } from "@/components/screen-header";
import { Palette as P } from "@/constants/theme";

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
  medical:     { bg: P.redTint,    text: P.red },
  physical:    { bg: P.amberTint,  text: P.amber },
  security:    { bg: P.background, text: P.ink },
  fire_hazard: { bg: P.redTint,    text: P.red },
  unsure:      { bg: P.background, text: P.textSecondary },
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

export default function ResponderReportScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ alertId: string; distanceKm: string; back?: string }>();
  const alertId = params.alertId as Id<"alerts"> | undefined;
  const distanceKm = parseFloat(params.distanceKm ?? "0") || null;
  const back = params.back === "1";

  const report = useQuery(api.alerts.getResponderReport, alertId ? { alertId } : "skip");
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
        <StatusBar style="dark" />
        <ActivityIndicator color={P.ink} size="large" />
      </View>
    );
  }

  if (!report) {
    return (
      <View style={[styles.root, styles.centered]}>
        <StatusBar style="dark" />
        <Text style={styles.errorText}>Report not found.</Text>
        <TouchableOpacity style={styles.homeBtn} onPress={() => router.replace("/(tabs)")}>
          <Text style={styles.homeBtnText}>Back to Home</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const { triggeredAt, respondedAt, arrivedAt, resolvedAt } = report;

  const responseTimeMs   = respondedAt ? respondedAt - triggeredAt : null;
  const acceptToArriveMs = respondedAt && arrivedAt ? arrivedAt - respondedAt : null;
  const onSceneMs        = arrivedAt && resolvedAt ? resolvedAt - arrivedAt : null;

  const responseTime  = responseTimeMs ? formatDuration(responseTimeMs) : null;
  const onSceneMin    = onSceneMs ? Math.round(onSceneMs / 60000) : null;
  const avgResponseTime = report.avgResponseMs ? formatDuration(report.avgResponseMs) : null;

  const categoryKey   = report.type !== "fall_detected" ? (report.category ?? null) : null;
  const categoryLabel = categoryKey ? (CATEGORY_LABEL[categoryKey] ?? "Unknown") : null;
  const categoryBadge = categoryKey ? (CATEGORY_BADGE[categoryKey] ?? CATEGORY_BADGE.unsure) : null;
  const typeLabel     = report.type === "fall_detected" ? "Fall Detected SOS" : "Manual SOS";
  const resolvedDateStr = resolvedAt ? formatResolvedDate(resolvedAt) : "—";

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />

      <ScreenHeader title="Case Report" subtitle={caseId} onBack={back ? () => router.back() : undefined} />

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
            <Text style={styles.bannerTitle}>Emergency has been resolved</Text>
            <Text style={styles.bannerSub}>{resolvedDateStr}  {locationName}</Text>
          </View>
        </View>

        {/* Case details card */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.sectionMuted}>Case ID</Text>
            <Text style={styles.sectionMuted}>{caseId}</Text>
          </View>
          <View style={styles.divider} />

          <InfoRow
            label="Emergency type"
            badge={
              categoryBadge && categoryLabel
                ? { text: categoryLabel, bg: categoryBadge.bg, color: categoryBadge.text }
                : undefined
            }
            textValue={categoryLabel ?? "—"}
          />
          <View style={styles.subDivider} />

          <InfoRow
            label="How it was triggered"
            badge={{ text: typeLabel, bg: P.background, color: P.textSecondary }}
          />
          <View style={styles.subDivider} />

          <InfoRow label="Location" textValue={locationName} rightAlign />
          <View style={styles.subDivider} />

          <InfoRow
            label="Final Status"
            badge={{ text: "Completed", bg: P.greenTint, color: P.green }}
          />
        </View>

        {/* Timeline card */}
        <View style={styles.card}>
          <Text style={styles.cardSectionTitle}>Timeline</Text>
          <View style={styles.divider} />

          <View style={styles.timeline}>
            <TimelineRow
              dotColor={P.red}
              label="SOS triggered"
              time={formatTime(triggeredAt)}
              isLast={!respondedAt}
            />
            {respondedAt && (
              <TimelineRow
                dotColor={P.amber}
                label="You accepted"
                time={formatTime(respondedAt)}
                delta={responseTimeMs ? formatDeltaLabel(responseTimeMs, "after SOS") : undefined}
                isLast={!arrivedAt}
              />
            )}
            {arrivedAt && (
              <TimelineRow
                dotColor={P.ink}
                label="You arrived on scene"
                time={formatTime(arrivedAt)}
                delta={acceptToArriveMs ? formatDeltaLabel(acceptToArriveMs, "after accepted") : undefined}
                isLast={!resolvedAt}
              />
            )}
            {resolvedAt && (
              <TimelineRow
                dotColor={P.green}
                label="You resolved the case"
                time={formatTime(resolvedAt)}
                delta={onSceneMs ? formatDeltaLabel(onSceneMs, "on scene") : undefined}
                isLast
              />
            )}
          </View>
        </View>

        {/* Victim card */}
        <View style={styles.card}>
          <Text style={styles.cardSectionTitle}>Victim</Text>
          <View style={styles.divider} />
          <View style={styles.victimRow}>
            <Text style={styles.victimName}>{report.victimName}</Text>
            {responseTimeMs && (
              <Text style={styles.victimSub}>
                {`Responded in ${formatDeltaLabel(responseTimeMs, "").replace("+", "").trim()}`}
              </Text>
            )}
          </View>
        </View>

        {/* Your Response Stats card */}
        <View style={styles.card}>
          <Text style={styles.cardSectionTitle}>Your response stats</Text>
          <View style={styles.divider} />
          <View style={styles.statsGrid}>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>{"RESPONSE\nTIME"}</Text>
              <View style={styles.statValueRow}>
                <Text style={styles.statBigNum}>{responseTime ? `${responseTime.min}` : "—"}</Text>
                {responseTime && <Text style={styles.statUnit}>m</Text>}
              </View>
              <Text style={styles.statSublabel}>SOS accepted</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>DISTANCE</Text>
              <View style={styles.statValueRow}>
                <Text style={styles.statBigNum}>{distanceKm ? distanceKm.toFixed(1) : "—"}</Text>
                {distanceKm && <Text style={styles.statUnit}>KM</Text>}
              </View>
              <Text style={styles.statSublabel}>travelled</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>ONSCENE</Text>
              <View style={styles.statValueRow}>
                <Text style={styles.statBigNum}>{onSceneMin !== null ? `${onSceneMin}` : "—"}</Text>
                {onSceneMin !== null && <Text style={styles.statUnit}>m</Text>}
              </View>
              <Text style={styles.statSublabel}>time spent rescuing</Text>
            </View>
          </View>
        </View>

        {/* Your Record card */}
        <View style={styles.card}>
          <Text style={styles.cardSectionTitle}>Your record</Text>
          <View style={styles.divider} />
          <View style={styles.recordGrid}>
            <View style={styles.recordBox}>
              <Text style={styles.recordLabel}>TOTAL CASES</Text>
              <View style={styles.statValueRow}>
                <Text style={styles.recordBigNum}>{report.totalCases}</Text>
                <Text style={styles.recordUnit}> CASES</Text>
              </View>
              <Text style={styles.statSublabel}>all time</Text>
            </View>
            <View style={styles.recordBox}>
              <Text style={styles.recordLabel}>AVG RESPONSE TIME</Text>
              <View style={styles.statValueRow}>
                <Text style={styles.recordBigNum}>
                  {avgResponseTime ? `${avgResponseTime.min}` : "—"}
                </Text>
                {avgResponseTime && <Text style={styles.recordUnit}>m</Text>}
              </View>
              <Text style={styles.statSublabel}>across all cases</Text>
            </View>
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
  label:     { fontSize: 13, color: P.textSecondary, flex: 1 },
  textValue: { fontSize: 13, color: P.ink, fontWeight: "500" },
  textRight: { textAlign: "right", flex: 1 },
  badge:     { borderRadius: 13, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontSize: 12, fontWeight: "600" },
});

const tlStyles = StyleSheet.create({
  row:     { flexDirection: "row", paddingHorizontal: 12, paddingTop: 12 },
  dotCol:  { alignItems: "center", marginRight: 14, width: 14 },
  dot:     { width: 14, height: 14, borderRadius: 7 },
  line:    { width: 2, flex: 1, backgroundColor: P.border, marginTop: 4, minHeight: 28 },
  content: { flex: 1, paddingBottom: 8 },
  label:   { fontSize: 13, color: P.ink, fontWeight: "500" },
  delta:   { fontSize: 11, color: P.textSecondary, marginTop: 2 },
  time:    { fontSize: 12, color: P.textSecondary, marginTop: 2 },
});

const styles = StyleSheet.create({
  root:     { flex: 1, backgroundColor: P.background },
  centered: { justifyContent: "center", alignItems: "center", gap: 16 },
  errorText: { color: P.ink, fontSize: 16 },


  scroll:        { flex: 1 },
  scrollContent: { padding: 16, gap: 12 },

  banner: {
    backgroundColor: P.greenTint,
    borderRadius: 14,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  bannerIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: P.green,
    alignItems: "center",
    justifyContent: "center",
  },
  bannerCheck: { color: P.surface, fontSize: 28, fontWeight: "700" },
  bannerText:  { flex: 1 },
  bannerTitle: { color: P.ink, fontSize: 15, fontWeight: "600" },
  bannerSub:   { color: P.textSecondary, fontSize: 12, marginTop: 3 },

  card: {
    backgroundColor: P.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: P.border,
    overflow: "hidden",
  },
  cardHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  sectionMuted:    { fontSize: 13, color: P.textSecondary },
  divider:         { height: 1, backgroundColor: P.border },
  subDivider:      { height: 1, backgroundColor: P.border, marginHorizontal: 12 },
  cardSectionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: P.ink,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },

  timeline: { paddingBottom: 12 },

  victimRow: { paddingHorizontal: 12, paddingVertical: 14 },
  victimName: { fontSize: 14, color: P.ink, fontWeight: "500" },
  victimSub:  { fontSize: 12, color: P.textSecondary, marginTop: 3 },

  statsGrid: {
    flexDirection: "row",
    padding: 8,
    gap: 6,
  },
  statBox: {
    flex: 1,
    backgroundColor: P.background,
    borderRadius: 14,
    padding: 10,
    minHeight: 100,
  },
  statLabel:    { fontSize: 11, color: P.textSecondary, fontWeight: "400", marginBottom: 8 },
  statValueRow: { flexDirection: "row", alignItems: "flex-end" },
  statBigNum:   { fontSize: 28, color: P.ink, fontWeight: "500" },
  statUnit:     { fontSize: 18, color: P.ink, fontWeight: "500", marginBottom: 2 },
  statSublabel: { fontSize: 11, color: P.textSecondary, marginTop: 6 },

  recordGrid: {
    flexDirection: "row",
    padding: 8,
    gap: 8,
  },
  recordBox: {
    flex: 1,
    backgroundColor: P.background,
    borderRadius: 14,
    padding: 12,
    minHeight: 110,
  },
  recordLabel:  { fontSize: 12, color: P.textSecondary, fontWeight: "400", marginBottom: 8 },
  recordBigNum: { fontSize: 32, color: P.ink, fontWeight: "500" },
  recordUnit:   { fontSize: 20, color: P.ink, fontWeight: "500", marginBottom: 3 },

  homeBtn: {
    backgroundColor: P.ink,
    borderRadius: 14,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  homeBtnText: { color: P.surface, fontSize: 17, fontWeight: "700" },
});
