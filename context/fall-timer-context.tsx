import React, { createContext, useContext, useState } from "react";

type TimerOption = 10 | 20 | 30;

const FallTimerContext = createContext<{
  fallTimer: TimerOption;
  setFallTimer: (v: TimerOption) => void;
}>({ fallTimer: 20, setFallTimer: () => {} });

export function FallTimerProvider({ children }: { children: React.ReactNode }) {
  const [fallTimer, setFallTimer] = useState<TimerOption>(20);
  return (
    <FallTimerContext.Provider value={{ fallTimer, setFallTimer }}>
      {children}
    </FallTimerContext.Provider>
  );
}

export const useFallTimer = () => useContext(FallTimerContext);
export type { TimerOption as FallTimerOption };
