import { router } from "expo-router";
import React, { useState } from "react";
import {
  Image,
  ImageBackground,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: "#DE2A2A" }}
      edges={["top", "left", "right"]}
    >
      <View style={{ flex: 1 }}>
        {/* Header */}
        <View style={{ flex: 0.28 }}>
          <ImageBackground
            source={{
              uri: "https://storage.googleapis.com/tagjs-prod.appspot.com/v1/O1ZSNPxzU8/pvg9om72_expires_30_days.png",
            }}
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
                fontSize: 18,
                marginBottom: 6,
                textAlign: "center",
              }}
            >
              {"ResQMe"}
            </Text>
            <Text
              style={{
                color: "#FFFFFF",
                fontSize: 28,
                fontWeight: "bold",
                marginBottom: 6,
                textAlign: "center",
              }}
            >
              {"Create Account"}
            </Text>
            <Text
              style={{ color: "#FFFFFF", fontSize: 13, textAlign: "center" }}
            >
              {"Join us today and start using our services."}
            </Text>
          </ImageBackground>
        </View>

        {/* Form card */}
        <View
          style={{
            flex: 0.72,
            backgroundColor: "#FFFFFF",
            borderTopLeftRadius: 32,
            borderTopRightRadius: 32,
            paddingTop: 20,
            paddingBottom: 16,
            paddingHorizontal: 20,
            justifyContent: "space-between",
          }}
        >
          {/* Log In / Sign Up toggle */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              backgroundColor: "#ECECEC",
              borderRadius: 48,
              padding: 5,
            }}
          >
            <TouchableOpacity
              style={{ flex: 1, alignItems: "center", paddingVertical: 10 }}
              onPress={() => router.replace("/loginpage")}
            >
              <Text style={{ color: "#020202", fontSize: 15 }}>{"Log In"}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{
                flex: 1,
                alignItems: "center",
                backgroundColor: "#FFFFFF",
                borderRadius: 48,
                paddingVertical: 10,
              }}
              onPress={() => {}}
            >
              <Text
                style={{ color: "#020202", fontSize: 15, fontWeight: "bold" }}
              >
                {"Sign Up"}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Email field */}
          <View>
            <Text style={{ color: "#020202", fontSize: 14, marginBottom: 6 }}>
              {"Email  "}
              <Text style={{ color: "#FF0000", fontSize: 11 }}>
                {"*johndoe@gmail.com"}
              </Text>
            </Text>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                borderColor: "#C4C1C1",
                borderRadius: 12,
                borderWidth: 1,
                paddingHorizontal: 12,
                paddingVertical: 8,
              }}
            >
              <Image
                source={{
                  uri: "https://storage.googleapis.com/tagjs-prod.appspot.com/v1/O1ZSNPxzU8/dedzc8z9_expires_30_days.png",
                }}
                resizeMode="stretch"
                style={{ width: 22, height: 18, marginRight: 10 }}
              />
              <TextInput
                placeholder="Enter your email"
                placeholderTextColor="#C4C1C1"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                style={{ flex: 1, color: "#020202", fontSize: 14 }}
              />
            </View>
          </View>

          {/* Password field */}
          <View>
            <Text style={{ color: "#020202", fontSize: 14, marginBottom: 6 }}>
              {"Password"}
            </Text>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                borderColor: "#C4C1C1",
                borderRadius: 12,
                borderWidth: 1,
                paddingHorizontal: 12,
                paddingVertical: 8,
              }}
            >
              <Image
                source={{
                  uri: "https://storage.googleapis.com/tagjs-prod.appspot.com/v1/O1ZSNPxzU8/3n31bb6c_expires_30_days.png",
                }}
                resizeMode="stretch"
                style={{ width: 18, height: 20, marginRight: 10 }}
              />
              <TextInput
                placeholder="Enter your password"
                placeholderTextColor="#C4C1C1"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                style={{ flex: 1, color: "#020202", fontSize: 14 }}
              />
              <Image
                source={{
                  uri: "https://storage.googleapis.com/tagjs-prod.appspot.com/v1/O1ZSNPxzU8/fvytdokk_expires_30_days.png",
                }}
                resizeMode="stretch"
                style={{ width: 22, height: 18 }}
              />
            </View>
          </View>

          {/* Confirm Password field */}
          <View>
            <Text style={{ color: "#020202", fontSize: 14, marginBottom: 6 }}>
              {"Confirm Password"}
            </Text>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                borderColor: "#C4C1C1",
                borderRadius: 12,
                borderWidth: 1,
                paddingHorizontal: 12,
                paddingVertical: 8,
              }}
            >
              <Image
                source={{
                  uri: "https://storage.googleapis.com/tagjs-prod.appspot.com/v1/O1ZSNPxzU8/3n31bb6c_expires_30_days.png",
                }}
                resizeMode="stretch"
                style={{ width: 18, height: 20, marginRight: 10 }}
              />
              <TextInput
                placeholder="Confirm your password"
                placeholderTextColor="#C4C1C1"
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry
                style={{ flex: 1, color: "#020202", fontSize: 14 }}
              />
              <Image
                source={{
                  uri: "https://storage.googleapis.com/tagjs-prod.appspot.com/v1/O1ZSNPxzU8/fvytdokk_expires_30_days.png",
                }}
                resizeMode="stretch"
                style={{ width: 22, height: 18 }}
              />
            </View>
          </View>

          {/* Register button */}
          <TouchableOpacity
            style={{
              alignItems: "center",
              backgroundColor: "#DE2A2A",
              borderRadius: 48,
              paddingVertical: 16,
            }}
            onPress={() => alert("Pressed!")}
          >
            <Text
              style={{ color: "#FFFFFF", fontSize: 15, fontWeight: "bold" }}
            >
              {"Click to Register"}
            </Text>
          </TouchableOpacity>

          {/* Or continue with */}
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <View
              style={{
                flex: 1,
                height: 1,
                backgroundColor: "#C4C4C4",
                marginRight: 8,
              }}
            />
            <Text style={{ color: "#000000", fontSize: 13 }}>
              {"Or continue with"}
            </Text>
            <View
              style={{
                flex: 1,
                height: 1,
                backgroundColor: "#C4C4C4",
                marginLeft: 8,
              }}
            />
          </View>

          {/* Google button */}
          <TouchableOpacity
            style={{
              flexDirection: "row",
              justifyContent: "center",
              alignItems: "center",
              backgroundColor: "#ECECEC",
              borderRadius: 48,
              paddingVertical: 12,
            }}
            onPress={() => alert("Pressed!")}
          >
            <Image
              source={{
                uri: "https://storage.googleapis.com/tagjs-prod.appspot.com/v1/O1ZSNPxzU8/5a2m2w4h_expires_30_days.png",
              }}
              resizeMode="stretch"
              style={{ width: 22, height: 22, marginRight: 8 }}
            />
            <Text style={{ color: "#000000", fontSize: 13 }}>
              {"Login with Google"}
            </Text>
          </TouchableOpacity>

          {/* Facebook button */}
          <TouchableOpacity
            style={{
              flexDirection: "row",
              justifyContent: "center",
              alignItems: "center",
              backgroundColor: "#ECECEC",
              borderRadius: 48,
              paddingVertical: 12,
            }}
            onPress={() => alert("Pressed!")}
          >
            <Image
              source={{
                uri: "https://storage.googleapis.com/tagjs-prod.appspot.com/v1/O1ZSNPxzU8/a5jy4091_expires_30_days.png",
              }}
              resizeMode="stretch"
              style={{ width: 22, height: 22, marginRight: 8 }}
            />
            <Text style={{ color: "#000000", fontSize: 13 }}>
              {"Login with Facebook"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
};
