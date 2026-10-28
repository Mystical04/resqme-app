import { useAuth } from "@clerk/clerk-expo";
import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";
import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { Alert, AppState } from "react-native";

/*
 * App Lock (Account → App Lock): asks for the phone's own face / fingerprint / PIN check
 * when ResQMe opens and after it has been in the background for a while.
 * ResQMe never sees or stores any face or fingerprint data — the phone only answers yes/no.
 * The setting is kept per account on this phone. SOS, Call 999 and fall detection are never
 * behind the lock (see components/app-lock-screen.tsx).
 */

const RELOCK_AFTER_MS = 2 * 60 * 1000;
const keyFor = (userId: string) => `appLock_${userId}`;
const STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

type AppLock = {
  enabled: boolean;
  locked: boolean;
  unlock: () => Promise<void>;
  setEnabled: (on: boolean) => Promise<void>;
};

const AppLockContext = createContext<AppLock>({
  enabled: false,
  locked: false,
  unlock: async () => {},
  setEnabled: async () => {},
});

async function confirmIdentity(promptMessage: string) {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: "Cancel",
      disableDeviceFallback: false, // phone PIN / pattern if face or fingerprint fails
    });
    return result.success;
  } catch {
    return false;
  }
}

export function AppLockProvider({ children }: { children: React.ReactNode }) {
  const { userId } = useAuth();
  // Which account the loaded setting belongs to, so another account never inherits it
  const [setting, setSetting] = useState<{ userId: string; enabled: boolean } | null>(null);
  const [lockedState, setLockedState] = useState(false);
  const backgroundAt = useRef<number | null>(null);

  const enabled = !!userId && setting?.userId === userId && setting.enabled;

  // Load this account's setting; opening the app starts locked when it is on
  useEffect(() => {
    if (!userId) return;
    SecureStore.getItemAsync(keyFor(userId), STORE_OPTIONS)
      .then((value) => {
        setSetting({ userId, enabled: value === "1" });
        setLockedState(value === "1");
      })
      .catch(() => setSetting({ userId, enabled: false }));
  }, [userId]);

  // Lock again after the app has been in the background for a while
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background") {
        backgroundAt.current = Date.now();
      } else if (state === "active" && backgroundAt.current !== null) {
        if (Date.now() - backgroundAt.current >= RELOCK_AFTER_MS) setLockedState(true);
        backgroundAt.current = null;
      }
    });
    return () => sub.remove();
  }, []);

  async function unlock() {
    if (await confirmIdentity("Unlock ResQMe")) setLockedState(false);
  }

  async function setEnabled(on: boolean) {
    if (!userId) return;
    if (on) {
      const level = await LocalAuthentication.getEnrolledLevelAsync().catch(
        () => LocalAuthentication.SecurityLevel.NONE,
      );
      if (level === LocalAuthentication.SecurityLevel.NONE) {
        Alert.alert(
          "Set up a screen lock first",
          "App Lock uses your phone's face unlock, fingerprint or PIN. Add one in your phone's Settings, then try again.",
        );
        return;
      }
    }
    // Only the phone's owner can turn the lock on or off
    if (!(await confirmIdentity(on ? "Confirm to turn on App Lock" : "Confirm to turn off App Lock"))) return;
    try {
      if (on) await SecureStore.setItemAsync(keyFor(userId), "1", STORE_OPTIONS);
      else await SecureStore.deleteItemAsync(keyFor(userId), STORE_OPTIONS);
      setSetting({ userId, enabled: on });
      setLockedState(false);
    } catch {
      Alert.alert("Could not change App Lock", "Please try again.");
    }
  }

  return (
    <AppLockContext.Provider value={{ enabled, locked: enabled && lockedState, unlock, setEnabled }}>
      {children}
    </AppLockContext.Provider>
  );
}

export const useAppLock = () => useContext(AppLockContext);
