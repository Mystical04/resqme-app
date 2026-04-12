import { router } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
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
const backIcon = require("@/assets/images/backbutton_icon.png");

const TOTAL_SECONDS = 300;

export default function AuthenticationPage() {
  const [code, setCode] = useState(["", "", "", "", ""]);
  const [secondsLeft, setSecondsLeft] = useState(TOTAL_SECONDS);
  const inputs = useRef<(TextInput | null)[]>([]);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((s) => s - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;
  const timerText = `${minutes} minute${minutes !== 1 ? "s" : ""} ${String(seconds).padStart(2, "0")} second`;

  const handleCodeChange = (text: string, index: number) => {
    const newCode = [...code];
    newCode[index] = text.slice(-1);
    setCode(newCode);
    if (text && index < 4) {
      inputs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (key: string, index: number) => {
    if (key === "Backspace" && !code[index] && index > 0) {
      inputs.current[index - 1]?.focus();
    }
  };

  const handleResend = () => {
    setSecondsLeft(TOTAL_SECONDS);
    setCode(["", "", "", "", ""]);
    inputs.current[0]?.focus();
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
                style={{ width: 30, height: 22 }}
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
              {"Authentication"}
            </Text>
            <Text
              style={{
                color: "#FFFFFF",
                fontSize: 16,
                textAlign: "center",
              }}
            >
              {
                "Enter authentication code sent to your inbox in your registered email."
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
          {/* Info text */}
          <Text
            style={{
              color: "#000000",
              fontSize: 16,
              fontWeight: "bold",
              textAlign: "center",
              marginBottom: 20,
              paddingHorizontal: 8,
            }}
          >
            {"Authentication code has been sent to ****@gmail.com"}
          </Text>

          {/* Timer */}
          <Text style={{ color: "#000000", fontSize: 13, marginBottom: 10 }}>
            {"Code valid until "}
            <Text style={{ color: "#FF0000", fontStyle: "italic" }}>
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
                  width: 54,
                  height: 57,
                  borderColor: "#9A9A9A",
                  borderRadius: 18,
                  borderWidth: 1,
                  textAlign: "center",
                  fontSize: 20,
                  color: "#000000",
                  backgroundColor: "#FFFFFF",
                }}
              />
            ))}
          </View>

          {/* Resend Code */}
          <TouchableOpacity
            style={{ alignSelf: "flex-end", marginBottom: 28 }}
            onPress={handleResend}
          >
            <Text style={{ color: "#FF0000", fontSize: 13 }}>
              {"Resend Code"}
            </Text>
          </TouchableOpacity>

          {/* Submit Code button */}
          <TouchableOpacity
            style={{
              backgroundColor: "#DE2A2A",
              borderRadius: 48,
              paddingVertical: 22,
              alignItems: "center",
            }}
            onPress={() => router.replace("/loginpage")}
          >
            <Text
              style={{ color: "#FFFFFF", fontSize: 20, fontWeight: "bold" }}
            >
              {"Submit Code"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}
