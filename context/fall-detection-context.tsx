import { api } from "@/convex/_generated/api";
import { Accelerometer } from "expo-sensors";
import { Notifications } from "@/utils/notifications";
import * as TaskManager from "expo-task-manager";
import { useRouter } from "expo-router";
import { Platform } from "react-native";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useFallTimer } from "@/context/fall-timer-context";

type FallDetectionContextType = {
  isAlertVisible: boolean;
  countdown: number;
  triggerFallDetection: (timer: number) => void;
  dismissFallAlert: (navigateToSos?: boolean) => void;
  appNotificationsEnabled: boolean;
  setAppNotificationsEnabled: (v: boolean) => void;
  isFallDetectionEnabled: boolean;
  setIsFallDetectionEnabled: (v: boolean) => void;
};

const FallDetectionContext = createContext<FallDetectionContextType>({
  isAlertVisible: false,
  countdown: 20,
  triggerFallDetection: () => {},
  dismissFallAlert: () => {},
  appNotificationsEnabled: true,
  setAppNotificationsEnabled: () => {},
  isFallDetectionEnabled: true,
  setIsFallDetectionEnabled: () => {},
});

// Free-fall threshold (g): magnitude below this → weightless phase
const FREE_FALL_THRESHOLD = 0.5;
// Impact threshold (g): magnitude above this after free-fall → fall detected
const IMPACT_THRESHOLD = 2.5;
// How long (ms) after free-fall ends to still count an impact
const IMPACT_WINDOW_MS = 600;
// Cooldown (ms) after a trigger to suppress re-triggering
const COOLDOWN_MS = 5000;

// Task name for the Android foreground service that keeps the JS thread alive
const FALL_DETECTION_TASK = "RESQME_FALL_DETECTION";

// Must be defined at module level per expo-task-manager requirements.
// The executor is a no-op — the real detection runs via the accelerometer
// subscription in FallDetectionProvider. This task exists solely to start
// the Android foreground service, which prevents the OS from suspending
// the JS thread when the app is backgrounded.
TaskManager.defineTask(FALL_DETECTION_TASK, async () => {});

async function startForegroundService() {
  try {
    await TaskManager.startForegroundServiceAsync(FALL_DETECTION_TASK, {
      notificationTitle: "ResQMe — Fall Detection Active",
      notificationBody: "Monitoring for falls in the background",
      notificationColor: "#DE2B2B",
    });
  } catch {
    // Foreground service unavailable (e.g. permissions not yet granted after
    // a fresh install before rebuild). Fall detection still works in foreground.
  }
}

async function stopForegroundService() {
  try {
    const running = await TaskManager.isTaskRegisteredAsync(FALL_DETECTION_TASK);
    if (running) {
      await TaskManager.stopForegroundServiceAsync(FALL_DETECTION_TASK);
    }
  } catch {
    // ignore
  }
}

