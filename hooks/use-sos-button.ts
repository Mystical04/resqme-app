import { useRouter } from "expo-router";
import { Alert } from "react-native";

import { useProfileCompletion } from "@/hooks/use-profile-completion";
import { EMERGENCY_NUMBER, callEmergency } from "@/utils/sos";

/**
 * The SOS button's behaviour, shared by the tab bar and the App Lock screen.
 * SOS stays locked until the profile is complete (unknown = not locked, never block on loading).
 */
export function useSosButton() {
  const router = useRouter();
  const completion = useProfileCompletion();
  const sosLocked = !!completion && completion.missing.length > 0;

  function pressSos() {
    if (!completion || !sosLocked) {
      router.push("/sos-confirm");
      return;
    }
    Alert.alert(
      "Complete your profile to use SOS",
      `Responders need your details to help you. Still missing: ${completion.missing.join(", ")}.\n\nIn an emergency, call ${EMERGENCY_NUMBER} now.`,
      [
        { text: `Call ${EMERGENCY_NUMBER}`, onPress: callEmergency },
        { text: "Not now", style: "cancel" },
        { text: "Complete profile", onPress: () => router.push("/(tabs)/account") },
      ],
    );
  }

  return { sosLocked, pressSos };
}
