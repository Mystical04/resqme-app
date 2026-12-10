import { requireOptionalNativeModule, type EventSubscription } from "expo";

type FallDetectorModule = {
  /** Starts the background service. Call while the app is open. */
  start(): boolean;
  stop(): void;
  /** True (once) if a fall happened that the app hasn't shown yet. */
  consumePendingFall(): boolean;
  /** The fall was answered: stop showing the app over the lock screen. */
  endAlert(): void;
  addListener(event: "onFall", listener: () => void): EventSubscription;
};

/** Android background fall detection; null on iOS, Expo Go and builds made before it was added. */
export const FallDetector = requireOptionalNativeModule<FallDetectorModule>("FallDetector");
