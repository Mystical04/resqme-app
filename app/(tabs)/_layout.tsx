import { Tabs } from "expo-router";
import React from "react";

import { BottomNavBar } from "@/components/bottom-nav-bar";

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <BottomNavBar {...props} />}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="alerts" />
      <Tabs.Screen name="first-aid" />
      <Tabs.Screen name="contacts" />
      <Tabs.Screen name="account" />
    </Tabs>
  );
}
