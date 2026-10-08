import { useMutation } from "convex/react";
import * as Location from "expo-location";
import { useEffect, useRef, useState } from "react";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

const HEARTBEAT_MS = 30_000;

export type Fix = { latitude: number; longitude: number; accuracy?: number };

/**
 * While the victim's SOS is active, keep sending their high-accuracy position to the
 * alert so responders follow the live location instead of the first (often rough) fix.
 * A heartbeat every 30 s while standing still lets responders tell "not moving"
 * apart from "signal lost". Updates made offline are queued by Convex and sent on reconnect.
 */
export function useShareSosLocation(alertId: Id<"alerts"> | undefined) {
  const updateLocation = useMutation(api.alerts.updateLocation);
  const [fix, setFix] = useState<Fix | null>(null);
  const lastFix = useRef<Fix | null>(null);

  useEffect(() => {
    let sub: Location.LocationSubscription | null = null;
    let cancelled = false;

    const send = (f: Fix) => {
      if (alertId) updateLocation({ id: alertId, ...f }).catch(() => {});
    };

    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted" || cancelled) return;
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 10 },
        (pos) => {
          const f: Fix = {
            latitude:  pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy:  pos.coords.accuracy ?? undefined,
          };
          lastFix.current = f;
          setFix(f);
          send(f);
        },
      );
      if (cancelled) sub.remove();
    })();

    const heartbeat = setInterval(() => {
      if (lastFix.current) send(lastFix.current);
    }, HEARTBEAT_MS);

    return () => {
      cancelled = true;
      sub?.remove();
      clearInterval(heartbeat);
    };
  }, [alertId, updateLocation]);

  return fix;
}
