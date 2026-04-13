import { router } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Image,
  ImageBackground,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const ambulance = require("@/assets/images/Ambulances.png");
const lockIcon = require("@/assets/images/Lock1.png");
const eyeIcon = require("@/assets/images/eyePassword.png");
const backIcon = require("@/assets/images/backbutton_icon.png");

export default function ResetPasswordPage() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const eyeScale = useRef(new Animated.Value(1)).current;
  const eyeConfirmScale = useRef(new Animated.Value(1)).current;

  const togglePassword = () => {
    setShowPassword((prev) => !prev);
    Animated.sequence([
      Animated.spring(eyeScale, {
        toValue: 0.7,
        useNativeDriver: true,
        speed: 50,
      }),
      Animated.spring(eyeScale, {
        toValue: 1,
        useNativeDriver: true,
        speed: 20,
        bounciness: 14,
      }),
    ]).start();
  };

  const toggleConfirmPassword = () => {
    setShowConfirmPassword((prev) => !prev);
    Animated.sequence([
      Animated.spring(eyeConfirmScale, {
        toValue: 0.7,
        useNativeDriver: true,
        speed: 50,
      }),
      Animated.spring(eyeConfirmScale, {
        toValue: 1,
        useNativeDriver: true,
        speed: 20,
        bounciness: 14,
      }),
    ]).start();
  };

  useEffect(() => {
    if (!submitted) return;
    const timer = setTimeout(() => router.replace("/loginpage"), 2000);
    return () => clearTimeout(timer);
  }, [submitted]);

  const handleSubmit = () => {
    // TODO: wire up password reset logic
    setSubmitted(true);
  };

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: "#DE2A2A" }}
      edges={["top", "left", "right"]}
    >
      <View style={{ flex: 1 }}>
        {/* Header */}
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
            {/* Back button */}
            <TouchableOpacity
              style={{
                position: "absolute",
                top: 0,
                left: 12,
                padding: 8,
              }}
              onPress={() => router.back()}
            >
              <Image
                source={backIcon}
                style={{ width: 25, height: 22 }}
                resizeMode="contain"
              />
            </TouchableOpacity>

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
              {"Reset Password"}
            </Text>
            <Text
              style={{
                color: "#FFFFFF",
                fontSize: 16,
                textAlign: "center",
              }}
            >
              {"Enter your new password to reset your password."}
            </Text>
          </ImageBackground>
        </View>

        {/* White card */}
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
          {/* Success message */}
          {submitted && (
            <Text
              style={{
                color: "#DE2A2A",
                fontSize: 16,
                fontWeight: "bold",
                textAlign: "center",
                marginBottom: 20,
              }}
            >
              {"Password changed successfully! Redirecting to login…"}
            </Text>
          )}

          {/* Password field */}
          <Text style={{ color: "#030202", fontSize: 20, marginBottom: 8 }}>
            {"Password"}
          </Text>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              borderColor: "#C4C2C2",
              borderRadius: 18,
              borderWidth: 1,
              paddingHorizontal: 16,
              paddingVertical: 14,
              marginBottom: 24,
              backgroundColor: "#FFFFFF",
            }}
          >
            <Image
              source={lockIcon}
              resizeMode="contain"
              style={{ width: 22, height: 22, marginRight: 12 }}
            />
            <TextInput
              placeholder="Enter your password"
              placeholderTextColor="rgba(3, 2, 2, 0.3)"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              style={{ flex: 1, color: "#030202", fontSize: 20 }}
            />
            <TouchableOpacity onPress={togglePassword} activeOpacity={1}>
              <Animated.Image
                source={eyeIcon}
                resizeMode="contain"
                style={{
                  width: 22,
                  height: 18,
                  opacity: showPassword ? 1 : 0.35,
                  transform: [{ scale: eyeScale }],
                }}
              />
            </TouchableOpacity>
          </View>

          {/* Confirm Password field */}
          <Text style={{ color: "#030202", fontSize: 20, marginBottom: 8 }}>
            {"Confirm Password"}
          </Text>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              borderColor: "#C4C2C2",
              borderRadius: 18,
              borderWidth: 1,
              paddingHorizontal: 16,
              paddingVertical: 14,
              marginBottom: 40,
              backgroundColor: "#FFFFFF",
            }}
          >
            <Image
              source={lockIcon}
              resizeMode="contain"
              style={{ width: 22, height: 22, marginRight: 12 }}
            />
            <TextInput
              placeholder="Confirm your password"
              placeholderTextColor="rgba(3, 2, 2, 0.3)"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry={!showConfirmPassword}
              style={{ flex: 1, color: "#030202", fontSize: 20 }}
            />
            <TouchableOpacity onPress={toggleConfirmPassword} activeOpacity={1}>
              <Animated.Image
                source={eyeIcon}
                resizeMode="contain"
                style={{
                  width: 22,
                  height: 18,
                  opacity: showConfirmPassword ? 1 : 0.35,
                  transform: [{ scale: eyeConfirmScale }],
                }}
              />
            </TouchableOpacity>
          </View>

          {/* Submit button */}
          <TouchableOpacity
            style={{
              backgroundColor: "#DE2A2A",
              borderRadius: 48,
              paddingVertical: 22,
              alignItems: "center",
            }}
            onPress={handleSubmit}
          >
            <Text
              style={{ color: "#FFFFFF", fontSize: 20, fontWeight: "bold" }}
            >
              {"Submit New Password"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}
