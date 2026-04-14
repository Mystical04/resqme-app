import { Tabs } from 'expo-router';
import React from 'react';

import { HapticTab } from '@/components/haptic-tab';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export default function TabLayout() {
  const colorScheme = useColorScheme();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Colors[colorScheme ?? 'light'].tint,
        headerShown: false,
        tabBarButton: HapticTab,
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarStyle: { display: 'none' },
        }}
      />
      {/* getstarted.tsx still exists as a file so Expo Router would auto-add it
          as a tab. Declaring it here with tabBarButton: () => null hides it
          from the tab bar completely while keeping the route accessible. */}
      <Tabs.Screen
        name="getstarted"
        options={{
          tabBarButton: () => null,
        }}
      />
    </Tabs>
  );
}
