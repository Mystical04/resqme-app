import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

type FallDetectionContextType = {
  isAlertVisible: boolean;
  countdown: number;
  triggerFallDetection: (timer: number) => void;
  dismissFallAlert: (navigateToSos?: boolean) => void;
  appNotificationsEnabled: boolean;
  setAppNotificationsEnabled: (v: boolean) => void;
};

const FallDetectionContext = createContext<FallDetectionContextType>({
  isAlertVisible: false,
  countdown: 20,
  triggerFallDetection: () => {},
  dismissFallAlert: () => {},
  appNotificationsEnabled: true,
  setAppNotificationsEnabled: () => {},
});

export function FallDetectionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [isAlertVisible, setIsAlertVisible] = useState(false);
  const [countdown, setCountdown] = useState(20);
  const [appNotificationsEnabled, setAppNotificationsEnabled] = useState(true);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const notifIdRef = useRef<string | null>(null);

  function clearCountdown() {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }

  async function clearNotification() {
    if (notifIdRef.current) {
      await Notifications.dismissNotificationAsync(notifIdRef.current).catch(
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
        router.push("/sos-confirm");
      }
    },
    [router]
  );

  const triggerFallDetection = useCallback(
    async (timer: number) => {
      // Don't re-trigger if already showing
      if (intervalRef.current) return;

      setCountdown(timer);
      setIsAlertVisible(true);

      // Send OS notification if app notifications are enabled
      if (appNotificationsEnabled) {
        try {
          const { granted } = await Notifications.getPermissionsAsync();
          if (granted) {
            const id = await Notifications.scheduleNotificationAsync({
              content: {
                title: "ResQMe",
                body: "ResQMe detected a fall. Are you in a dire situation?",
                categoryIdentifier: "fall_detection",
                sound: true,
              },
              trigger: null,
            });
            notifIdRef.current = id;
          }
        } catch {
          // Notification failed — in-app modal still handles it
        }
      }

      // Start in-app countdown
      let remaining = timer;
      intervalRef.current = setInterval(() => {
        remaining -= 1;
        setCountdown(remaining);
        if (remaining <= 0) {
          clearCountdown();
          clearNotification();
          setIsAlertVisible(false);
          router.push("/sos-confirm");
        }
      }, 1000);
    },
    [appNotificationsEnabled, router]
  );

  // Handle notification action responses (Yes/No tapped from OS notification)
  useEffect(() => {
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
      }}
    >
      {children}
    </FallDetectionContext.Provider>
  );
}

export const useFallDetection = () => useContext(FallDetectionContext);
