import { router } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  Image,
  ImageBackground,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const ambulance = require("@/assets/images/Ambulances.png");
const emailIcon = require("@/assets/images/email1.png");
const backIcon = require("@/assets/images/backbutton_icon.png");

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!submitted) return;
    const timer = setTimeout(() => router.replace("/resetpassword"), 2000);
    return () => clearTimeout(timer);
  }, [submitted]);

  const handleSubmit = () => {
    if (!email.trim()) {
      setError(true);
      return;
    }
    setError(false);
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
              {"Forgot Password"}
            </Text>
            <Text
              style={{
                color: "#FFFFFF",
                fontSize: 16,
                textAlign: "center",
              }}
            >
              {
                "Enter your registered email and wait for the password reset instructions in your inbox."
              }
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
            paddingTop: 24,
            elevation: 4,
          }}
        >
          {/* Success message — shown after submit */}
          {submitted && (
            <Text
              style={{
                color: "#000000",
                fontSize: 16,
                fontWeight: "bold",
                textAlign: "center",
                marginBottom: 16,
                paddingHorizontal: 8,
              }}
            >
              {"Reset password link has been sent to ***@gmail.com"}
            </Text>
          )}

          {/* Spacer when no success message */}
          {!submitted && !error && <View style={{ height: 48 }} />}

          {/* Error message */}
          {error && (
            <Text
              style={{
                color: "#DE2A2A",
                fontSize: 14,
                textAlign: "center",
                marginBottom: 12,
              }}
            >
              {"Please enter your email address."}
            </Text>
          )}

          {/* Email label */}
          <Text style={{ color: "#030202", fontSize: 20, marginBottom: 8 }}>
            {"Email  "}
            <Text
              style={{ color: "#FF0000", fontSize: 11, fontStyle: "italic" }}
            >
              {"*johndoe@gmail.com"}
            </Text>
          </Text>

          {/* Email input */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              borderColor: "#C4C2C2",
              borderRadius: 18,
              borderWidth: 1,
              paddingHorizontal: 16,
              paddingVertical: 14,
              marginBottom: 28,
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
              placeholderTextColor="rgba(3, 2, 2, 0.3)"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              style={{ flex: 1, color: "#030202", fontSize: 20 }}
            />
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
              {"Submit Email"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}
