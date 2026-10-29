import { Ionicons } from "@expo/vector-icons";
import { useAction } from "convex/react";
import { FunctionReturnType } from "convex/server";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { ScreenHeader } from "@/components/screen-header";
import { TourButton, useTour } from "@/components/tour";
import { Palette as P } from "@/constants/theme";
import { api } from "@/convex/_generated/api";
import { userMessage } from "@/utils/errors";

type Facility = FunctionReturnType<typeof api.facilities.nearby>[number] & { distanceKm: number };

function haversine(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDistance(km: number) {
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`;
}

function openDirections(item: Facility) {
  Linking.openURL(
    `https://www.google.com/maps/dir/?api=1&destination=${item.lat},${item.lon}&destination_place_id=${item.id}`,
  );
}

function openInMaps(item: Facility) {
  Linking.openURL(
    item.mapsUrl ??
      `https://www.google.com/maps/search/?api=1&query=${item.lat},${item.lon}&query_place_id=${item.id}`,
  );
}

function FacilityCard({ item }: { item: Facility }) {
  return (
    <TouchableOpacity style={styles.card} activeOpacity={0.85} onPress={() => openInMaps(item)}>
      {item.photoUrl ? (
        <View>
          <Image source={{ uri: item.photoUrl }} style={styles.photo} resizeMode="cover" />
          {item.photoBy ? (
            <Text style={styles.photoBy} numberOfLines={1}>Photo: {item.photoBy}</Text>
          ) : null}
        </View>
      ) : (
        <View style={[styles.photo, styles.photoEmpty]}>
          <Ionicons
            name={item.type === "hospital" ? "medical" : "bandage"}
            size={32}
            color={P.textTertiary}
          />
        </View>
      )}

      <View style={styles.cardBody}>
        <View style={styles.tagRow}>
          <View style={styles.tag}>
            <Text style={styles.tagText}>{item.type === "hospital" ? "Hospital" : "Clinic"}</Text>
          </View>
          {item.openNow !== undefined && (
            <View style={[styles.tag, item.openNow && { backgroundColor: P.greenTint }]}>
              <Text style={[styles.tagText, item.openNow && { color: P.green }]}>
                {item.openNow ? "Open now" : "Closed"}
              </Text>
            </View>
          )}
          <Text style={styles.distance}>{formatDistance(item.distanceKm)}</Text>
        </View>

        <Text style={styles.name} numberOfLines={2}>{item.name}</Text>

        {item.rating !== undefined && (
          <View style={styles.ratingRow}>
            <Ionicons name="star" size={13} color={P.amber} />
            <Text style={styles.ratingText}>
              {item.rating.toFixed(1)}
              {item.ratingCount ? ` (${item.ratingCount})` : ""}
            </Text>
          </View>
        )}

        {item.address ? (
          <View style={styles.addressRow}>
            <Ionicons name="location-outline" size={14} color={P.textTertiary} />
            <Text style={styles.address} numberOfLines={2}>{item.address}</Text>
          </View>
        ) : null}

        <View style={styles.actions}>
          <TouchableOpacity style={styles.primaryBtn} onPress={() => openDirections(item)} activeOpacity={0.8}>
            <Ionicons name="navigate" size={15} color={P.surface} />
            <Text style={styles.primaryText}>Directions</Text>
          </TouchableOpacity>
          {item.phone ? (
            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={() => Linking.openURL(`tel:${item.phone!.replace(/[^\d+]/g, "")}`)}
              activeOpacity={0.8}
            >
              <Ionicons name="call-outline" size={15} color={P.ink} />
              <Text style={styles.secondaryText}>Call</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </TouchableOpacity>
  );
}

type Filter = "all" | "hospital" | "clinic";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "hospital", label: "Hospitals" },
  { key: "clinic", label: "Clinics" },
];

