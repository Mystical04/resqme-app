import { useSignIn } from "@clerk/clerk-expo";
import { router } from "expo-router";
import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Image,
  ImageBackground,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Palette as P } from "@/constants/theme";

import ambulance from "@/assets/images/Ambulances.png";
import lockIcon  from "@/assets/images/Lock1.png";
import eyeIcon   from "@/assets/images/eyePassword.png";

function validatePassword(password: string): string {
  if (!password)                      return "Password is required.";
  if (password.length < 8)            return "Password must be at least 8 characters.";
  if (password.length > 12)           return "Password must be at most 12 characters.";
  if (!/[a-z]/.test(password))        return "Must contain at least one lowercase letter.";
  if (!/[A-Z]/.test(password))        return "Must contain at least one uppercase letter.";
  if (!/[0-9]/.test(password))        return "Must contain at least one digit.";
  if (!/[^a-zA-Z0-9]/.test(password)) return "Must contain at least one special character.";
  return "";
}

export default function ResetPasswordPage() {
  const [password,              setPassword]              = useState("");
  const [confirmPassword,       setConfirmPassword]       = useState("");
  const [showPassword,          setShowPassword]          = useState(false);
  const [showConfirmPassword,   setShowConfirmPassword]   = useState(false);
  const [passwordError,         setPasswordError]         = useState("");
  const [confirmPasswordError,  setConfirmPasswordError]  = useState("");
  const [loading,               setLoading]               = useState(false);

  const eyeScale        = useRef(new Animated.Value(1)).current;
  const eyeConfirmScale = useRef(new Animated.Value(1)).current;

  const { signIn, setActive, isLoaded } = useSignIn();

  const togglePassword = () => {
    setShowPassword((p) => !p);
    Animated.sequence([
      Animated.spring(eyeScale, { toValue: 0.7, useNativeDriver: true, speed: 50 }),
      Animated.spring(eyeScale, { toValue: 1,   useNativeDriver: true, speed: 20, bounciness: 14 }),
    ]).start();
  };

  const toggleConfirmPassword = () => {
    setShowConfirmPassword((p) => !p);
    Animated.sequence([
      Animated.spring(eyeConfirmScale, { toValue: 0.7, useNativeDriver: true, speed: 50 }),
      Animated.spring(eyeConfirmScale, { toValue: 1,   useNativeDriver: true, speed: 20, bounciness: 14 }),
    ]).start();
  };

  const handleSubmit = async () => {
    const pErr = validatePassword(password);
    const cErr = !confirmPassword
      ? "Please confirm your password."
      : password !== confirmPassword
        ? "Passwords do not match."
        : "";
    setPasswordError(pErr);
    setConfirmPasswordError(cErr);
    if (pErr || cErr) return;
    if (!isLoaded || !signIn) return;

    setLoading(true);
    try {
      const result = await signIn.resetPassword({ password });
      if (result.status === "complete") {
        await setActive({ session: result.createdSessionId });
        router.replace("/login");
      } else {
        setPasswordError("Password reset incomplete. Please try again.");
      }
    } catch {
      setPasswordError("Failed to reset password. Please try again.");
    } finally {
      setLoading(false);
    }
  };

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
            style={{ flex: 1, justifyContent: "center", alignItems: "center", paddingHorizontal: 24 }}
          >
            <Text style={{ color: "#FFFFFF", fontSize: 24, marginBottom: 6, textAlign: "center" }}>
              {"ResQMe"}
            </Text>
            <Text style={{ color: "#FFFFFF", fontSize: 36, fontWeight: "bold", marginBottom: 10, textAlign: "center" }}>
              {"Reset Password"}
            </Text>
            <Text style={{ color: "#FFFFFF", fontSize: 16, textAlign: "center" }}>
              {"Enter your new password below."}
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
            paddingTop: 32,
            elevation: 4,
          }}
        >
          {/* Password field */}
          <Text style={{ color: P.ink, fontSize: 20, marginBottom: 8 }}>{"Password"}</Text>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              borderColor: passwordError ? P.red : P.border,
              borderRadius: 18,
              borderWidth: 1,
              paddingHorizontal: 16,
              paddingVertical: 14,
              backgroundColor: "#FFFFFF",
            }}
          >
            <Image source={lockIcon} resizeMode="contain" style={{ width: 22, height: 22, marginRight: 12 }} />
            <TextInput
              placeholder="Enter your new password"
              placeholderTextColor={P.textTertiary}
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                if (passwordError) setPasswordError("");
              }}
              onBlur={() => setPasswordError(validatePassword(password))}
              secureTextEntry={!showPassword}
              style={{ flex: 1, color: P.ink, fontSize: 20 }}
            />
            <TouchableOpacity onPress={togglePassword} activeOpacity={1}>
              <Animated.Image
                source={eyeIcon}
                resizeMode="contain"
                style={{ width: 22, height: 18, opacity: showPassword ? 1 : 0.35, transform: [{ scale: eyeScale }] }}
              />
            </TouchableOpacity>
          </View>
          {passwordError !== "" && (
            <Text style={{ color: P.red, fontSize: 13, marginTop: 6 }}>{passwordError}</Text>
          )}

          <View style={{ height: 24 }} />

          {/* Confirm Password field */}
          <Text style={{ color: P.ink, fontSize: 20, marginBottom: 8 }}>{"Confirm Password"}</Text>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              borderColor: confirmPasswordError ? P.red : P.border,
              borderRadius: 18,
              borderWidth: 1,
              paddingHorizontal: 16,
              paddingVertical: 14,
              backgroundColor: "#FFFFFF",
            }}
          >
            <Image source={lockIcon} resizeMode="contain" style={{ width: 22, height: 22, marginRight: 12 }} />
            <TextInput
              placeholder="Confirm your new password"
              placeholderTextColor={P.textTertiary}
              value={confirmPassword}
              onChangeText={(text) => {
                setConfirmPassword(text);
                if (confirmPasswordError) setConfirmPasswordError("");
              }}
              onBlur={() => {
                if (!confirmPassword)             setConfirmPasswordError("Please confirm your password.");
                else if (password !== confirmPassword) setConfirmPasswordError("Passwords do not match.");
                else                             setConfirmPasswordError("");
              }}
              secureTextEntry={!showConfirmPassword}
              style={{ flex: 1, color: P.ink, fontSize: 20 }}
            />
            <TouchableOpacity onPress={toggleConfirmPassword} activeOpacity={1}>
              <Animated.Image
                source={eyeIcon}
                resizeMode="contain"
                style={{ width: 22, height: 18, opacity: showConfirmPassword ? 1 : 0.35, transform: [{ scale: eyeConfirmScale }] }}
              />
            </TouchableOpacity>
          </View>
          {confirmPasswordError !== "" && (
            <Text style={{ color: P.red, fontSize: 13, marginTop: 6 }}>{confirmPasswordError}</Text>
          )}

          <View style={{ height: 40 }} />

          {/* Submit */}
          <TouchableOpacity
            style={{
              backgroundColor: P.ink,
              opacity: loading ? 0.6 : 1,
              borderRadius: 48,
              paddingVertical: 22,
              alignItems: "center",
            }}
            onPress={handleSubmit}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={{ color: "#FFFFFF", fontSize: 20, fontWeight: "bold" }}>{"Submit New Password"}</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}
