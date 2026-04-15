import { useAuth, useSignIn, useSignUp } from "@clerk/clerk-expo";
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

import ambulance    from "@/assets/images/Ambulances.png";
import emailIcon    from "@/assets/images/email1.png";
import lockIcon     from "@/assets/images/Lock1.png";
import eyeIcon      from "@/assets/images/eyePassword.png";
import googleIcon   from "@/assets/images/devicon_google.png";
import facebookIcon from "@/assets/images/devicon_facebook.png";

export default function LoginPage() {
  const [activeTab, setActiveTab] = useState<"login" | "signup">("login");

  // --- Login state ---
  const [loginEmail,    setLoginEmail]    = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // --- Sign-up state ---
  const [signupEmail,       setSignupEmail]       = useState("");
  const [signupPassword,    setSignupPassword]    = useState("");
  const [confirmPassword,   setConfirmPassword]   = useState("");

  // --- UI state ---
  const [showPassword,        setShowPassword]        = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState("");

  // --- Clerk hooks ---
  // Both hooks are always called (rule of hooks) even though only one is
  // used at a time depending on the active tab.
  const { isSignedIn } = useAuth();
  const { signIn, setActive: setSignInActive, isLoaded: signInLoaded } = useSignIn();
  const { signUp, isLoaded: signUpLoaded } = useSignUp();

  // --- Animation refs ---
  const animOpacity    = useRef(new Animated.Value(1)).current;
  const animTranslateX = useRef(new Animated.Value(0)).current;
  const eyeScale       = useRef(new Animated.Value(1)).current;
  const eyeConfirmScale = useRef(new Animated.Value(1)).current;

  const isLogin = activeTab === "login";

  // ─── Tab switch animation ──────────────────────────────────────────────────
  const switchTab = (tab: "login" | "signup") => {
    if (tab === activeTab) return;
    setError("");
    const outDir = tab === "signup" ? -40 : 40;

    Animated.parallel([
      Animated.timing(animOpacity,    { toValue: 0, duration: 120, useNativeDriver: true }),
      Animated.timing(animTranslateX, { toValue: outDir, duration: 120, useNativeDriver: true }),
    ]).start(() => {
      setActiveTab(tab);
      animTranslateX.setValue(-outDir);
      Animated.parallel([
        Animated.timing(animOpacity,    { toValue: 1, duration: 160, useNativeDriver: true }),
        Animated.timing(animTranslateX, { toValue: 0, duration: 160, useNativeDriver: true }),
      ]).start();
    });
  };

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

  // ─── Login handler ────────────────────────────────────────────────────────
  // What happens:
  //   1. Clerk verifies the email + password against its user database.
  //   2. On success, setActive() saves the session to SecureStore.
  //   3. useAuth().isSignedIn becomes true in _layout.tsx.
  //   4. The routing effect in InitialLayout redirects to /(tabs).
  //   5. The upsertUser effect in InitialLayout creates/syncs the Convex record.
  const handleLogin = async () => {
    if (isSignedIn) {
      router.replace("/(tabs)");
      return;
    }
    if (!signInLoaded || !signIn) return;
    if (!loginEmail || !loginPassword) {
      setError("Please enter your email and password.");
      return;
    }

    setError("");
    setLoading(true);

    try {
      const result = await signIn.create({
        identifier: loginEmail.trim(),
        password:   loginPassword,
      });

      if (result.status === "complete") {
        await setSignInActive({ session: result.createdSessionId });
        router.replace("/(tabs)");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.toLowerCase().includes("invalid identifier")) {
        setError("Email not found. Please check your email address.");
      } else if (msg.toLowerCase().includes("password")) {
        setError("Incorrect password. Please try again.");
      } else {
        setError(msg || "Login failed. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  // ─── Sign-up handler ──────────────────────────────────────────────────────
  // What happens:
  //   1. Clerk creates the account and sends a 6-digit OTP to the email.
  //   2. We navigate to authenticationpage.tsx where the user enters the code.
  //   3. authenticationpage.tsx calls signUp.attemptEmailAddressVerification()
  //      to complete the flow and activate the session.
  const handleSignUp = async () => {
    if (!signUpLoaded || !signUp) return;
    if (!signupEmail || !signupPassword || !confirmPassword) {
      setError("Please fill in all fields.");
      return;
    }
    if (signupPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setError("");
    setLoading(true);

    try {
      // Create the account in Clerk.
      await signUp.create({
        emailAddress: signupEmail.trim(),
        password:     signupPassword,
      });

      // Ask Clerk to send the OTP verification email.
      await signUp.prepareEmailAddressVerification({ strategy: "email_code" });

      // Move to the OTP screen. The signUp object is preserved by Clerk's
      // session state, so authenticationpage can access it via useSignUp().
      router.push("/authenticationpage");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Registration failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // ─── Render ───────────────────────────────────────────────────────────────
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: "#DE2A2A" }}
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
            <Animated.View style={{ alignItems: "center", opacity: animOpacity, transform: [{ translateX: animTranslateX }] }}>
              <Text style={{ color: "#FFFFFF", fontSize: 28, fontWeight: "bold", marginBottom: 6, textAlign: "center" }}>
                {isLogin ? "Welcome Back" : "Create Account"}
              </Text>
              <Text style={{ color: "#FFFFFF", fontSize: 13, textAlign: "center" }}>
                {isLogin
                  ? "Sign in to continue using our services."
                  : "Join us today and start using our services."}
              </Text>
            </Animated.View>
          </ImageBackground>
        </View>

        {/* ── Form card ── */}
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
          {/* Toggle pill */}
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
            {(["login", "signup"] as const).map((tab) => (
              <TouchableOpacity
                key={tab}
                style={[
                  { flex: 1, alignItems: "center", borderRadius: 48, paddingVertical: 10 },
                  activeTab === tab && { backgroundColor: "#FFFFFF" },
                ]}
                onPress={() => switchTab(tab)}
              >
                <Text style={{ color: "#020202", fontSize: 15, fontWeight: activeTab === tab ? "bold" : "normal" }}>
                  {tab === "login" ? "Log In" : "Sign Up"}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Animated form area */}
          <Animated.View
            style={{
              flex: 1,
              justifyContent: "space-between",
              paddingTop: 16,
              opacity: animOpacity,
              transform: [{ translateX: animTranslateX }],
            }}
          >
            {/* Error message */}
            {error !== "" && (
              <Text style={{ color: "#DE2A2A", fontSize: 13, textAlign: "center", marginBottom: 4 }}>
                {error}
              </Text>
            )}

            {/* Email field */}
            <View>
              <Text style={{ color: "#020202", fontSize: 14, marginBottom: 6 }}>
                {"Email  "}
                <Text style={{ color: "#FF0000", fontSize: 11 }}>{"*johndoe@gmail.com"}</Text>
              </Text>
              <View style={fieldStyle}>
                <Image source={emailIcon} resizeMode="stretch" style={{ width: 22, height: 18, marginRight: 10 }} />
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
              <Text style={{ color: "#020202", fontSize: 14, marginBottom: 6 }}>{"Password"}</Text>
              <View style={fieldStyle}>
                <Image source={lockIcon} resizeMode="stretch" style={{ width: 18, height: 20, marginRight: 10 }} />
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
                    style={{ width: 22, height: 18, opacity: showPassword ? 1 : 0.35, transform: [{ scale: eyeScale }] }}
                  />
                </TouchableOpacity>
              </View>
            </View>

            {/* Confirm Password (sign-up only) OR Remember me / Forgot password (login only) */}
            {!isLogin ? (
              <View>
                <Text style={{ color: "#020202", fontSize: 14, marginBottom: 6 }}>{"Confirm Password"}</Text>
                <View style={fieldStyle}>
                  <Image source={lockIcon} resizeMode="stretch" style={{ width: 18, height: 20, marginRight: 10 }} />
                  <TextInput
                    placeholder="Confirm your password..."
                    placeholderTextColor="#C4C1C1"
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    secureTextEntry={!showConfirmPassword}
                    style={{ flex: 1, color: "#020202", fontSize: 14 }}
                  />
                  <TouchableOpacity onPress={toggleConfirmPassword} activeOpacity={1}>
                    <Animated.Image
                      source={eyeIcon}
                      resizeMode="stretch"
                      style={{ width: 22, height: 18, opacity: showConfirmPassword ? 1 : 0.35, transform: [{ scale: eyeConfirmScale }] }}
                    />
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <View style={{ width: 18, height: 18, borderColor: "#000000", borderRadius: 4, borderWidth: 1, marginRight: 6 }} />
                  <Text style={{ color: "#020202", fontSize: 13 }}>{"Remember me"}</Text>
                </View>
                <TouchableOpacity onPress={() => router.push("/forgotpassword")}>
                  <Text style={{ color: "#DE2A2A", fontSize: 13 }}>{"Forgot Password?"}</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Primary action button */}
            <View>
              <TouchableOpacity
                style={{
                  alignItems: "center",
                  backgroundColor: loading ? "#e57373" : "#DE2A2A",
                  borderRadius: 48,
                  paddingVertical: 12,
                  marginBottom: isLogin ? 8 : 0,
                }}
                onPress={isLogin ? handleLogin : handleSignUp}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={{ color: "#FFFFFF", fontSize: 15, fontWeight: "bold" }}>
                    {isLogin ? "Click to Login" : "Click to Register"}
                  </Text>
                )}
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
                  onPress={() => alert("Fast SOS pressed!")}
                >
                  <Text style={{ color: "#000000", fontSize: 15, fontWeight: "bold" }}>{"Fast SOS"}</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Or continue with */}
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <View style={{ flex: 1, height: 1, backgroundColor: "#C4C4C4", marginRight: 8 }} />
              <Text style={{ color: "#000000", fontSize: 13 }}>{"Or continue with"}</Text>
              <View style={{ flex: 1, height: 1, backgroundColor: "#C4C4C4", marginLeft: 8 }} />
            </View>

            {/* Social buttons */}
            <View style={isLogin ? { flexDirection: "row", gap: 10 } : { gap: 10 }}>
              <TouchableOpacity
                style={[socialBtnStyle, isLogin && { flex: 1 }]}
                onPress={() => alert("Google sign-in coming soon!")}
              >
                <Image source={googleIcon} resizeMode="stretch" style={{ width: 22, height: 22, marginRight: 8 }} />
                <Text style={{ color: "#000000", fontSize: 13 }}>{isLogin ? "Google" : "Login with Google"}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[socialBtnStyle, isLogin && { flex: 1 }]}
                onPress={() => alert("Facebook sign-in coming soon!")}
              >
                <Image source={facebookIcon} resizeMode="stretch" style={{ width: 22, height: 22, marginRight: 8 }} />
                <Text style={{ color: "#000000", fontSize: 13 }}>{isLogin ? "Facebook" : "Login with Facebook"}</Text>
              </TouchableOpacity>
            </View>

            {/* Don't have an account (login tab only) */}
            {isLogin ? (
              <View style={{ alignItems: "center" }}>
                <Text style={{ color: "#000000", fontSize: 13 }}>
                  {"Don't have an account? "}
                  <Text style={{ color: "#DE2A2A", fontWeight: "bold" }} onPress={() => switchTab("signup")}>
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
}

// ─── Shared styles ────────────────────────────────────────────────────────────
const fieldStyle = {
  flexDirection: "row" as const,
  alignItems: "center" as const,
  borderColor: "#C4C1C1",
  borderRadius: 12,
  borderWidth: 1,
  paddingHorizontal: 12,
  paddingVertical: 15,
};

const socialBtnStyle = {
  flexDirection: "row" as const,
  justifyContent: "center" as const,
  alignItems: "center" as const,
  backgroundColor: "#ECECEC",
  borderRadius: 48,
  paddingVertical: 10,
};
