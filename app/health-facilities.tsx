import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const RED = "#DE2B2B";
const CREAM = "#FFEDED";
const DARK = "#361717";

type FacilityType = "hospital" | "clinic" | "other";

type Facility = {
  id: number;
  name: string;
  type: FacilityType;
  address: string;
  lat: number;
  lon: number;
  distanceKm: number;
  phone?: string;
};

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

function classifyType(tags: Record<string, string>): FacilityType {
  const amenity = tags.amenity ?? "";
  const healthcare = tags.healthcare ?? "";
  if (amenity === "hospital" || healthcare === "hospital") return "hospital";
  if (
    amenity === "clinic" ||
    amenity === "doctors" ||
    healthcare === "clinic" ||
    healthcare === "doctor"
  )
    return "clinic";
  return "other";
}

function buildAddress(tags: Record<string, string>): string {
  const parts = [
    tags["addr:housenumber"],
    tags["addr:street"],
    tags["addr:city"] ?? tags["addr:town"] ?? tags["addr:state"],
  ].filter(Boolean);
  if (parts.length > 0) return parts.join(", ");
  return tags["addr:full"] ?? "";
}

async function fetchNearby(lat: number, lon: number): Promise<Facility[]> {
  const query = `[out:json][timeout:25];
(
  node[amenity~"^(hospital|clinic|doctors)$"](around:10000,${lat},${lon});
  way[amenity~"^(hospital|clinic|doctors)$"](around:10000,${lat},${lon});
  node[healthcare~"^(hospital|clinic|doctor)$"](around:10000,${lat},${lon});
  way[healthcare~"^(hospital|clinic|doctor)$"](around:10000,${lat},${lon});
);
out center;`;

  const res = await fetch(
    `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`
  );
  if (!res.ok) throw new Error("Network error");
  const json = await res.json();

  const elements: any[] = json.elements ?? [];
  return elements
    .map((el: any): Facility | null => {
      const elLat = el.lat ?? el.center?.lat;
      const elLon = el.lon ?? el.center?.lon;
      const tags: Record<string, string> = el.tags ?? {};
      if (!elLat || !elLon || !tags.name) return null;
      return {
        id: el.id,
        name: tags.name,
        type: classifyType(tags),
        address: buildAddress(tags),
        lat: elLat,
        lon: elLon,
        distanceKm: haversine(lat, lon, elLat, elLon),
        phone: tags.phone ?? tags["contact:phone"],
      };
    })
    .filter((f): f is Facility => f !== null)
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

function openMaps(lat: number, lon: number, name: string) {
  const label = encodeURIComponent(name);
  const nativeUrl = Platform.select({
    ios: `maps://?q=${label}&ll=${lat},${lon}`,
    default: `geo:${lat},${lon}?q=${label}`,
  })!;
  Linking.canOpenURL(nativeUrl).then((supported) => {
    Linking.openURL(
      supported
        ? nativeUrl
        : `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`
    );
  });
}

const TYPE_CONFIG: Record<
  FacilityType,
  { label: string; color: string; bg: string; icon: React.ComponentProps<typeof Ionicons>["name"] }
> = {
  hospital: { label: "Hospital", color: "#1A7FC1", bg: "#E4EEFF", icon: "medical" },
  clinic: { label: "Clinic", color: "#2E9E6B", bg: "#E4F5EC", icon: "bandage" },
  other: { label: "Facility", color: "#888", bg: "#F0F0F0", icon: "business" },
};

function FacilityCard({ item }: { item: Facility }) {
  const cfg = TYPE_CONFIG[item.type];
  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.8}
      onPress={() => openMaps(item.lat, item.lon, item.name)}
    >
      <View style={[styles.iconCircle, { backgroundColor: cfg.bg }]}>
        <Ionicons name={cfg.icon} size={22} color={cfg.color} />
      </View>

      <View style={styles.cardBody}>
        <View style={styles.cardTopRow}>
          <Text style={styles.cardName} numberOfLines={2}>
            {item.name}
          </Text>
          <View style={[styles.typeBadge, { backgroundColor: cfg.bg }]}>
            <Text style={[styles.typeBadgeText, { color: cfg.color }]}>
              {cfg.label}
            </Text>
          </View>
        </View>

        {item.address ? (
          <Text style={styles.cardAddress} numberOfLines={2}>
            {item.address}
          </Text>
        ) : null}

        <View style={styles.cardFooter}>
          <Ionicons name="location" size={13} color={RED} />
          <Text style={styles.distanceText}>
            {item.distanceKm < 1
              ? `${Math.round(item.distanceKm * 1000)} m away`
              : `${item.distanceKm.toFixed(1)} km away`}
          </Text>
          <View style={styles.directionsPill}>
            <Ionicons name="navigate" size={12} color="#fff" />
            <Text style={styles.directionsText}>Get Directions</Text>
          </View>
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
        setError(
          "Location permission is required to find nearby facilities.\nPlease enable it in Settings."
        );
        return;
      }
      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const results = await fetchNearby(
        loc.coords.latitude,
        loc.coords.longitude
      );
      setFacilities(results);
    } catch {
      setError("Could not load facilities.\nCheck your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered =
    filter === "all" ? facilities : facilities.filter((f) => f.type === filter);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <StatusBar style="light" backgroundColor={RED} />
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} hitSlop={8}>
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Health Facilities</Text>
          <TouchableOpacity hitSlop={8}>
            <Ionicons name="notifications" size={24} color="#fff" />
          </TouchableOpacity>
        </View>

        {/* Filter bar */}
        <View style={styles.filterBar}>
          {FILTERS.map((f) => (
            <TouchableOpacity
              key={f.key}
              style={[
                styles.filterPill,
                filter === f.key && styles.filterPillActive,
              ]}
              onPress={() => setFilter(f.key)}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.filterText,
                  filter === f.key && styles.filterTextActive,
                ]}
              >
                {f.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Content */}
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={RED} size="large" />
            <Text style={styles.statusText}>Finding nearby facilities…</Text>
          </View>
        ) : error ? (
          <View style={styles.center}>
            <Ionicons name="alert-circle-outline" size={52} color="#CCC" />
            <Text style={styles.statusText}>{error}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={load}>
              <Text style={styles.retryText}>Try Again</Text>
            </TouchableOpacity>
          </View>
        ) : filtered.length === 0 ? (
          <View style={styles.center}>
            <Ionicons name="business-outline" size={52} color="#CCC" />
            <Text style={styles.statusText}>
              No {filter === "all" ? "" : filter + " "}facilities found within 10 km.
            </Text>
          </View>
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={(item) => String(item.id)}
            renderItem={({ item }) => <FacilityCard item={item} />}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={
              <Text style={styles.resultCount}>
                {filtered.length} facilit{filtered.length === 1 ? "y" : "ies"} found
              </Text>
            }
          />
        )}
      </View>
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
  headerTitle: { color: "#fff", fontSize: 20, fontWeight: "bold" },

  filterBar: {
    flexDirection: "row",
    backgroundColor: "#fff",
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#F0E8E8",
  },
  filterPill: {
    paddingHorizontal: 18,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: "#F5F5F5",
  },
  filterPillActive: { backgroundColor: RED },
  filterText: { fontSize: 13, fontWeight: "600", color: "#888" },
  filterTextActive: { color: "#fff" },

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingHorizontal: 32,
  },
  statusText: {
    fontSize: 14,
    color: "#888",
    textAlign: "center",
    lineHeight: 21,
  },
  retryBtn: {
    marginTop: 4,
    backgroundColor: RED,
    paddingHorizontal: 28,
    paddingVertical: 10,
    borderRadius: 20,
  },
  retryText: { color: "#fff", fontWeight: "700", fontSize: 14 },

  list: { padding: 16, paddingBottom: 100, gap: 12 },
  resultCount: { fontSize: 12, color: "#888", marginBottom: 4 },

  card: {
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 14,
    flexDirection: "row",
    alignItems: "flex-start",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
  },
  iconCircle: {
    width: 46,
    height: 46,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
    flexShrink: 0,
    marginTop: 2,
  },
  cardBody: { flex: 1 },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 4,
  },
  cardName: {
    fontSize: 14,
    fontWeight: "700",
    color: DARK,
    flex: 1,
    lineHeight: 20,
  },
  typeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    flexShrink: 0,
  },
  typeBadgeText: { fontSize: 11, fontWeight: "700" },
  cardAddress: {
    fontSize: 12,
    color: "#888",
    lineHeight: 17,
    marginBottom: 10,
  },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  distanceText: { fontSize: 12, color: "#888", flex: 1 },
  directionsPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: RED,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  directionsText: { fontSize: 11, fontWeight: "700", color: "#fff" },
});
