import { useSignIn, useSignUp } from "@clerk/clerk-expo";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Image,
  ImageBackground,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { MIN_ACCOUNT_AGE, ageFromDob, formatDob } from "@/convex/age";
import { authMessage } from "@/utils/errors";
import { Palette as P } from "@/constants/theme";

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

// Children under the minimum age can't create an account (a parent or guardian helps instead)
function validateDob(dob: Date | null): string {
  if (!dob) return "Date of birth is required.";
  const age = ageFromDob(formatDob(dob));
  if (age === null || age > 120) return "Please enter a valid date of birth.";
  if (age < MIN_ACCOUNT_AGE) {
    return `You must be ${MIN_ACCOUNT_AGE} or older to create an account. Please ask a parent or guardian.`;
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
  const [signupDob,       setSignupDob]       = useState<Date | null>(null);
  const [showDobPicker,   setShowDobPicker]   = useState(false);
  // Picker opens at 18 years ago until a date is chosen
  const [defaultDob] = useState(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 18);
    return d;
  });
  const [signupPassword,  setSignupPassword]  = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // --- Per-field errors ---
  const [emailError,           setEmailError]           = useState("");
  const [phoneError,           setPhoneError]           = useState("");
  const [dobError,             setDobError]             = useState("");
  const [passwordError,        setPasswordError]        = useState("");
  const [confirmPasswordError, setConfirmPasswordError] = useState("");

  // --- UI state ---
  const [showPassword,        setShowPassword]        = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [rememberMe,          setRememberMe]          = useState(false);
  const [loading, setLoading] = useState(false);
  // Header hides while typing so the keyboard leaves room to see the field
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboardOpen(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardOpen(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  // --- Two-factor step (shown after the password when the account has 2FA on) ---
  const [needsCode, setNeedsCode] = useState(false);
  const [code,      setCode]      = useState("");
  const [codeError, setCodeError] = useState("");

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
    setDobError("");
    setShowDobPicker(false);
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
        await finishLogin(result.createdSessionId);
      } else if (result.status === "needs_second_factor") {
        setCode("");
        setCodeError("");
        setNeedsCode(true);
      } else {
        setEmailError("Login could not be completed. Please try again.");
      }
    } catch (err: unknown) {
      // Clerk throws ClerkAPIResponseError with an errors[] array
      const clerkErrors = (err as any)?.errors as Array<{ code: string; message: string; longMessage?: string }> | undefined;
      if (clerkErrors?.length) {
        const { code, longMessage } = clerkErrors[0];
        // Same text for both, so the screen never reveals which emails have an account
        if (code === "form_password_incorrect" || code === "form_identifier_not_found") {
          setEmailError("Wrong email or password. Please try again.");
        } else if (code === "user_locked") {
          // Clerk locks the account after too many wrong passwords; its message says for how long
          const wait = longMessage?.match(/try again in ([^.]+)/i)?.[1];
          setEmailError(`Too many failed attempts. Your account is locked, try again ${wait ? `in ${wait}` : "later"}.`);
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

  const finishLogin = async (sessionId: string | null) => {
    await setSignInActive!({ session: sessionId });
    await SecureStore.setItemAsync("rememberMe", rememberMe ? "true" : "false");
    router.replace("/(tabs)");
  };

  // ─── Two-factor code handler ──────────────────────────────────────────────
  const handleCode = async () => {
    if (!signIn) return;
    const value = code.trim();
    if (!value) {
      setCodeError("Enter the code from your authenticator app.");
      return;
    }
    setLoading(true);
    try {
      // 6 digits = authenticator app code; anything else = one of the saved backup codes
      const result = await signIn.attemptSecondFactor(
        /^\d{6}$/.test(value) ? { strategy: "totp", code: value } : { strategy: "backup_code", code: value },
      );
      if (result.status === "complete") await finishLogin(result.createdSessionId);
      else setCodeError("Login could not be completed. Please try again.");
    } catch (err) {
      setCodeError(authMessage(err, "Wrong code. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  // ─── Sign-up handler ──────────────────────────────────────────────────────
  const handleSignUp = async () => {
    if (!signUpLoaded || !signUp) return;

    const eErr = validateEmail(signupEmail);
    const phErr = validatePhone(signupPhone);
    const dErr = validateDob(signupDob);
    const pErr = validatePasswordSignUp(signupPassword);
    const cErr = !confirmPassword
      ? "Please confirm your password."
      : signupPassword !== confirmPassword
        ? "Passwords do not match."
        : "";
    setEmailError(eErr);
    setPhoneError(phErr);
    setDobError(dErr);
    setPasswordError(pErr);
    setConfirmPasswordError(cErr);
    if (eErr || phErr || dErr || pErr || cErr) return;

    setLoading(true);
    try {
      await signUp.create({
        emailAddress: signupEmail.trim(),
        password:     signupPassword,
        // Copied into the Convex profile on first login (see _layout.tsx)
        unsafeMetadata: { phoneNumber: signupPhone.trim(), dateOfBirth: formatDob(signupDob!) },
      });
      await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
      router.push("/verify-email");
    } catch (err: unknown) {
      // Real Clerk reason in the Metro log only; the screen shows the friendly text
      if (__DEV__) console.warn("Sign-up failed:", JSON.stringify((err as any)?.errors ?? String(err)));
      const message = authMessage(err, "Registration failed. Please try again.");
      if ((err as any)?.errors?.[0]?.code?.startsWith("form_password")) setPasswordError(message);
      else setEmailError(message);
    } finally {
      setLoading(false);
    }
  };

  // ─── Render ───────────────────────────────────────────────────────────────
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: P.red }}
      edges={["top", "left", "right"]}
    >
      <View style={{ flex: 1 }}>

        {/* ── Header ── */}
        <View style={{ flex: 0.32, display: keyboardOpen ? "none" : "flex" }}>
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
            flex: keyboardOpen ? 1 : 0.68,
            backgroundColor: "#FFFFFF",
            borderTopLeftRadius: 32,
            borderTopRightRadius: 32,
          }}
          // Android draws edge-to-edge, so the window no longer shrinks for the keyboard: pad on both
          behavior="padding"
        >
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
              backgroundColor: P.background,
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
                <Text style={{ color: P.ink, fontSize: 15, fontWeight: activeTab === tab ? "bold" : "normal" }}>
                  {tab === "login" ? "Log In" : "Sign Up"}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Animated form area */}
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingBottom: 48 }}
            keyboardShouldPersistTaps="handled"
            // Tapping outside a field or scrolling closes the keyboard (a wrapper here blocked scrolling)
            keyboardDismissMode="on-drag"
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
              <Text style={{ color: P.ink, fontSize: 14, marginBottom: 6 }}>
                {"Email  "}
                <Text style={{ color: P.textTertiary, fontSize: 11 }}>{"*johndoe@gmail.com"}</Text>
              </Text>
              <View style={[fieldStyle, emailError ? { borderColor: P.red } : {}]}>
                <Image source={emailIcon} resizeMode="stretch" style={{ width: 22, height: 18, marginRight: 10 }} />
                <TextInput
                  placeholder="Enter your email..."
                  placeholderTextColor={P.textTertiary}
                  value={isLogin ? loginEmail : signupEmail}
                  onChangeText={(text) => {
                    isLogin ? setLoginEmail(text) : setSignupEmail(text);
                    if (emailError) setEmailError("");
                  }}
                  onBlur={() => setEmailError(validateEmail(isLogin ? loginEmail : signupEmail))}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  style={{ flex: 1, color: P.ink, fontSize: 14 }}
                />
              </View>
              {emailError !== "" && (
                <Text style={{ color: P.red, fontSize: 12, marginTop: 4 }}>{emailError}</Text>
              )}
            </View>

            {/* Phone field (sign-up only) */}
            {!isLogin && (
              <View>
                <Text style={{ color: P.ink, fontSize: 14, marginBottom: 6 }}>
                  {"Phone Number  "}
                  <Text style={{ color: P.textTertiary, fontSize: 11 }}>{"*012-345 6789"}</Text>
                </Text>
                <View style={[fieldStyle, phoneError ? { borderColor: P.red } : {}]}>
                  <Ionicons name="call-outline" size={20} color={P.ink} style={{ marginRight: 10 }} />
                  <TextInput
                    placeholder="Enter your phone number..."
                    placeholderTextColor={P.textTertiary}
                    value={signupPhone}
                    onChangeText={(text) => {
                      setSignupPhone(text);
                      if (phoneError) setPhoneError("");
                    }}
                    onBlur={() => setPhoneError(validatePhone(signupPhone))}
                    keyboardType="phone-pad"
                    style={{ flex: 1, color: P.ink, fontSize: 14 }}
                  />
                </View>
                {phoneError !== "" && (
                  <Text style={{ color: P.red, fontSize: 12, marginTop: 4 }}>{phoneError}</Text>
                )}
              </View>
            )}

            {/* Date of birth (sign-up only) */}
            {!isLogin && (
              <View>
                <Text style={{ color: P.ink, fontSize: 14, marginBottom: 6 }}>
                  {"Date of Birth  "}
                  <Text style={{ color: P.textTertiary, fontSize: 11 }}>{`*${MIN_ACCOUNT_AGE} years or older`}</Text>
                </Text>
                <TouchableOpacity
                  style={[fieldStyle, dobError ? { borderColor: P.red } : {}]}
                  onPress={() => {
                    Keyboard.dismiss();
                    setShowDobPicker(true);
                  }}
                  activeOpacity={0.7}
                >
                  <Ionicons name="calendar-outline" size={20} color={P.ink} style={{ marginRight: 10 }} />
                  <Text style={{ flex: 1, color: signupDob ? P.ink : P.textTertiary, fontSize: 14 }}>
                    {signupDob ? signupDob.toLocaleDateString("en-GB") : "Select your date of birth..."}
                  </Text>
                </TouchableOpacity>
                {showDobPicker && (
                  <DateTimePicker
                    value={signupDob ?? defaultDob}
                    mode="date"
                    display={Platform.OS === "ios" ? "spinner" : "default"}
                    themeVariant="light"
                    maximumDate={new Date()}
                    onValueChange={(_event, date) => {
                      setSignupDob(date);
                      setDobError(validateDob(date));
                      // Android shows a dialog that closes once a date is picked
                      if (Platform.OS === "android") setShowDobPicker(false);
                    }}
                    onDismiss={() => setShowDobPicker(false)}
                  />
                )}
                {showDobPicker && Platform.OS === "ios" && (
                  <TouchableOpacity onPress={() => setShowDobPicker(false)} style={{ alignSelf: "flex-end" }}>
                    <Text style={{ color: P.ink, fontSize: 14, fontWeight: "bold" }}>{"Done"}</Text>
                  </TouchableOpacity>
                )}
                {dobError !== "" && (
                  <Text style={{ color: P.red, fontSize: 12, marginTop: 4 }}>{dobError}</Text>
                )}
              </View>
            )}

            {/* Password field */}
            <View>
              <Text style={{ color: P.ink, fontSize: 14, marginBottom: 6 }}>{"Password"}</Text>
              <View style={[fieldStyle, passwordError ? { borderColor: P.red } : {}]}>
                <Image source={lockIcon} resizeMode="stretch" style={{ width: 18, height: 20, marginRight: 10 }} />
                <TextInput
                  placeholder="Enter your password..."
                  placeholderTextColor={P.textTertiary}
                  value={isLogin ? loginPassword : signupPassword}
                  onChangeText={(text) => {
                    isLogin ? setLoginPassword(text) : setSignupPassword(text);
                    if (passwordError) setPasswordError("");
                  }}
                  onBlur={() => {
                    if (!isLogin) setPasswordError(validatePasswordSignUp(signupPassword));
                  }}
                  secureTextEntry={!showPassword}
                  style={{ flex: 1, color: P.ink, fontSize: 14 }}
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
                <Text style={{ color: P.red, fontSize: 12, marginTop: 4 }}>{passwordError}</Text>
              )}
            </View>

            {/* Confirm Password (sign-up only) OR Remember me / Forgot password (login only) */}
            {!isLogin ? (
              <View>
                <Text style={{ color: P.ink, fontSize: 14, marginBottom: 6 }}>{"Confirm Password"}</Text>
                <View style={[fieldStyle, confirmPasswordError ? { borderColor: P.red } : {}]}>
                  <Image source={lockIcon} resizeMode="stretch" style={{ width: 18, height: 20, marginRight: 10 }} />
                  <TextInput
                    placeholder="Confirm your password..."
                    placeholderTextColor={P.textTertiary}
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
                    style={{ flex: 1, color: P.ink, fontSize: 14 }}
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
                  <Text style={{ color: P.red, fontSize: 12, marginTop: 4 }}>{confirmPasswordError}</Text>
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
                    borderColor: rememberMe ? P.ink : P.textTertiary,
                    backgroundColor: rememberMe ? P.ink : "transparent",
                  }}>
                    {rememberMe && <Text style={{ color: "#FFFFFF", fontSize: 11, fontWeight: "bold" }}>{"✓"}</Text>}
                  </View>
                  <Text style={{ color: P.ink, fontSize: 13 }}>{"Remember me"}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => router.push("/forgot-password")}>
                  <Text style={{ color: P.ink, fontSize: 13, fontWeight: "600" }}>{"Forgot password?"}</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Primary action button */}
            <View>
              <TouchableOpacity
                style={{
                  alignItems: "center",
                  backgroundColor: P.ink,
                  opacity: loading ? 0.6 : 1,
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
                    {isLogin ? "Log in" : "Create account"}
                  </Text>
                )}
              </TouchableOpacity>

              {isLogin && (
                <TouchableOpacity
                  style={{
                    alignItems: "center",
                    borderColor: P.red,
                    borderRadius: 48,
                    borderWidth: 1,
                    paddingVertical: 12,
                  }}
                  onPress={() => router.push("/emergency")}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Ionicons name="warning" size={16} color={P.red} />
                    <Text style={{ color: P.red, fontSize: 15, fontWeight: "bold" }}>{"Fast SOS"}</Text>
                  </View>
                </TouchableOpacity>
              )}
            </View>

            {/* Don't have an account (login tab only) */}
            {isLogin ? (
              <View style={{ alignItems: "center" }}>
                <Text style={{ color: P.textSecondary, fontSize: 13 }}>
                  {"Don't have an account? "}
                  <Text style={{ color: P.ink, fontWeight: "bold" }} onPress={() => switchTab("signup")}>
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
        </KeyboardAvoidingView>
      </View>

      {/* Two-factor code: pops up over the login page after the password when the account has 2FA on */}
      <Modal visible={needsCode} transparent animationType="slide" onRequestClose={() => { if (!loading) setNeedsCode(false); }}>
        <KeyboardAvoidingView
          style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(27,31,36,0.4)" }}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <View style={{ backgroundColor: "#FFFFFF", borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 20, paddingBottom: 36, gap: 12 }}>
            <Text style={{ color: P.ink, fontSize: 18, fontWeight: "bold" }}>{"Two-factor authentication"}</Text>
            <Text style={{ color: P.textSecondary, fontSize: 13 }}>
              {"Enter the 6-digit code from your authenticator app, or one of your backup codes."}
            </Text>
            <View style={[fieldStyle, codeError ? { borderColor: P.red } : {}]}>
              <Ionicons name="key-outline" size={20} color={P.ink} style={{ marginRight: 10 }} />
              <TextInput
                placeholder="000000"
                placeholderTextColor={P.textTertiary}
                value={code}
                onChangeText={(text) => {
                  setCode(text);
                  if (codeError) setCodeError("");
                }}
                autoCapitalize="none"
                autoCorrect={false}
                autoFocus
                maxLength={12}
                style={{ flex: 1, color: P.ink, fontSize: 16, letterSpacing: 2 }}
              />
            </View>
            {codeError !== "" && (
              <Text style={{ color: P.red, fontSize: 12 }}>{codeError}</Text>
            )}
            <TouchableOpacity
              style={{ alignItems: "center", backgroundColor: P.ink, opacity: loading ? 0.6 : 1, borderRadius: 48, paddingVertical: 12 }}
              onPress={handleCode}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={{ color: "#FFFFFF", fontSize: 15, fontWeight: "bold" }}>{"Verify"}</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity style={{ alignItems: "center" }} onPress={() => setNeedsCode(false)} disabled={loading}>
              <Text style={{ color: P.ink, fontSize: 13, fontWeight: "600" }}>{"Cancel"}</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

// ─── Shared styles ────────────────────────────────────────────────────────────
const fieldStyle = {
  flexDirection: "row" as const,
  alignItems: "center" as const,
  borderColor: P.border,
  borderRadius: 12,
  borderWidth: 1,
  paddingHorizontal: 12,
  paddingVertical: 15,
};
