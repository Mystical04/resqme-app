import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import MapView from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const RED = "#DE2B2B";
const DARK = "#070707";

export default function AlertsScreen() {
  const mapRef = useRef<MapView>(null);
  const [locating, setLocating] = useState(false);
  const [locationName, setLocationName] = useState("Locating...");
  const insets = useSafeAreaInsets();

  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") { setLocationName("Location unavailable"); return; }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      await updateLocationName(pos.coords.latitude, pos.coords.longitude);
      mapRef.current?.animateToRegion({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        latitudeDelta: 0.005,
        longitudeDelta: 0.005,
      }, 800);
    })();
  }, []);

  async function updateLocationName(lat: number, lon: number) {
    const results = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lon });
    if (results.length > 0) {
      const r = results[0];
      setLocationName(r.name ?? r.street ?? r.district ?? r.city ?? "Unknown location");
    }
  }

  async function zoomIn() {
    const camera = await mapRef.current?.getCamera();
    if (!camera) return;
    mapRef.current?.animateCamera({ zoom: (camera.zoom ?? 15) + 1 }, { duration: 300 });
  }

  async function zoomOut() {
    const camera = await mapRef.current?.getCamera();
    if (!camera) return;
    mapRef.current?.animateCamera({ zoom: (camera.zoom ?? 15) - 1 }, { duration: 300 });
  }

  async function goToMyLocation() {
    if (locating) return;
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Permission denied", "Enable location access to use this feature.");
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      await updateLocationName(pos.coords.latitude, pos.coords.longitude);
      mapRef.current?.animateToRegion({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        latitudeDelta: 0.005,
        longitudeDelta: 0.005,
      }, 800);
    } finally {
      setLocating(false);
    }
  }

  return (
    <View style={styles.root}>
      <StatusBar style="light" />

      {/* Map background */}
      <MapView ref={mapRef} style={styles.mapBg} showsUserLocation />

      <View style={styles.overlay} pointerEvents="box-none">
        {/* Header — needs touches, so override box-none */}
        <View style={[styles.header, { paddingTop: 12 + insets.top }]}>
          <TouchableOpacity style={styles.headerBtn}>
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>

          <Text style={styles.headerTitle}>Active Alerts</Text>

          <View style={styles.headerRight}>
            <TouchableOpacity style={styles.headerBtn}>
              <View>
                <Ionicons name="notifications" size={24} color="#fff" />
                <View style={styles.notifDot} />
              </View>
            </TouchableOpacity>
          </View>
        </View>

        {/* Map overlay content */}
        <View style={styles.content} pointerEvents="box-none">
          {/* Alert count banner */}
          <TouchableOpacity style={styles.alertBanner} activeOpacity={0.85}>
            <Text style={styles.alertBannerText}>
              <Text style={styles.alertBannerBold}>3 </Text>
              Emergency Case found. Click to show.
            </Text>
          </TouchableOpacity>

          {/* Current broadcast location card */}
          <TouchableOpacity style={styles.locationCard} onPress={goToMyLocation} activeOpacity={0.7}>
            <View style={styles.locationTextGroup}>
              <Text style={styles.locationLabel}>Current Broadcast Location</Text>
              <Text style={styles.locationValue}>{locationName}</Text>
            </View>
            <Ionicons name="location" size={22} color={locating ? "#aaa" : RED} />
          </TouchableOpacity>

          {/* Zoom +/- buttons */}
          <View style={styles.zoomCard} pointerEvents="box-none">
            <TouchableOpacity style={styles.zoomBtn} activeOpacity={0.7} onPress={zoomIn}>
              <Ionicons name="add" size={22} color={DARK} />
            </TouchableOpacity>
            <View style={styles.zoomSeparator} />
            <TouchableOpacity style={styles.zoomBtn} activeOpacity={0.7} onPress={zoomOut}>
              <Ionicons name="remove" size={22} color={DARK} />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#E8E2D9" },

  mapBg: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },

  overlay: { flex: 1 },

  header: {
    backgroundColor: RED,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerBtn: { width: 36, alignItems: "center" },
  headerTitle: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "bold",
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  notifDot: {
    position: "absolute",
    top: 0,
    right: 0,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#F5C518",
  },

  content: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
  },

  alertBanner: {
    backgroundColor: RED,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 6,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  alertBannerText: {
    color: "#fff",
    fontSize: 14,
  },
  alertBannerBold: {
    fontWeight: "bold",
    fontSize: 14,
  },

  locationCard: {
    backgroundColor: "#fff",
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  locationTextGroup: { flex: 1 },
  locationLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: DARK,
    marginBottom: 2,
  },
  locationValue: {
    fontSize: 13,
    color: DARK,
  },

  zoomCard: {
    position: "absolute",
    right: 0,
    bottom: 120,
    backgroundColor: "#fff",
    borderRadius: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
    overflow: "hidden",
  },
  zoomBtn: {
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  zoomSeparator: {
    height: 1,
    backgroundColor: "#E0E0E0",
    marginHorizontal: 6,
  },
});
