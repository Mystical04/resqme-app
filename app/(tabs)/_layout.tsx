import { Tabs } from "expo-router";
import React from "react";

import { BottomNavBar } from "@/components/bottom-nav-bar";
import { api } from "@/convex/_generated/api";
import { useCachedQuery } from "@/hooks/use-cached-query";

export default function TabLayout() {
  // Keep the on-phone copies fresh while signed in, for use without signal
  // (SOS SMS fallback uses the contacts; Medical ID opens offline)
  useCachedQuery("emergencyContacts", api.emergencyContacts.list);
  useCachedQuery("medicalProfile", api.medicalProfile.getMedicalProfile);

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
