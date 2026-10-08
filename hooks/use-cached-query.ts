import { useAuth } from "@clerk/clerk-expo";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "convex/react";
import type { FunctionReference, FunctionReturnType } from "convex/server";
import { useEffect, useState } from "react";

/**
 * A Convex query (with no arguments) whose last result is also kept on the phone,
 * so it is still available without signal — e.g. emergency contacts for the SMS
 * fallback and the Medical ID. Stored per signed-in user; cleared on sign-out.
 */
export function useCachedQuery<Q extends FunctionReference<"query", "public", Record<string, never>>>(
  name: string,
  query: Q,
): FunctionReturnType<Q> | undefined {
  const { userId } = useAuth();
  const key = userId ? `cache:${userId}:${name}` : null;
  const live = useQuery(query, {} as Q["_args"]);
  const [cached, setCached] = useState<FunctionReturnType<Q>>();

  useEffect(() => {
    if (!key) return;
    AsyncStorage.getItem(key)
      .then((raw) => { if (raw) setCached(JSON.parse(raw)); })
      .catch(() => {});
  }, [key]);

  useEffect(() => {
    if (key && live !== undefined) AsyncStorage.setItem(key, JSON.stringify(live)).catch(() => {});
  }, [key, live]);

  return live !== undefined ? live : cached;
}
