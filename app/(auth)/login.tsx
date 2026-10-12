import { useSignIn, useSignUp } from "@clerk/clerk-expo";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";
import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Image,
  ImageBackground,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { authMessage } from "@/utils/errors";

import ambulance    from "@/assets/images/Ambulances.png";
import emailIcon    from "@/assets/images/email1.png";
import lockIcon     from "@/assets/images/Lock1.png";
import eyeIcon      from "@/assets/images/eyePassword.png";

// ── Validation helpers ─────────────────────────────────────────────────────────

function validateEmail(email: string): string {
  if (!email.trim()) return "Email is required.";
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!re.test(email.trim())) return "Please enter a valid email address.";
  return "";
}

// Phone number links this account to other users' emergency contacts,
// so their SOS alerts shared with "My Contacts" / communities reach you.
function validatePhone(phone: string): string {
  if (!phone.trim()) return "Phone number is required.";
  const digits = phone.replace(/\D/g, "");
  if (!/^\+?[\d\s-]+$/.test(phone.trim()) || digits.length < 9 || digits.length > 12) {
    return "Please enter a valid phone number.";
  }
  return "";
}

function validatePasswordSignUp(password: string): string {
  if (!password)                       return "Password is required.";
  if (password.length < 8)             return "Password must be at least 8 characters.";
  if (password.length > 12)            return "Password must be at most 12 characters.";
  if (!/[a-z]/.test(password))         return "Must contain at least one lowercase letter.";
  if (!/[A-Z]/.test(password))         return "Must contain at least one uppercase letter.";
  if (!/[0-9]/.test(password))         return "Must contain at least one digit.";
  if (!/[^a-zA-Z0-9]/.test(password))  return "Must contain at least one special character.";
  return "";
}

// ─────────────────────────────────────────────────────────────────────────────

