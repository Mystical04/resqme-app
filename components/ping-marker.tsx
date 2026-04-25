import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { Marker } from "react-native-maps";

type Coords = { latitude: number; longitude: number };

const RING_SIZE = 80;
const DOT_SIZE = 14;
const BLUE = "#1A73E8";

function PingRing({ delay }: { delay: number }) {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const t = setTimeout(() => {
      Animated.loop(
        Animated.timing(anim, { toValue: 1, duration: 2400, useNativeDriver: true }),
      ).start();
    }, delay);
    return () => clearTimeout(t);
  }, []);

  const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [0.15, 1] });
  const opacity = anim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.85, 0.4, 0] });

  return <Animated.View style={[styles.ring, { transform: [{ scale }], opacity }]} />;
}

export function PingMarker({ coordinate }: { coordinate: Coords }) {
  return (
    <Marker coordinate={coordinate} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges zIndex={2}>
      <View style={styles.container}>
        <PingRing delay={0} />
        <PingRing delay={800} />
        <PingRing delay={1600} />
        <View style={styles.dot}>
          <View style={styles.dotInner} />
        </View>
      </View>
    </Marker>
  );
}

const styles = StyleSheet.create({
  container: {
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: "center",
    justifyContent: "center",
    elevation: 5,
  },
  ring: {
    position: "absolute",
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_SIZE / 2,
    borderWidth: 2,
    borderColor: BLUE,
    backgroundColor: "rgba(26,115,232,0.1)",
  },
  dot: {
    width: DOT_SIZE,
    height: DOT_SIZE,
    borderRadius: DOT_SIZE / 2,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 2,
    elevation: 3,
  },
  dotInner: {
    width: DOT_SIZE * 0.6,
    height: DOT_SIZE * 0.6,
    borderRadius: DOT_SIZE * 0.3,
    backgroundColor: BLUE,
  },
});
