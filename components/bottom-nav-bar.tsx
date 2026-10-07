import type { BottomTabBarProps } from "expo-router/tabs";
import { useQuery } from "convex/react";
import { useRouter } from "expo-router";
import React from "react";
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/convex/_generated/api";

import eclispe1 from "@/assets/images/eclispe1.png";
import firstAidNavIcon from "@/assets/images/first_aid_navbar_icon.png";
import homeIcon from "@/assets/images/home_icon.png";
import personIcon from "@/assets/images/person_icon.png";
import phoneIcon from "@/assets/images/phone_icon.png";
import sirenIcon from "@/assets/images/siren_icon.png";
import sosButtonIcon from "@/assets/images/SOS_Button.png";

const RED = "#DE2B2B";

const TABS = [
  { name: "index", label: "Home", icon: homeIcon },
  { name: "alerts", label: "Active\nAlerts", icon: sirenIcon },
  { name: "first-aid", label: "First-Aid\nGuides", icon: firstAidNavIcon },
  { name: "contacts", label: "Emergency\nContact", icon: phoneIcon },
  { name: "account", label: "Account", icon: personIcon },
] as const;

export function BottomNavBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const activeRouteName = state.routes[state.index]?.name;
  // Pending community invitations, shown as a count on the Emergency Contact tab
  const invites = useQuery(api.communities.listMyInvites);
  const pendingInvites = (invites ?? []).filter((i) => i.status === "pending").length;

  return (
    <View>
      <View pointerEvents="none" style={styles.eclipseWrap}>
        <Image source={eclispe1} style={styles.eclipseImg} resizeMode="contain" />
      </View>

      <View style={[styles.navSafeArea, { paddingBottom: insets.bottom }]}>
        <View style={styles.navBar}>
          {TABS.map((tab) => {
            const isActive = activeRouteName === tab.name;
            return (
              <TouchableOpacity
                key={tab.name}
                style={styles.navItem}
                onPress={() => navigation.navigate(tab.name)}
                activeOpacity={0.7}
              >
                {isActive && <View style={styles.activeIndicator} />}
                <View>
                  <Image
                    source={tab.icon}
                    style={[styles.navIcon, isActive && styles.navIconActive]}
                    resizeMode="contain"
                  />
                  {tab.name === "contacts" && pendingInvites > 0 && (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{pendingInvites}</Text>
                    </View>
                  )}
                </View>
                <Text
                  style={[styles.navLabel, isActive && styles.navLabelActive]}
                  numberOfLines={2}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View pointerEvents="box-none" style={styles.sosFab}>
        <TouchableOpacity
          style={styles.sosCircle}
          onPress={() => router.push("/sos-confirm")}
          activeOpacity={0.85}
        >
          <Image source={sosButtonIcon} style={styles.sosIcon} resizeMode="contain" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  eclipseWrap: {
    position: "absolute",
    top: -90,
    left: 0,
    right: 0,
    alignItems: "center",
  },
  eclipseImg: { width: 130, height: 130 },

  navSafeArea: { backgroundColor: "#FFFFFF" },
  navBar: {
    flexDirection: "row",
    backgroundColor: "#FFFFFF",
    paddingTop: 10,
    paddingHorizontal: 4,
    alignItems: "flex-end",
    borderTopWidth: 1,
    borderTopColor: "#EFEFEF",
  },
  navItem: {
    flex: 1,
    alignItems: "center",
    paddingBottom: 8,
    gap: 2,
  },
  activeIndicator: {
    position: "absolute",
    top: -10,
    width: 50,
    height: 3,
    backgroundColor: RED,
    borderRadius: 1.5,
  },
  navIcon: { width: 26, height: 26, tintColor: "#838383" },
  navIconActive: { tintColor: RED },
  badge: {
    position: "absolute",
    top: -4,
    right: -8,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: RED,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  badgeText: { color: "#fff", fontSize: 10, fontWeight: "700" },
  navLabel: {
    fontSize: 10,
    color: "#838383",
    textAlign: "center",
    lineHeight: 13,
    height: 26,
  },
  navLabelActive: { color: RED },

  sosFab: {
    position: "absolute",
    top: -80,
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 10,
  },
  sosCircle: {
    width: 90,
    height: 90,
    justifyContent: "center",
    alignItems: "center",
  },
  sosIcon: { width: 90, height: 90 },
});