export default function LoginPage() {
  const [activeTab, setActiveTab] = useState<"login" | "signup">("login");

  // --- Login state ---
  const [loginEmail,    setLoginEmail]    = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // --- Sign-up state ---
  const [signupEmail,     setSignupEmail]     = useState("");
  const [signupPhone,     setSignupPhone]     = useState("");
  const [signupPassword,  setSignupPassword]  = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // --- Per-field errors ---
  const [emailError,           setEmailError]           = useState("");
  const [phoneError,           setPhoneError]           = useState("");
  const [passwordError,        setPasswordError]        = useState("");
  const [confirmPasswordError, setConfirmPasswordError] = useState("");

  // --- UI state ---
  const [showPassword,        setShowPassword]        = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [rememberMe,          setRememberMe]          = useState(false);
  const [loading, setLoading] = useState(false);

  // --- Clerk hooks ---
  const { signIn, setActive: setSignInActive, isLoaded: signInLoaded } = useSignIn();
  const { signUp, isLoaded: signUpLoaded } = useSignUp();

  // --- Animation refs ---
  const animOpacity     = useRef(new Animated.Value(1)).current;
  const animTranslateX  = useRef(new Animated.Value(0)).current;
  const eyeScale        = useRef(new Animated.Value(1)).current;
  const eyeConfirmScale = useRef(new Animated.Value(1)).current;

  const isLogin = activeTab === "login";

  // ─── Tab switch ───────────────────────────────────────────────────────────
  const switchTab = (tab: "login" | "signup") => {
    if (tab === activeTab) return;
    setEmailError("");
    setPhoneError("");
    setPasswordError("");
    setConfirmPasswordError("");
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
  const handleLogin = async () => {
    if (!signInLoaded || !signIn) return;

    const eErr = validateEmail(loginEmail);
    const pErr = loginPassword ? "" : "Password is required.";
    setEmailError(eErr);
    setPasswordError(pErr);
    if (eErr || pErr) return;

    setLoading(true);
    try {
      let result = await signIn.create({
        identifier: loginEmail.trim(),
        password:   loginPassword,
      });

      // Clerk sometimes returns needs_first_factor when the sign-in
      // instance needs a two-step flow (create → attemptFirstFactor).
      if (result.status === "needs_first_factor") {
        result = await signIn.attemptFirstFactor({
          strategy: "password",
          password: loginPassword,
        });
      }

      if (result.status === "complete") {
        await setSignInActive({ session: result.createdSessionId });
        await SecureStore.setItemAsync("rememberMe", rememberMe ? "true" : "false");
        router.replace("/(tabs)");
      } else if (result.status === "needs_second_factor") {
        setEmailError("This account has two-factor authentication enabled. Please disable it or use a different account.");
      } else {
        setEmailError("Login could not be completed. Please try again.");
      }
    } catch (err: unknown) {
      // Clerk throws ClerkAPIResponseError with an errors[] array
      const clerkErrors = (err as any)?.errors as Array<{ code: string; message: string }> | undefined;
      if (clerkErrors?.length) {
        const { code } = clerkErrors[0];
        if (code === "form_password_incorrect") {
          setEmailError("Wrong password. Please try again.");
        } else if (code === "form_identifier_not_found") {
          setEmailError("No account found with this email.");
        } else if (code.includes("verif")) {
          setEmailError("Please verify your email before logging in.");
        } else {
          setEmailError(authMessage(err, "Login failed. Please try again."));
        }
      } else {
        const msg = err instanceof Error ? err.message.toLowerCase() : "";
        if (msg.includes("verif")) {
          setEmailError("Please verify your email before logging in.");
        } else {
          setEmailError("Wrong email or password. Please try again.");
        }
      }
    } finally {
      setLoading(false);
    }
  };

  // ─── Sign-up handler ──────────────────────────────────────────────────────
  const handleSignUp = async () => {
    if (!signUpLoaded || !signUp) return;

    const eErr = validateEmail(signupEmail);
    const phErr = validatePhone(signupPhone);
    const pErr = validatePasswordSignUp(signupPassword);
    const cErr = !confirmPassword
      ? "Please confirm your password."
      : signupPassword !== confirmPassword
        ? "Passwords do not match."
        : "";
    setEmailError(eErr);
    setPhoneError(phErr);
    setPasswordError(pErr);
    setConfirmPasswordError(cErr);
    if (eErr || phErr || pErr || cErr) return;

    setLoading(true);
    try {
      await signUp.create({
        emailAddress: signupEmail.trim(),
        password:     signupPassword,
        // Copied into the Convex profile on first login (see _layout.tsx)
        unsafeMetadata: { phoneNumber: signupPhone.trim() },
      });
      await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
      router.push("/verify-email");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message.toLowerCase() : "";
      if (msg.includes("already") || msg.includes("taken") || msg.includes("in use") || msg.includes("exists")) {
        setEmailError("This email is already registered. Try logging in instead.");
      } else {
        setEmailError("Registration failed. Please try again.");
      }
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
        <KeyboardAvoidingView
          style={{
            flex: 0.68,
            backgroundColor: "#FFFFFF",
            borderTopLeftRadius: 32,
            borderTopRightRadius: 32,
          }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
        <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <View
          style={{
            flex: 1,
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
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingBottom: 16 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
          <Animated.View
            style={{
              gap: 12,
              paddingTop: 16,
              opacity: animOpacity,
              transform: [{ translateX: animTranslateX }],
            }}
          >
            {/* Email field */}
            <View>
              <Text style={{ color: "#020202", fontSize: 14, marginBottom: 6 }}>
                {"Email  "}
                <Text style={{ color: "#FF0000", fontSize: 11 }}>{"*johndoe@gmail.com"}</Text>
              </Text>
              <View style={[fieldStyle, emailError ? { borderColor: "#DE2A2A" } : {}]}>
                <Image source={emailIcon} resizeMode="stretch" style={{ width: 22, height: 18, marginRight: 10 }} />
                <TextInput
                  placeholder="Enter your email..."
                  placeholderTextColor="#C4C1C1"
                  value={isLogin ? loginEmail : signupEmail}
                  onChangeText={(text) => {
                    isLogin ? setLoginEmail(text) : setSignupEmail(text);
                    if (emailError) setEmailError("");
                  }}
                  onBlur={() => setEmailError(validateEmail(isLogin ? loginEmail : signupEmail))}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  style={{ flex: 1, color: "#020202", fontSize: 14 }}
                />
              </View>
              {emailError !== "" && (
                <Text style={{ color: "#DE2A2A", fontSize: 12, marginTop: 4 }}>{emailError}</Text>
              )}
            </View>

            {/* Phone field (sign-up only) */}
            {!isLogin && (
              <View>
                <Text style={{ color: "#020202", fontSize: 14, marginBottom: 6 }}>
                  {"Phone Number  "}
                  <Text style={{ color: "#FF0000", fontSize: 11 }}>{"*012-345 6789"}</Text>
                </Text>
                <View style={[fieldStyle, phoneError ? { borderColor: "#DE2A2A" } : {}]}>
                  <Ionicons name="call-outline" size={20} color="#020202" style={{ marginRight: 10 }} />
                  <TextInput
                    placeholder="Enter your phone number..."
                    placeholderTextColor="#C4C1C1"
                    value={signupPhone}
                    onChangeText={(text) => {
                      setSignupPhone(text);
                      if (phoneError) setPhoneError("");
                    }}
                    onBlur={() => setPhoneError(validatePhone(signupPhone))}
                    keyboardType="phone-pad"
                    style={{ flex: 1, color: "#020202", fontSize: 14 }}
                  />
                </View>
                {phoneError !== "" && (
                  <Text style={{ color: "#DE2A2A", fontSize: 12, marginTop: 4 }}>{phoneError}</Text>
                )}
              </View>
            )}

            {/* Password field */}
            <View>
              <Text style={{ color: "#020202", fontSize: 14, marginBottom: 6 }}>{"Password"}</Text>
              <View style={[fieldStyle, passwordError ? { borderColor: "#DE2A2A" } : {}]}>
                <Image source={lockIcon} resizeMode="stretch" style={{ width: 18, height: 20, marginRight: 10 }} />
                <TextInput
                  placeholder="Enter your password..."
                  placeholderTextColor="#C4C1C1"
                  value={isLogin ? loginPassword : signupPassword}
                  onChangeText={(text) => {
                    isLogin ? setLoginPassword(text) : setSignupPassword(text);
                    if (passwordError) setPasswordError("");
                  }}
                  onBlur={() => {
                    if (!isLogin) setPasswordError(validatePasswordSignUp(signupPassword));
                  }}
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
              {passwordError !== "" && (
                <Text style={{ color: "#DE2A2A", fontSize: 12, marginTop: 4 }}>{passwordError}</Text>
              )}
            </View>

            {/* Confirm Password (sign-up only) OR Remember me / Forgot password (login only) */}
            {!isLogin ? (
              <View>
                <Text style={{ color: "#020202", fontSize: 14, marginBottom: 6 }}>{"Confirm Password"}</Text>
                <View style={[fieldStyle, confirmPasswordError ? { borderColor: "#DE2A2A" } : {}]}>
                  <Image source={lockIcon} resizeMode="stretch" style={{ width: 18, height: 20, marginRight: 10 }} />
                  <TextInput
                    placeholder="Confirm your password..."
                    placeholderTextColor="#C4C1C1"
                    value={confirmPassword}
                    onChangeText={(text) => {
                      setConfirmPassword(text);
                      if (confirmPasswordError) setConfirmPasswordError("");
                    }}
                    onBlur={() => {
                      if (!confirmPassword) {
                        setConfirmPasswordError("Please confirm your password.");
                      } else if (signupPassword !== confirmPassword) {
                        setConfirmPasswordError("Passwords do not match.");
                      } else {
                        setConfirmPasswordError("");
                      }
                    }}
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
                {confirmPasswordError !== "" && (
                  <Text style={{ color: "#DE2A2A", fontSize: 12, marginTop: 4 }}>{confirmPasswordError}</Text>
                )}
              </View>
            ) : (
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <TouchableOpacity
                  style={{ flexDirection: "row", alignItems: "center" }}
                  onPress={() => setRememberMe((p) => !p)}
                  activeOpacity={0.7}
                >
                  <View style={{
                    width: 18, height: 18, borderRadius: 4, borderWidth: 1, marginRight: 6,
                    alignItems: "center", justifyContent: "center",
                    borderColor: rememberMe ? "#DE2A2A" : "#000000",
                    backgroundColor: rememberMe ? "#DE2A2A" : "transparent",
                  }}>
                    {rememberMe && <Text style={{ color: "#FFFFFF", fontSize: 11, fontWeight: "bold" }}>{"✓"}</Text>}
                  </View>
                  <Text style={{ color: "#020202", fontSize: 13 }}>{"Remember me"}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => router.push("/forgot-password")}>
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
          </ScrollView>
        </View>
        </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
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
