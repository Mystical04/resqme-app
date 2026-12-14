import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useRouter, useSegments, type ErrorBoundaryProps } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import 'react-native-reanimated';

import { ClerkProvider, useAuth, useUser } from '@clerk/clerk-expo';
import { tokenCache } from '@clerk/clerk-expo/token-cache';
import { ConvexProviderWithClerk } from 'convex/react-clerk';
import { ConvexReactClient, useConvexAuth, useMutation } from 'convex/react';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { Palette as P } from '@/constants/theme';
import { api } from '@/convex/_generated/api';
import { SosTimerProvider } from '@/context/sos-timer-context';
import { FallTimerProvider } from '@/context/fall-timer-context';
import { FallDetectionProvider } from '@/context/fall-detection-context';
import { FallDetectionAlert } from '@/components/fall-detection-alert';
import { OfflineBanner } from '@/components/offline-banner';
import type { Id } from '@/convex/_generated/dataModel';
import { callEmergency, clearOfflineData, clearPendingSos, EMERGENCY_NUMBER, loadPendingSos, OUTBOX_MAX_AGE_MS } from '@/utils/sos';
import { Notifications } from '@/utils/notifications';
import { ContactAlertNotifier } from '@/components/contact-alert-notifier';
import { AppLockScreen } from '@/components/app-lock-screen';
import { SpamBlockScreen } from '@/components/spam-block-screen';
import { AppLockProvider, useAppLock } from '@/context/app-lock-context';
import { registerForPush, unregisterPush } from '@/utils/push';
import { ActivityIndicator, Alert, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

Notifications?.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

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
function InitialLayout({ hasSeenOnboarding, rememberMe, setHasSeenOnboarding }: { hasSeenOnboarding: boolean | null; rememberMe: boolean | null; setHasSeenOnboarding: (v: boolean) => void }) {
  const { isSignedIn, isLoaded, signOut } = useAuth();
  const rememberMeCheckDoneRef = useRef(false);
  const { isAuthenticated: isConvexAuthenticated } = useConvexAuth();
  const segments = useSegments();
  const router = useRouter();
  const colorScheme = useColorScheme();
  const upsertUser = useMutation(api.users.upsertUser);
  const { user } = useUser();
  // Phone number entered on the sign-up form (see login.tsx handleSignUp)
  const signUpPhone = user?.unsafeMetadata?.phoneNumber as string | undefined;
  const signUpDob = user?.unsafeMetadata?.dateOfBirth as string | undefined;

  // Sync the Convex user record only after the Convex client has the JWT.
  // Using isConvexAuthenticated (not Clerk's isSignedIn) avoids a race where
  // the mutation fires before ConvexProviderWithClerk has propagated the token,
  // which caused ctx.auth.getUserIdentity() to return null on the server.
  useEffect(() => {
    if (!isConvexAuthenticated) return;
    upsertUser({ phoneNumber: signUpPhone, dateOfBirth: signUpDob }).catch(console.error);
  }, [isConvexAuthenticated, signUpPhone, signUpDob]);

  // Push token for contact alerts (when a contact who saved you sends an SOS)
  const updatePushToken = useMutation(api.users.updatePushToken);
  const removePushToken = useMutation(api.users.removePushToken);
  useEffect(() => {
    if (isConvexAuthenticated) registerForPush(updatePushToken);
  }, [isConvexAuthenticated, updatePushToken]);

  // Offline outbox: an SOS saved without signal that never reached the server
  // (e.g. the app was closed). Ask once per launch whether to send it now.
  const createAlert = useMutation(api.alerts.create);
  const outboxCheckedRef = useRef(false);
  useEffect(() => {
    if (!isConvexAuthenticated || outboxCheckedRef.current) return;
    outboxCheckedRef.current = true;
    loadPendingSos().then((sos) => {
      if (!sos) return;
      if (Date.now() - sos.savedAt > OUTBOX_MAX_AGE_MS) {
        clearPendingSos();
        return;
      }
      const time = new Date(sos.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      Alert.alert('Unsent SOS', `Your SOS from ${time} may not have been sent. Send it now?`, [
        { text: 'Discard', style: 'destructive', onPress: () => clearPendingSos() },
        {
          text: 'Send SOS',
          onPress: async () => {
            try {
              // Same clientRequestId: if it did reach the server, no duplicate is created
              const alertId = await createAlert({
                ...sos.args,
                shareWithCommunityIds: sos.args.shareWithCommunityIds as Id<'communities'>[],
              });
              await clearPendingSos();
              router.push({
                pathname: '/sos-broadcast',
                params: { alertId, share: sos.share, ...(sos.args.category ? { category: sos.args.category } : {}) },
              } as any);
            } catch {
              Alert.alert('SOS not sent', `Please press the SOS button again, or call ${EMERGENCY_NUMBER}.`);
            }
          },
        },
      ]);
    });
  }, [isConvexAuthenticated]);

  // Contacts / Medical ID copies and any unsent SOS stay on the phone only while signed in
  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      clearOfflineData();
      unregisterPush(removePushToken);
    }
  }, [isLoaded, isSignedIn, removePushToken]);

  // Route once Clerk, the onboarding flag, and the remember-me flag have resolved.
  useEffect(() => {
    if (!isLoaded || hasSeenOnboarding === null || rememberMe === null) return;

    // One-time cold-launch check: sign out if user chose not to be remembered.
    // The ref prevents this from firing on every subsequent re-render.
    if (!rememberMeCheckDoneRef.current) {
      rememberMeCheckDoneRef.current = true;
      if (isSignedIn && rememberMe === false) {
        signOut();
        return; // routing will re-run once isSignedIn flips to false
      }
    }

    const inTabsGroup = segments[0] === '(tabs)';
    const inAuthGroup = segments[0] === '(auth)';
    const inRootModal = ['sos-confirm', 'sos-broadcast', 'medical-id', 'responder-accepted', 'responder-arrived', 'sos-accepted', 'case-report', 'responder-report', 'emergency-history', 'faq', 'terms', 'cpr-guides', 'cpr-adult', 'cpr-child', 'cpr-baby', 'bleeding-guides', 'citations', 'seizures-guides', 'choking-guides', 'choking-partial', 'choking-complete', 'burns-guides', 'health-facilities', 'settings', 'verification', 'responder-terms'].includes(segments[0] ?? '');

    if (isSignedIn && !inTabsGroup && !inRootModal) {
      router.replace('/(tabs)');
    } else if (!isSignedIn && inTabsGroup) {
      // If the user was already inside the app (tabs), they've seen onboarding —
      // always send them to the login page, not getstarted.
      router.replace('/login');
    } else if (!isSignedIn && !inTabsGroup && !inAuthGroup && hasSeenOnboarding === false) {
      router.replace('/get-started');
    }
  }, [isSignedIn, isLoaded, segments, hasSeenOnboarding, rememberMe]);

  // Re-read SecureStore on every navigation when state still says false.
  // get-started.tsx awaits the SecureStore write before calling router.replace,
  // so by the time segments change the new value is already on disk.
  useEffect(() => {
    if (hasSeenOnboarding !== false) return;
    SecureStore.getItemAsync('hasSeenOnboarding').then((val) => {
      if (val === 'true') setHasSeenOnboarding(true);
    });
  }, [segments]);

  const isReady = isLoaded && hasSeenOnboarding !== null && rememberMe !== null;

  // App Lock covers everything except the SOS screens, so an SOS never waits for an unlock
  const { locked } = useAppLock();
  const showAppLock = isSignedIn && locked && !['sos-confirm', 'sos-broadcast', 'sos-accepted'].includes(segments[0] ?? '');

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
        <Stack.Screen name="(auth)/emergency"           options={{ presentation: 'fullScreenModal', headerShown: false }} />
        <Stack.Screen name="modal"                      options={{ presentation: 'modal', title: 'Modal' }} />
        <Stack.Screen name="sos-confirm"               options={{ presentation: 'fullScreenModal', headerShown: false }} />
        <Stack.Screen name="sos-broadcast"             options={{ presentation: 'fullScreenModal', headerShown: false }} />
        <Stack.Screen name="medical-id"                options={{ headerShown: false }} />
        <Stack.Screen name="verification"              options={{ headerShown: false }} />
        <Stack.Screen name="responder-terms"           options={{ headerShown: false }} />
        <Stack.Screen name="responder-accepted"        options={{ presentation: 'fullScreenModal', headerShown: false }} />
        <Stack.Screen name="responder-arrived"         options={{ presentation: 'fullScreenModal', headerShown: false }} />
        <Stack.Screen name="sos-accepted"             options={{ presentation: 'fullScreenModal', headerShown: false }} />
        <Stack.Screen name="case-report"              options={{ headerShown: false }} />
        <Stack.Screen name="responder-report"         options={{ headerShown: false }} />
        <Stack.Screen name="emergency-history"        options={{ headerShown: false }} />
        <Stack.Screen name="faq"                      options={{ headerShown: false }} />
        <Stack.Screen name="terms"                    options={{ headerShown: false }} />
        <Stack.Screen name="cpr-guides"              options={{ headerShown: false }} />
        <Stack.Screen name="cpr-adult"               options={{ headerShown: false }} />
        <Stack.Screen name="cpr-child"               options={{ headerShown: false }} />
        <Stack.Screen name="cpr-baby"                options={{ headerShown: false }} />
        <Stack.Screen name="bleeding-guides"         options={{ headerShown: false }} />
        <Stack.Screen name="citations"              options={{ headerShown: false }} />
        <Stack.Screen name="seizures-guides"        options={{ headerShown: false }} />
        <Stack.Screen name="choking-guides"         options={{ headerShown: false }} />
        <Stack.Screen name="choking-partial"        options={{ headerShown: false }} />
        <Stack.Screen name="choking-complete"       options={{ headerShown: false }} />
        <Stack.Screen name="burns-guides"           options={{ headerShown: false }} />
        <Stack.Screen name="health-facilities"     options={{ headerShown: false }} />
        <Stack.Screen name="settings"              options={{ headerShown: false }} />
      </Stack>
      {!isReady && (
        <View style={loadingStyles.overlay}>
          <ActivityIndicator color={P.ink} size="large" />
        </View>
      )}
      {showAppLock && <AppLockScreen />}
      {/* Spam lock/block covers the app, except the SOS that is still live so it can be followed or cancelled */}
      {isConvexAuthenticated && !['sos-broadcast', 'sos-accepted'].includes(segments[0] ?? '') && <SpamBlockScreen />}
      <FallDetectionAlert />
      {isConvexAuthenticated && <ContactAlertNotifier />}
      <OfflineBanner />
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
/**
 * Shown instead of Expo Router's default error screen when any screen crashes,
 * so users never see technical error details. Keeps the emergency number one tap away.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  // Details stay in the developer console only
  useEffect(() => {
    console.error('[ErrorBoundary]', error);
  }, [error]);

  return (
    <View style={errorStyles.container}>
      <Text style={errorStyles.title}>Something went wrong</Text>
      <Text style={errorStyles.body}>
        Please try again. If this is an emergency, call {EMERGENCY_NUMBER} now.
      </Text>
      <TouchableOpacity style={errorStyles.primary} onPress={retry} activeOpacity={0.85}>
        <Text style={errorStyles.primaryText}>Try again</Text>
      </TouchableOpacity>
      <TouchableOpacity style={errorStyles.secondary} onPress={callEmergency} activeOpacity={0.85}>
        <Text style={errorStyles.secondaryText}>Call {EMERGENCY_NUMBER}</Text>
      </TouchableOpacity>
    </View>
  );
}

const errorStyles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12, backgroundColor: P.surface },
  title: { fontSize: 22, fontWeight: '700', color: P.ink },
  body: { fontSize: 15, color: P.textSecondary, textAlign: 'center', lineHeight: 21, marginBottom: 8 },
  primary: { alignSelf: 'stretch', backgroundColor: P.ink, borderRadius: 14, height: 52, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: P.surface, fontSize: 16, fontWeight: '700' },
  secondary: { alignSelf: 'stretch', borderWidth: 1.5, borderColor: P.red, borderRadius: 14, height: 52, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { color: P.red, fontSize: 16, fontWeight: '700' },
});

export default function RootLayout() {
  // null = still reading; true/false = resolved.
  const [hasSeenOnboarding, setHasSeenOnboarding] = useState<boolean | null>(null);
  const [rememberMe, setRememberMe] = useState<boolean | null>(null);

  // Kick off both SecureStore reads in parallel with Clerk's own initialisation.
  useEffect(() => {
    Promise.all([
      SecureStore.getItemAsync('hasSeenOnboarding'),
      SecureStore.getItemAsync('rememberMe'),
    ])
      .then(([onboarding, remember]) => {
        setHasSeenOnboarding(onboarding === 'true');
        // Key absent = first install or pre-feature login → treat as remembered (stay signed in).
        setRememberMe(remember === null ? true : remember === 'true');
      })
      .catch(() => {
        setHasSeenOnboarding(false);
        setRememberMe(true);
      });
  }, []);

  // Request notification permissions + set up channel/category once on mount
  useEffect(() => {
    if (!Notifications) return; // not available on Android Expo Go
    Notifications.requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: true,
        allowSound: true,
        allowCriticalAlerts: false,
      },
    }).catch(() => {});

    if (Platform.OS === 'android') {
      Notifications.setNotificationChannelAsync('fall_detection', {
        name: 'Fall Detection',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: P.red,
      });
      Notifications.setNotificationChannelAsync('contact_alerts', {
        name: 'Contact SOS Alerts',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: P.red,
      });
      Notifications.setNotificationChannelAsync('fall_detection_monitor', {
        name: 'Fall Detection Monitor',
        importance: Notifications.AndroidImportance.MIN,
        vibrationPattern: [0],
        showBadge: false,
      });
    }
    Notifications.setNotificationCategoryAsync('fall_detection', [
      { identifier: 'yes', buttonTitle: 'Yes', options: { opensAppToForeground: true } },
      { identifier: 'no',  buttonTitle: 'No',  options: { opensAppToForeground: false } },
    ]);
  }, []);

  return (
    <ClerkProvider
      publishableKey={process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!}
      tokenCache={tokenCache}
    >
      <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
        <SosTimerProvider>
          <FallTimerProvider>
            <FallDetectionProvider>
              <AppLockProvider>
                <InitialLayout hasSeenOnboarding={hasSeenOnboarding} rememberMe={rememberMe} setHasSeenOnboarding={setHasSeenOnboarding} />
              </AppLockProvider>
            </FallDetectionProvider>
          </FallTimerProvider>
        </SosTimerProvider>
      </ConvexProviderWithClerk>
    </ClerkProvider>
  );
}

const loadingStyles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
