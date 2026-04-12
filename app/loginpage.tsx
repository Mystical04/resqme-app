import { router } from "expo-router";
import React, { useRef, useState } from "react";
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
const emailIcon = require("@/assets/images/email1.png");
const lockIcon = require("@/assets/images/Lock1.png");
const eyeIcon = require("@/assets/images/eyePassword.png");
const googleIcon = require("@/assets/images/devicon_google.png");
const facebookIcon = require("@/assets/images/devicon_facebook.png");

export default () => {
  const [activeTab, setActiveTab] = useState<"login" | "signup">("login");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const animOpacity = useRef(new Animated.Value(1)).current;
  const animTranslateX = useRef(new Animated.Value(0)).current;
  const eyeScale = useRef(new Animated.Value(1)).current;
  const eyeConfirmScale = useRef(new Animated.Value(1)).current;

  const isLogin = activeTab === "login";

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

  const switchTab = (tab: "login" | "signup") => {
    if (tab === activeTab) return;
    const outDir = tab === "signup" ? -40 : 40;

    Animated.parallel([
      Animated.timing(animOpacity, {
        toValue: 0,
        duration: 120,
        useNativeDriver: true,
      }),
      Animated.timing(animTranslateX, {
        toValue: outDir,
        duration: 120,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setActiveTab(tab);
      animTranslateX.setValue(-outDir);
      Animated.parallel([
        Animated.timing(animOpacity, {
          toValue: 1,
          duration: 160,
          useNativeDriver: true,
        }),
        Animated.timing(animTranslateX, {
          toValue: 0,
          duration: 160,
          useNativeDriver: true,
        }),
      ]).start();
    });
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
            {/* "ResQMe" stays still */}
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

            {/* Animated: title + subtitle */}
            <Animated.View
              style={{
                alignItems: "center",
                opacity: animOpacity,
                transform: [{ translateX: animTranslateX }],
              }}
            >
              <Text
                style={{
                  color: "#FFFFFF",
                  fontSize: 28,
                  fontWeight: "bold",
                  marginBottom: 6,
                  textAlign: "center",
                }}
              >
                {isLogin ? "Welcome Back" : "Create Account"}
              </Text>
              <Text
                style={{ color: "#FFFFFF", fontSize: 13, textAlign: "center" }}
              >
                {isLogin
                  ? "Sign in to continue using our services."
                  : "Join us today and start using our services."}
              </Text>
            </Animated.View>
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
          }}
        >
          {/* Toggle pill — always visible, no animation */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              backgroundColor: "#ECECEC",
              borderRadius: 48,
              padding: 5,
              marginBottom: 4,
            }}
          >
            <TouchableOpacity
              style={[
                {
                  flex: 1,
                  alignItems: "center",
                  borderRadius: 48,
                  paddingVertical: 10,
                },
                isLogin && { backgroundColor: "#FFFFFF" },
              ]}
              onPress={() => switchTab("login")}
            >
              <Text
                style={{
                  color: "#020202",
                  fontSize: 15,
                  fontWeight: isLogin ? "bold" : "normal",
                }}
              >
                {"Log In"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                {
                  flex: 1,
                  alignItems: "center",
                  borderRadius: 48,
                  paddingVertical: 10,
                },
                !isLogin && { backgroundColor: "#FFFFFF" },
              ]}
              onPress={() => switchTab("signup")}
            >
              <Text
                style={{
                  color: "#020202",
                  fontSize: 15,
                  fontWeight: !isLogin ? "bold" : "normal",
                }}
              >
                {"Sign Up"}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Animated form content */}
          <Animated.View
            style={{
              flex: 1,
              justifyContent: "space-between",
              paddingTop: 16,
              opacity: animOpacity,
              transform: [{ translateX: animTranslateX }],
            }}
          >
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
                  source={emailIcon}
                  resizeMode="stretch"
                  style={{ width: 22, height: 18, marginRight: 10 }}
                />
                <TextInput
                  placeholder="Enter your email..."
                  placeholderTextColor="#C4C1C1"
                  value={isLogin ? loginEmail : signupEmail}
                  onChangeText={isLogin ? setLoginEmail : setSignupEmail}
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
                  paddingVertical: 15,
                }}
              >
                <Image
                  source={lockIcon}
                  resizeMode="stretch"
                  style={{ width: 18, height: 20, marginRight: 10 }}
                />
                <TextInput
                  placeholder="Enter your password..."
                  placeholderTextColor="#C4C1C1"
                  value={isLogin ? loginPassword : signupPassword}
                  onChangeText={isLogin ? setLoginPassword : setSignupPassword}
                  secureTextEntry={!showPassword}
                  style={{ flex: 1, color: "#020202", fontSize: 14 }}
                />
                <TouchableOpacity onPress={togglePassword} activeOpacity={1}>
                  <Animated.Image
                    source={eyeIcon}
                    resizeMode="stretch"
                    style={{
                      width: 22,
                      height: 18,
                      opacity: showPassword ? 1 : 0.35,
                      transform: [{ scale: eyeScale }],
                    }}
                  />
                </TouchableOpacity>
              </View>
            </View>

            {/* Confirm Password — Sign Up only */}
            {!isLogin ? (
              <View>
                <Text
                  style={{ color: "#020202", fontSize: 14, marginBottom: 6 }}
                >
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
                    paddingVertical: 15,
                  }}
                >
                  <Image
                    source={lockIcon}
                    resizeMode="stretch"
                    style={{ width: 18, height: 20, marginRight: 10 }}
                  />
                  <TextInput
                    placeholder="Confirm your password..."
                    placeholderTextColor="#C4C1C1"
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    secureTextEntry={!showConfirmPassword}
                    style={{ flex: 1, color: "#020202", fontSize: 14 }}
                  />
                  <TouchableOpacity
                    onPress={toggleConfirmPassword}
                    activeOpacity={1}
                  >
                    <Animated.Image
                      source={eyeIcon}
                      resizeMode="stretch"
                      style={{
                        width: 22,
                        height: 18,
                        opacity: showConfirmPassword ? 1 : 0.35,
                        transform: [{ scale: eyeConfirmScale }],
                      }}
                    />
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              /* Remember me / Forgot password — Log In only */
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
                <TouchableOpacity onPress={() => router.push("/forgotpassword")}>
                  <Text style={{ color: "#DE2A2A", fontSize: 13 }}>
                    {"Forgot Password?"}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Primary action button */}
            <View>
              <TouchableOpacity
                style={{
                  alignItems: "center",
                  backgroundColor: "#DE2A2A",
                  borderRadius: 48,
                  paddingVertical: 12,
                  marginBottom: isLogin ? 8 : 0,
                }}
                onPress={() => {
                  if (!isLogin) router.push("/authenticationpage");
                  else alert("Pressed!");
                }}
              >
                <Text
                  style={{ color: "#FFFFFF", fontSize: 15, fontWeight: "bold" }}
                >
                  {isLogin ? "Click to Login" : "Click to Register"}
                </Text>
              </TouchableOpacity>

              {isLogin && (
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
                    style={{
                      color: "#000000",
                      fontSize: 15,
                      fontWeight: "bold",
                    }}
                  >
                    {"Fast SOS"}
                  </Text>
                </TouchableOpacity>
              )}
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
            <View
              style={isLogin ? { flexDirection: "row", gap: 10 } : { gap: 10 }}
            >
              <TouchableOpacity
                style={[
                  {
                    flexDirection: "row",
                    justifyContent: "center",
                    alignItems: "center",
                    backgroundColor: "#ECECEC",
                    borderRadius: 48,
                    paddingVertical: 10,
                  },
                  isLogin && { flex: 1 },
                ]}
                onPress={() => alert("Pressed!")}
              >
                <Image
                  source={googleIcon}
                  resizeMode="stretch"
                  style={{ width: 22, height: 22, marginRight: 8 }}
                />
                <Text style={{ color: "#000000", fontSize: 13 }}>
                  {isLogin ? "Google" : "Login with Google"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  {
                    flexDirection: "row",
                    justifyContent: "center",
                    alignItems: "center",
                    backgroundColor: "#ECECEC",
                    borderRadius: 48,
                    paddingVertical: 10,
                  },
                  isLogin && { flex: 1 },
                ]}
                onPress={() => alert("Pressed!")}
              >
                <Image
                  source={facebookIcon}
                  resizeMode="stretch"
                  style={{ width: 22, height: 22, marginRight: 8 }}
                />
                <Text style={{ color: "#000000", fontSize: 13 }}>
                  {isLogin ? "Facebook" : "Login with Facebook"}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Don't have an account — Log In only */}
            {isLogin ? (
              <View style={{ alignItems: "center" }}>
                <Text style={{ color: "#000000", fontSize: 13 }}>
                  {"Don't have an account? "}
                  <Text
                    style={{ color: "#DE2A2A", fontWeight: "bold" }}
                    onPress={() => switchTab("signup")}
                  >
                    {"Create an account"}
                  </Text>
                </Text>
              </View>
            ) : (
              <View />
            )}
          </Animated.View>
        </View>
      </View>
    </SafeAreaView>
  );
};