export function FallDetectionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { fallTimer } = useFallTimer();
  const { isAuthenticated } = useConvexAuth();
  const userSettings = useQuery(api.users.getSettings);
  const saveSettings = useMutation(api.users.updateSettings);

  const [isAlertVisible, setIsAlertVisible] = useState(false);
  const [countdown, setCountdown] = useState(20);
  const [appNotificationsEnabled, setAppNotificationsEnabledState] = useState(true);
  const [isFallDetectionEnabled, setIsFallDetectionEnabledState] = useState(true);

  // Load settings from Convex on sign-in; reset to defaults on sign-out
  const prevUserRef = useRef<string | null>(null);
  useEffect(() => {
    if (userSettings === undefined) return;

    if (userSettings === null) {
      if (prevUserRef.current !== null) {
        prevUserRef.current = null;
        setIsFallDetectionEnabledState(true);
        setAppNotificationsEnabledState(true);
      }
      return;
    }

    if (prevUserRef.current === userSettings.tokenIdentifier) return;
    prevUserRef.current = userSettings.tokenIdentifier;

    setIsFallDetectionEnabledState(userSettings.fallDetectionEnabled ?? true);

    const dbValue = userSettings.appNotificationsEnabled;
    if (dbValue === false) {
      // If DB says false, verify OS permission. If OS permission is granted the
      // false was written by a bug (account screen mount effect) — auto-reset it.
      Notifications?.getPermissionsAsync().then(({ granted }) => {
        if (granted) {
          setAppNotificationsEnabledState(true);
          saveSettings({ appNotificationsEnabled: true }).catch(() => {});
        } else {
          setAppNotificationsEnabledState(false);
        }
      });
    } else {
      setAppNotificationsEnabledState(dbValue ?? true);
    }
  }, [userSettings, saveSettings]);

  const setIsFallDetectionEnabled = useCallback((v: boolean) => {
    setIsFallDetectionEnabledState(v);
    if (isAuthenticated) {
      saveSettings({ fallDetectionEnabled: v }).catch(console.error);
    }
  }, [isAuthenticated, saveSettings]);

  const setAppNotificationsEnabled = useCallback((v: boolean) => {
    setAppNotificationsEnabledState(v);
    if (isAuthenticated) {
      saveSettings({ appNotificationsEnabled: v }).catch(console.error);
    }
  }, [isAuthenticated, saveSettings]);

  // Android foreground service: keeps the JS thread alive when the app is
  // backgrounded so the accelerometer subscription continues to fire.
  useEffect(() => {
    if (Platform.OS !== "android") return;

    if (isFallDetectionEnabled) {
      startForegroundService();
    } else {
      stopForegroundService();
    }

    return () => {
      stopForegroundService();
    };
  }, [isFallDetectionEnabled]);

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const notifIdRef = useRef<string | null>(null);
  const lastFreeFallRef = useRef<number | null>(null);
  const lastTriggerRef = useRef<number>(0);

  function clearCountdown() {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }

  async function clearNotification() {
    if (notifIdRef.current) {
      await Notifications?.dismissNotificationAsync(notifIdRef.current).catch(
        () => {}
      );
      notifIdRef.current = null;
    }
  }

  const dismissFallAlert = useCallback(
    (navigateToSos = false) => {
      clearCountdown();
      clearNotification();
      setIsAlertVisible(false);
      if (navigateToSos) {
        router.push({ pathname: "/sos-confirm", params: { source: "fall" } });
      }
    },
    [router]
  );

  const triggerFallDetection = useCallback(
    async (timer: number) => {
      if (intervalRef.current) return;

      setCountdown(timer);
      setIsAlertVisible(true);

      if (appNotificationsEnabled && Notifications) {
        try {
          let { granted } = await Notifications.getPermissionsAsync();
          if (!granted) {
            ({ granted } = await Notifications.requestPermissionsAsync());
          }
          if (granted) {
            const id = await Notifications.scheduleNotificationAsync({
              content: {
                title: "ResQMe — Fall Detected",
                body: "ResQMe detected a fall. Are you in a dire situation?",
                categoryIdentifier: "fall_detection",
                sound: true,
                ...(Platform.OS === "android" && { channelId: "fall_detection" }),
              },
              trigger: null,
            });
            notifIdRef.current = id;
          }
        } catch {
          // Notification failed — in-app modal still handles it
        }
      }

      let remaining = timer;
      intervalRef.current = setInterval(() => {
        remaining -= 1;
        setCountdown(remaining);
        if (remaining <= 0) {
          clearCountdown();
          clearNotification();
          setIsAlertVisible(false);
          router.push({ pathname: "/sos-confirm", params: { source: "fall" } });
        }
      }, 1000);
    },
    [appNotificationsEnabled, router]
  );

  // Accelerometer fall detection: free-fall then impact
  useEffect(() => {
    if (!isFallDetectionEnabled) return;

    Accelerometer.setUpdateInterval(100);
    const sub = Accelerometer.addListener(({ x, y, z }) => {
      const magnitude = Math.sqrt(x * x + y * y + z * z);
      const now = Date.now();

      if (magnitude < FREE_FALL_THRESHOLD) {
        lastFreeFallRef.current = now;
      } else if (
        magnitude > IMPACT_THRESHOLD &&
        lastFreeFallRef.current !== null &&
        now - lastFreeFallRef.current <= IMPACT_WINDOW_MS &&
        now - lastTriggerRef.current > COOLDOWN_MS
      ) {
        lastFreeFallRef.current = null;
        lastTriggerRef.current = now;
        triggerFallDetection(fallTimer);
      }
    });

    return () => sub.remove();
  }, [isFallDetectionEnabled, fallTimer, triggerFallDetection]);

  // Handle notification action responses (Yes/No tapped from OS notification)
  useEffect(() => {
    if (!Notifications) return;
    const sub = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const action = response.actionIdentifier;
        if (action === "yes") {
          dismissFallAlert(true);
        } else if (action === "no") {
          dismissFallAlert(false);
        }
      }
    );
    return () => sub.remove();
  }, [dismissFallAlert]);

  return (
    <FallDetectionContext.Provider
      value={{
        isAlertVisible,
        countdown,
        triggerFallDetection,
        dismissFallAlert,
        appNotificationsEnabled,
        setAppNotificationsEnabled,
        isFallDetectionEnabled,
        setIsFallDetectionEnabled,
      }}
    >
      {children}
    </FallDetectionContext.Provider>
  );
}

export const useFallDetection = () => useContext(FallDetectionContext);
