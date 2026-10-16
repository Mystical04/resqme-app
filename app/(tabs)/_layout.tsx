import { useAuth } from "@clerk/clerk-expo";
import { Tabs } from "expo-router";
import React, { useEffect } from "react";

import { BottomNavBar } from "@/components/bottom-nav-bar";
import { api } from "@/convex/_generated/api";
import { useCachedQuery } from "@/hooks/use-cached-query";
import { syncFastSosNumbers } from "@/utils/fast-sos-contacts";

export default function TabLayout() {
  // Keep the on-phone copies fresh while signed in, for use without signal
  // (SOS SMS fallback uses the contacts; Medical ID opens offline)
  const contacts = useCachedQuery("emergencyContacts", api.emergencyContacts.list);
  useCachedQuery("medicalProfile", api.medicalProfile.getMedicalProfile);

  // Fast SOS contacts (if turned on) follow the emergency contact list
  const { userId } = useAuth();
  useEffect(() => {
    if (userId && contacts) syncFastSosNumbers(userId, contacts.map((c) => c.phoneNumber));
  }, [userId, contacts]);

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
