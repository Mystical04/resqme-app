import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { useRouter, useSegments, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import 'react-native-reanimated';

import { ClerkProvider, ClerkLoaded, useAuth } from '@clerk/clerk-expo';
import { tokenCache } from '@clerk/clerk-expo/token-cache';
import { ConvexProviderWithClerk } from 'convex/react-clerk';
import { ConvexReactClient, useMutation } from 'convex/react';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { api } from '@/convex/_generated/api';

// Instantiated once at module level — safe to share across the whole app.
const convex = new ConvexReactClient(process.env.EXPO_PUBLIC_CONVEX_URL!);

export const unstable_settings = {
  anchor: '(tabs)',
};

/**
 * InitialLayout
 *
 * Placed inside the providers so it can access Clerk's useAuth and Convex's
 * useMutation. It has two jobs:
 *
 *   1. Auth-based routing — redirect the user to the right screen depending
 *      on whether Clerk has an active session or not.
 *
 *   2. User sync — call upsertUser every time a Clerk session becomes active
 *      (first sign-in AND every subsequent app open with an existing session).
 *      This keeps the Convex users table in sync with Clerk profile fields.
 */
function InitialLayout() {
  const { isSignedIn, isLoaded } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const colorScheme = useColorScheme();
  const upsertUser = useMutation(api.users.upsertUser);

  // Sync the Convex user record whenever a Clerk session is active.
  // Running this in _layout means it fires regardless of sign-in method
  // (email/password, Google, Facebook) and also on every app restart when
  // the user already has a saved session.
  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    upsertUser().catch(console.error);
  }, [isSignedIn, isLoaded]);

  // Route the user to the correct part of the app based on auth state.
  //   - Signed in  → main tabs (if not already there)
  //   - Signed out → login page (if currently inside tabs)
  useEffect(() => {
    if (!isLoaded) return;

    const inTabsGroup = segments[0] === '(tabs)';

    if (isSignedIn && !inTabsGroup) {
      router.replace('/(tabs)');
    } else if (!isSignedIn && inTabsGroup) {
      router.replace('/loginpage');
    }
  }, [isSignedIn, isLoaded, segments]);

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack>
        <Stack.Screen name="(tabs)"              options={{ headerShown: false }} />
        <Stack.Screen name="loginpage"           options={{ headerShown: false }} />
        <Stack.Screen name="registerpage"        options={{ headerShown: false }} />
        <Stack.Screen name="forgotpassword"      options={{ headerShown: false }} />
        <Stack.Screen name="resetpassword"       options={{ headerShown: false }} />
        <Stack.Screen name="authenticationpage"  options={{ headerShown: false }} />
        <Stack.Screen name="modal"               options={{ presentation: 'modal', title: 'Modal' }} />
      </Stack>
      <StatusBar style="auto" />
    </ThemeProvider>
  );
}

/**
 * RootLayout
 *
 * Provider order matters:
 *   ClerkProvider           — must be outermost; owns the session token
 *     ConvexProviderWithClerk — reads Clerk's token and attaches it to every
 *                               Convex request (replaces plain ConvexProvider)
 *       ClerkLoaded           — delays rendering until Clerk has finished
 *                               hydrating the saved session from SecureStore,
 *                               preventing a flash to the login screen on
 *                               app restart with an existing session
 *         InitialLayout       — can now safely call useAuth + useMutation
 */
export default function RootLayout() {
  return (
    <ClerkProvider
      publishableKey={process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!}
      tokenCache={tokenCache}
    >
      <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
        <ClerkLoaded>
          <InitialLayout />
        </ClerkLoaded>
      </ConvexProviderWithClerk>
    </ClerkProvider>
  );
}