export default function HealthFacilitiesScreen() {
  const router = useRouter();
  const nearby = useAction(api.facilities.nearby);
  const [filter, setFilter] = useState<Filter>("all");
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setError("Allow location access to find nearby facilities.");
        return;
      }
      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const { latitude, longitude } = loc.coords;
      const results = await nearby({ lat: latitude, lon: longitude });
      setFacilities(
        results
          .map((f) => ({ ...f, distanceKm: haversine(latitude, longitude, f.lat, f.lon) }))
          .sort((a, b) => a.distanceKm - b.distanceKm),
      );
    } catch (err) {
      setError(userMessage(err, "Could not load facilities. Check your connection and try again."));
    } finally {
      setLoading(false);
    }
  }, [nearby]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered =
    filter === "all" ? facilities : facilities.filter((f) => f.type === filter);

  const tour = useTour([
    { key: "filter", title: "Filter", text: "Show all places, only hospitals, or only clinics." },
    { key: "card", title: "Facility", text: "Photo, opening status, distance, rating and address. Tap the card to open it in Google Maps." },
    { key: "card", title: "Directions and Call", text: "Directions starts navigation from where you are. Call phones the facility." },
  ]);

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <ScreenHeader
        title="Health Facilities"
        subtitle="Within 10 km of you"
        onBack={() => router.back()}
        right={<TourButton onPress={tour.start} />}
      />

      <View ref={tour.target("filter")} collapsable={false} style={styles.segmentWrap}>
        <View style={styles.segment}>
          {FILTERS.map((f) => (
            <TouchableOpacity
              key={f.key}
              style={[styles.segmentBtn, filter === f.key && styles.segmentBtnActive]}
              onPress={() => setFilter(f.key)}
              activeOpacity={0.8}
            >
              <Text style={[styles.segmentText, filter === f.key && styles.segmentTextActive]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={P.ink} />
          <Text style={styles.statusText}>Finding nearby facilities…</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={40} color={P.textTertiary} />
          <Text style={styles.statusText}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={load} activeOpacity={0.8}>
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : filtered.length === 0 ? (
        <View style={styles.center}>
          <Ionicons name="business-outline" size={40} color={P.textTertiary} />
          <Text style={styles.statusText}>
            No {filter === "all" ? "" : filter + " "}facilities found within 10 km.
          </Text>
        </View>
      ) : (
        <FlatList
          {...tour.scrollProps}
          data={filtered}
          keyExtractor={(item) => item.id}
          renderItem={({ item, index }) =>
            index === 0 ? (
              <View ref={tour.target("card")} collapsable={false}>
                <FacilityCard item={item} />
              </View>
            ) : (
              <FacilityCard item={item} />
            )
          }
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ListFooterComponent={<Text style={styles.attribution}>Places data © Google</Text>}
        />
      )}
      {tour.overlay}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: P.background },

  segmentWrap: { paddingHorizontal: 20, paddingTop: 16 },
  segment: {
    flexDirection: "row",
    backgroundColor: P.border,
    borderRadius: 12,
    padding: 3,
  },
  segmentBtn: {
    flex: 1,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentBtnActive: { backgroundColor: P.surface },
  segmentText: { fontSize: 14, fontWeight: "600", color: P.textSecondary },
  segmentTextActive: { color: P.ink },

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingHorizontal: 32,
  },
  statusText: { fontSize: 14, color: P.textSecondary, textAlign: "center", lineHeight: 21 },
  retryBtn: {
    marginTop: 4,
    backgroundColor: P.ink,
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 12,
  },
  retryText: { color: P.surface, fontWeight: "700", fontSize: 14 },

  list: { padding: 20, paddingBottom: 100, gap: 12 },
  attribution: { fontSize: 11, color: P.textTertiary, textAlign: "center", marginTop: 4 },

  card: {
    backgroundColor: P.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: P.border,
    overflow: "hidden",
  },
  photo: { width: "100%", height: 150, backgroundColor: P.background },
  photoEmpty: { alignItems: "center", justifyContent: "center" },
  photoBy: {
    position: "absolute",
    right: 8,
    bottom: 8,
    maxWidth: "70%",
    fontSize: 10,
    color: P.surface,
    backgroundColor: "rgba(0,0,0,0.45)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: "hidden",
  },

  cardBody: { padding: 14 },
  tagRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 },
  tag: {
    backgroundColor: P.background,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  tagText: { fontSize: 11, fontWeight: "700", color: P.textSecondary },
  distance: { marginLeft: "auto", fontSize: 13, fontWeight: "600", color: P.ink },

  name: { fontSize: 16, fontWeight: "700", color: P.ink, lineHeight: 22, marginBottom: 4 },
  ratingRow: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 6 },
  ratingText: { fontSize: 13, color: P.textSecondary },
  addressRow: { flexDirection: "row", alignItems: "flex-start", gap: 4 },
  address: { flex: 1, fontSize: 13, color: P.textSecondary, lineHeight: 19 },

  actions: { flexDirection: "row", gap: 8, marginTop: 14 },
  primaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 42,
    borderRadius: 12,
    backgroundColor: P.ink,
  },
  primaryText: { fontSize: 14, fontWeight: "700", color: P.surface },
  secondaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: P.border,
  },
  secondaryText: { fontSize: 14, fontWeight: "700", color: P.ink },
});
