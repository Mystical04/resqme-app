import { useConvex } from "convex/react";
import { useEffect, useState } from "react";

/**
 * True when the app has lost its connection to the ResQMe server for longer than
 * graceMs (short blips while reconnecting are ignored). Convex reconnects on its own
 * and replays queued mutations once the connection is back.
 */
export function useIsOffline(graceMs = 3000) {
  const convex = useConvex();
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const update = (connected: boolean) => {
      clearTimeout(timer);
      if (connected) setOffline(false);
      else timer = setTimeout(() => setOffline(true), graceMs);
    };
    update(convex.connectionState().isWebSocketConnected);
    const unsubscribe = convex.subscribeToConnectionState((s) => update(s.isWebSocketConnected));
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [convex, graceMs]);

  return offline;
}
