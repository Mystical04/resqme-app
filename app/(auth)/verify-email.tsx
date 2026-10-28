import { useSignUp } from "@clerk/clerk-expo";
import { router } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  ImageBackground,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from "react-native";
import type { TextInputInstance } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import ambulance from "@/assets/images/Ambulances.png";
import { authMessage } from "@/utils/errors";
import { Palette as P } from "@/constants/theme";

// Clerk sends a 6-digit OTP code.
const CODE_LENGTH = 6;
const TOTAL_SECONDS = 300;

export default function AuthenticationPage() {
  const [code, setCode] = useState<string[]>(Array(CODE_LENGTH).fill(""));
  const [secondsLeft, setSecondsLeft] = useState(TOTAL_SECONDS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const inputs = useRef<(TextInputInstance | null)[]>([]);

  // Clerk sign-up hook — the pending signUp object is preserved in Clerk's
  // session state from the moment signUp.create() was called in login.tsx,
  // so this hook resumes the same sign-up attempt automatically.
  const { signUp, setActive, isLoaded } = useSignUp();

  // ── Countdown timer ────────────────────────────────────────────────────────
  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setInterval(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;
  const timerText = `${minutes} minute${minutes !== 1 ? "s" : ""} ${String(seconds).padStart(2, "0")} seconds`;

  // ── OTP input helpers ──────────────────────────────────────────────────────
  const handleCodeChange = (text: string, index: number) => {
    const digit = text.slice(-1);
    const next = [...code];
    next[index] = digit;
    setCode(next);
    setError("");

    if (digit && index < CODE_LENGTH - 1) {
      inputs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (key: string, index: number) => {
    if (key === "Backspace" && !code[index] && index > 0) {
      inputs.current[index - 1]?.focus();
    }
  };

  // ── Resend code ────────────────────────────────────────────────────────────
  // Asks Clerk to send a fresh OTP to the same email address.
  const handleResend = async () => {
    if (!isLoaded || !signUp) return;
    try {
      await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
      setSecondsLeft(TOTAL_SECONDS);
      setCode(Array(CODE_LENGTH).fill(""));
      setError("");
      inputs.current[0]?.focus();
    } catch (err: unknown) {
      setError(authMessage(err, "Failed to resend code. Please try again."));
    }
  };

  // ── Submit OTP ─────────────────────────────────────────────────────────────
  // What happens:
  //   1. Clerk verifies the code against the pending sign-up attempt.
  //   2. On success, setActive() saves the new session to SecureStore.
  //   3. useAuth().isSignedIn becomes true in _layout.tsx.
  //   4. InitialLayout's routing effect redirects to /(tabs).
  //   5. InitialLayout's upsertUser effect creates the Convex user record.
  const handleSubmitCode = async () => {
    if (!isLoaded || !signUp) return;

    const fullCode = code.join("");
    if (fullCode.length < CODE_LENGTH) {
      setError("Please enter the complete 6-digit code.");
      return;
    }

    setError("");
    setLoading(true);

    try {
      const result = await signUp.attemptEmailAddressVerification({
        code: fullCode,
      });

      if (result.status === "complete") {
        await setActive({ session: result.createdSessionId });
        router.replace("/(tabs)");
      } else {
        // Clerk may require additional verification steps in some configurations.
        setError("Verification incomplete. Please try again.");
      }
    } catch (err: unknown) {
      setError(authMessage(err, "Invalid code. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: P.red }}
      edges={["top", "left", "right"]}
    >
      <View style={{ flex: 1 }}>
        {/* ── Header ── */}
        <View style={{ flex: 0.32 }}>
          <ImageBackground
            source={ambulance}
            resizeMode="stretch"
            style={{
              flex: 1,
              justifyContent: "center",
              alignItems: "center",
              paddingHorizontal: 24,
            }}
          >
            <Text
              style={{
                color: "#FFFFFF",
                fontSize: 24,
                marginBottom: 6,
                textAlign: "center",
              }}
            >
              {"ResQMe"}
            </Text>
            <Text
              style={{
                color: "#FFFFFF",
                fontSize: 36,
                fontWeight: "bold",
                marginBottom: 10,
                textAlign: "center",
              }}
            >
              {"Authentication"}
            </Text>
            <Text
              style={{ color: "#FFFFFF", fontSize: 16, textAlign: "center" }}
            >
              {"Enter the authentication code sent to your registered email."}
            </Text>
          </ImageBackground>
        </View>

        {/* ── White card ── */}
        <View
          style={{
            flex: 0.68,
            backgroundColor: "#FFFFFF",
            borderTopLeftRadius: 48,
            borderTopRightRadius: 48,
            paddingHorizontal: 20,
            paddingBottom: 32,
            paddingTop: 24,
            elevation: 4,
          }}
        >
          <Text
            style={{
              color: P.ink,
              fontSize: 16,
              fontWeight: "bold",
              textAlign: "center",
              marginBottom: 20,
              paddingHorizontal: 8,
            }}
          >
            {"A 6-digit code has been sent to your email address."}
          </Text>

          {/* Timer */}
          <Text style={{ color: P.ink, fontSize: 13, marginBottom: 10 }}>
            {"Code valid for "}
            <Text style={{ color: P.ink, fontWeight: "700" }}>
              {timerText}
            </Text>
          </Text>

          {/* OTP input boxes */}
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              marginBottom: 8,
            }}
          >
            {code.map((digit, index) => (
              <TextInput
                key={index}
                ref={(ref) => {
                  inputs.current[index] = ref;
                }}
                value={digit}
                onChangeText={(text) => handleCodeChange(text, index)}
                onKeyPress={({ nativeEvent }) =>
                  handleKeyPress(nativeEvent.key, index)
                }
                keyboardType="number-pad"
                maxLength={1}
                style={{
                  width: 46,
                  height: 57,
                  borderColor: error ? P.red : P.border,
                  borderRadius: 18,
                  borderWidth: 1,
                  textAlign: "center",
                  fontSize: 20,
                  color: P.ink,
                  backgroundColor: "#FFFFFF",
                }}
              />
            ))}
          </View>

          {/* Error message */}
          {error !== "" && (
            <Text style={{ color: P.red, fontSize: 13, marginBottom: 8 }}>
              {error}
            </Text>
          )}

          {/* Resend */}
          <TouchableOpacity
            style={{ alignSelf: "flex-end", marginBottom: 28 }}
            onPress={handleResend}
            disabled={loading || secondsLeft > 0}
          >
            <Text
              style={{
                color: secondsLeft > 0 ? P.textTertiary : P.red,
                fontSize: 13,
              }}
            >
              {"Resend Code"}
            </Text>
          </TouchableOpacity>

          {/* Submit */}
          <TouchableOpacity
            style={{
              backgroundColor: P.ink,
              opacity: loading ? 0.6 : 1,
              borderRadius: 48,
              paddingVertical: 22,
              alignItems: "center",
            }}
            onPress={handleSubmitCode}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text
                style={{ color: "#FFFFFF", fontSize: 20, fontWeight: "bold" }}
              >
                {"Submit Code"}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}
