import { api } from "@/convex/_generated/api";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

type TimerOption = 10 | 20 | 30;

const SosTimerContext = createContext<{
  sosTimer: TimerOption;
  setSosTimer: (v: TimerOption) => void;
}>({ sosTimer: 20, setSosTimer: () => {} });

export function SosTimerProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useConvexAuth();
  const userSettings = useQuery(api.users.getCurrentUser);
  const saveSettings = useMutation(api.users.updateSettings);

  const [sosTimer, setSosTimerState] = useState<TimerOption>(20);
  const prevUserRef = useRef<string | null>(null);

  useEffect(() => {
    if (userSettings === undefined) return;

    if (userSettings === null) {
      if (prevUserRef.current !== null) {
        prevUserRef.current = null;
        setSosTimerState(20);
      }
      return;
    }

    if (prevUserRef.current === userSettings.tokenIdentifier) return;
    prevUserRef.current = userSettings.tokenIdentifier;

    const t = userSettings.sosTimer;
    if (t === 10 || t === 20 || t === 30) setSosTimerState(t);
  }, [userSettings]);

  const setSosTimer = useCallback((v: TimerOption) => {
    setSosTimerState(v);
    if (isAuthenticated) {
      saveSettings({ sosTimer: v }).catch(console.error);
    }
  }, [isAuthenticated, saveSettings]);

  return (
    <SosTimerContext.Provider value={{ sosTimer, setSosTimer }}>
      {children}
    </SosTimerContext.Provider>
  );
}

export const useSosTimer = () => useContext(SosTimerContext);
export type { TimerOption };
