import { Ionicons } from "@expo/vector-icons";
import { useSignIn } from "@clerk/clerk-expo";
import { router } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Image,
  ImageBackground,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Palette as P } from "@/constants/theme";

const ambulance = require("@/assets/images/Ambulances.png");
const emailIcon = require("@/assets/images/email1.png");

function validateEmail(email: string): string {
  if (!email.trim()) return "Email is required.";
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!re.test(email.trim())) return "Please enter a valid email address.";
  return "";
}

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");
  const [loading, setLoading] = useState(false);

  const { signIn, isLoaded } = useSignIn();

  const handleSubmit = async () => {
    const eErr = validateEmail(email);
    setEmailError(eErr);
    if (eErr) return;
    if (!isLoaded || !signIn) return;

    setLoading(true);
    try {
      await signIn.create({
        strategy: "reset_password_email_code",
        identifier: email.trim(),
      });
      router.push("/verify-reset");
    } catch {
      // Don't reveal whether the email exists — generic message
      setEmailError("Wrong email. Please try again.");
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
            style={{
              flex: 1,
              justifyContent: "center",
              alignItems: "center",
              paddingHorizontal: 24,
            }}
          >
            <TouchableOpacity
              style={{ position: "absolute", top: 0, left: 12, padding: 8 }}
              onPress={() => router.back()}
            >
              <Ionicons name="arrow-back" size={24} color="#fff" />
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
              {"Forgot Password"}
            </Text>
            <Text
              style={{ color: "#FFFFFF", fontSize: 16, textAlign: "center" }}
            >
              {
                "Enter your registered email and we'll send a verification code to your inbox."
              }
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
          <Text style={{ color: P.ink, fontSize: 20, marginBottom: 8 }}>
            {"Email  "}
            <Text
              style={{ color: P.textTertiary, fontSize: 11 }}
            >
              {"*johndoe@gmail.com"}
            </Text>
          </Text>

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              borderColor: emailError ? P.red : P.border,
              borderRadius: 18,
              borderWidth: 1,
              paddingHorizontal: 16,
              paddingVertical: 14,
              backgroundColor: "#FFFFFF",
            }}
          >
            <Image
              source={emailIcon}
              resizeMode="stretch"
              style={{ width: 22, height: 18, marginRight: 12 }}
            />
            <TextInput
              placeholder="Enter your email"
              placeholderTextColor={P.textTertiary}
              value={email}
              onChangeText={(text) => {
                setEmail(text);
                if (emailError) setEmailError("");
              }}
              onBlur={() => setEmailError(validateEmail(email))}
              keyboardType="email-address"
              autoCapitalize="none"
              style={{ flex: 1, color: P.ink, fontSize: 20 }}
            />
          </View>

          {emailError !== "" && (
            <Text style={{ color: P.red, fontSize: 13, marginTop: 6 }}>
              {emailError}
            </Text>
          )}

          <View style={{ height: 28 }} />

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
              <Text
                style={{ color: "#FFFFFF", fontSize: 20, fontWeight: "bold" }}
              >
                {"Submit Email"}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}
