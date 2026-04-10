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
  const [textInput1, onChangeTextInput1] = useState("");
  const [password, onChangePassword] = useState("");

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: "#DE2A2A" }}
      edges={["top", "left", "right"]}
    >
      <View style={{ flex: 1 }}>
        {/* Header */}
        <View style={{ flex: 0.32 }}>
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
                fontSize: 40,
                fontWeight: "bold",
                marginBottom: 6,
                textAlign: "center",
              }}
            >
              {"Welcome Back"}
            </Text>
            <Text
              style={{ color: "#FFFFFF", fontSize: 13, textAlign: "justify" }}
            >
              {"Sign in to continue using our services."}
            </Text>
          </ImageBackground>
        </View>

        {/* Form card */}
        <View
          style={{
            flex: 0.68,
            backgroundColor: "#FFFFFF",
            borderTopLeftRadius: 32,
            borderTopRightRadius: 32,
            paddingTop: 15,
            paddingBottom: 35,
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
              style={{
                flex: 1,
                alignItems: "center",
                backgroundColor: "#FFFFFF",
                borderRadius: 48,
                paddingVertical: 10,
              }}
              onPress={() => alert("Pressed!")}
            >
              <Text
                style={{ color: "#020202", fontSize: 15, fontWeight: "bold" }}
              >
                {"Log In"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{ flex: 1, alignItems: "center", paddingVertical: 10 }}
              onPress={() => alert("Pressed!")}
            >
              <Text style={{ color: "#020202", fontSize: 15 }}>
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
                paddingVertical: 15,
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
                placeholder="Enter your email..."
                placeholderTextColor="#C4C1C1"
                value={textInput1}
                onChangeText={onChangeTextInput1}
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
                paddingVertical: 15,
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
                placeholder="Enter your password..."
                placeholderTextColor="#C4C1C1"
                value={password}
                onChangeText={onChangePassword}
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

          {/* Remember me / Forgot password */}
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <View
                style={{
                  width: 18,
                  height: 18,
                  borderColor: "#000000",
                  borderRadius: 4,
                  borderWidth: 1,
                  marginRight: 6,
                }}
              />
              <Text style={{ color: "#020202", fontSize: 13 }}>
                {"Remember me"}
              </Text>
            </View>
            <Text style={{ color: "#DE2A2A", fontSize: 13 }}>
              {"Forgot Password?"}
            </Text>
          </View>

          {/* Login / Guest buttons */}
          <View>
            <TouchableOpacity
              style={{
                alignItems: "center",
                backgroundColor: "#DE2A2A",
                borderRadius: 48,
                paddingVertical: 12,
                marginBottom: 8,
              }}
              onPress={() => alert("Pressed!")}
            >
              <Text
                style={{ color: "#FFFFFF", fontSize: 15, fontWeight: "bold" }}
              >
                {"Click to Login"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{
                alignItems: "center",
                borderColor: "#DE2A2A",
                borderRadius: 48,
                borderWidth: 1,
                paddingVertical: 12,
              }}
              onPress={() => alert("Pressed!")}
            >
              <Text
                style={{ color: "#000000", fontSize: 15, fontWeight: "bold" }}
              >
                {"Fast SOS"}
              </Text>
            </TouchableOpacity>
          </View>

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

          {/* Social buttons */}
          <View style={{ flexDirection: "row", gap: 10 }}>
            <TouchableOpacity
              style={{
                flex: 1,
                flexDirection: "row",
                justifyContent: "center",
                alignItems: "center",
                backgroundColor: "#ECECEC",
                borderRadius: 48,
                paddingVertical: 10,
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
              <Text style={{ color: "#000000", fontSize: 13 }}>{"Google"}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{
                flex: 1,
                flexDirection: "row",
                justifyContent: "center",
                alignItems: "center",
                backgroundColor: "#ECECEC",
                borderRadius: 48,
                paddingVertical: 10,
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
                {"Facebook"}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Sign up link */}
          <View style={{ alignItems: "center" }}>
            <Text style={{ color: "#000000", fontSize: 13 }}>
              {"Don't have an account? "}
              <Text style={{ color: "#DE2A2A", fontWeight: "bold" }}>
                {"Create an account"}
              </Text>
            </Text>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
};
