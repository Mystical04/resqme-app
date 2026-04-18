import React, { createContext, useContext, useState } from "react";

type TimerOption = 10 | 20 | 30;

const SosTimerContext = createContext<{
  sosTimer: TimerOption;
  setSosTimer: (v: TimerOption) => void;
}>({ sosTimer: 20, setSosTimer: () => {} });

export function SosTimerProvider({ children }: { children: React.ReactNode }) {
  const [sosTimer, setSosTimer] = useState<TimerOption>(20);
  return (
    <SosTimerContext.Provider value={{ sosTimer, setSosTimer }}>
      {children}
    </SosTimerContext.Provider>
  );
}

export const useSosTimer = () => useContext(SosTimerContext);
export type { TimerOption };
