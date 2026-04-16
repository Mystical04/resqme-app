import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { useRouter, useSegments, Stack } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import 'react-native-reanimated';

import { ClerkProvider, useAuth } from '@clerk/clerk-expo';
import { tokenCache } from '@clerk/clerk-expo/token-cache';
import { ConvexProviderWithClerk } from 'convex/react-clerk';
import { ConvexReactClient, useConvexAuth, useMutation } from 'convex/react';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { api } from '@/convex/_generated/api';

const convex = new ConvexReactClient(process.env.EXPO_PUBLIC_CONVEX_URL!);

export const unstable_settings = {
  anchor: '(tabs)',
};

/**
 * InitialLayout
 *
 * Receives hasSeenOnboarding as a prop so the SecureStore read (started in
 * RootLayout) runs in parallel with Clerk's own initialisation rather than
 * after it. This removes the sequential blank-screen wait.
 *
 * The routing effect waits for both Clerk (isLoaded) and the onboarding flag
 * before deciding where to send the user:
 *   - Signed in                     → main tabs
 *   - Signed out, first-time user   → /get-started
 *   - Signed out, returning user    → /login
 */
function InitialLayout({ hasSeenOnboarding }: { hasSeenOnboarding: boolean | null }) {
  const { isSignedIn, isLoaded } = useAuth();
  const { isAuthenticated: isConvexAuthenticated } = useConvexAuth();
  const segments = useSegments();
  const router = useRouter();
  const colorScheme = useColorScheme();
  const upsertUser = useMutation(api.users.upsertUser);

  // Sync the Convex user record only after the Convex client has the JWT.
  // Using isConvexAuthenticated (not Clerk's isSignedIn) avoids a race where
  // the mutation fires before ConvexProviderWithClerk has propagated the token,
  // which caused ctx.auth.getUserIdentity() to return null on the server.
  useEffect(() => {
    if (!isConvexAuthenticated) return;
    upsertUser().catch(console.error);
  }, [isConvexAuthenticated]);

  // Route once both Clerk and the onboarding flag have resolved.
  useEffect(() => {
    if (!isLoaded || hasSeenOnboarding === null) return;

    const inTabsGroup = segments[0] === '(tabs)';

    if (isSignedIn && !inTabsGroup) {
      router.replace('/(tabs)');
    } else if (!isSignedIn && inTabsGroup) {
      // If the user was already inside the app (tabs), they've seen onboarding —
      // always send them to the login page, not getstarted.
      router.replace('/login');
    } else if (!isSignedIn && !inTabsGroup && hasSeenOnboarding === false) {
      router.replace('/get-started');
    }
  }, [isSignedIn, isLoaded, segments, hasSeenOnboarding]);

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack>
        <Stack.Screen name="(tabs)"                      options={{ headerShown: false }} />
        <Stack.Screen name="(onboarding)/get-started"   options={{ headerShown: false }} />
        <Stack.Screen name="(auth)/login"               options={{ headerShown: false }} />
        <Stack.Screen name="(auth)/register"            options={{ headerShown: false }} />
        <Stack.Screen name="(auth)/forgot-password"     options={{ headerShown: false }} />
        <Stack.Screen name="(auth)/reset-password"      options={{ headerShown: false }} />
        <Stack.Screen name="(auth)/verify-email"        options={{ headerShown: false }} />
        <Stack.Screen name="(auth)/verify-reset"        options={{ headerShown: false }} />
        <Stack.Screen name="modal"                      options={{ presentation: 'modal', title: 'Modal' }} />
      </Stack>
      <StatusBar style="auto" />
    </ThemeProvider>
  );
}

/**
 * RootLayout
 *
 * Starts reading the onboarding flag from SecureStore immediately — before
 * Clerk has finished hydrating. By the time Clerk is ready, the flag read is
 * usually already complete, so InitialLayout can route without any extra wait.
 *
 * ClerkLoaded is intentionally omitted. Without it, InitialLayout (and the
 * Stack) render right away so the user sees the tabs placeholder instead of a
 * blank screen while Clerk initialises. The routing effect's isLoaded guard
 * prevents any premature redirect.
 *
 * Provider order:
 *   ClerkProvider           — outermost; owns the session token
 *     ConvexProviderWithClerk — attaches the Clerk JWT to every Convex request
 *       InitialLayout         — calls useAuth + useMutation safely inside both
 */
export default function RootLayout() {
  // null = still reading; true/false = resolved.
  const [hasSeenOnboarding, setHasSeenOnboarding] = useState<boolean | null>(null);

  // Kick off the SecureStore read in parallel with Clerk's own initialisation.
  useEffect(() => {
    SecureStore.getItemAsync('hasSeenOnboarding')
      .then((value) => setHasSeenOnboarding(value === 'true'))
      .catch(() => setHasSeenOnboarding(false)); // treat read errors as first-time user
  }, []);

  return (
    <ClerkProvider
      publishableKey={process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!}
      tokenCache={tokenCache}
    >
      <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
        <InitialLayout hasSeenOnboarding={hasSeenOnboarding} />
      </ConvexProviderWithClerk>
    </ClerkProvider>
  );
}
