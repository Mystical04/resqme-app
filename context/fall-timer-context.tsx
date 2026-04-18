import { api } from "@/convex/_generated/api";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

type TimerOption = 10 | 20 | 30;

const FallTimerContext = createContext<{
  fallTimer: TimerOption;
  setFallTimer: (v: TimerOption) => void;
}>({ fallTimer: 20, setFallTimer: () => {} });

export function FallTimerProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useConvexAuth();
  const userSettings = useQuery(api.users.getCurrentUser);
  const saveSettings = useMutation(api.users.updateSettings);

  const [fallTimer, setFallTimerState] = useState<TimerOption>(20);
  const prevUserRef = useRef<string | null>(null);

  useEffect(() => {
    if (userSettings === undefined) return;

    if (userSettings === null) {
      if (prevUserRef.current !== null) {
        prevUserRef.current = null;
        setFallTimerState(20);
      }
      return;
    }

    if (prevUserRef.current === userSettings.tokenIdentifier) return;
    prevUserRef.current = userSettings.tokenIdentifier;

    const t = userSettings.fallTimer;
    if (t === 10 || t === 20 || t === 30) setFallTimerState(t);
  }, [userSettings]);

  const setFallTimer = useCallback((v: TimerOption) => {
    setFallTimerState(v);
    if (isAuthenticated) {
      saveSettings({ fallTimer: v }).catch(console.error);
    }
  }, [isAuthenticated, saveSettings]);

  return (
    <FallTimerContext.Provider value={{ fallTimer, setFallTimer }}>
      {children}
    </FallTimerContext.Provider>
  );
}

export const useFallTimer = () => useContext(FallTimerContext);
export type { TimerOption as FallTimerOption };
