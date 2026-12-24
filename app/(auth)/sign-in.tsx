import { useSignIn } from "@clerk/expo";
import { Link, router } from "expo-router";
import { useEffect, useState } from "react";
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AuthDivider, AuthInput, AuthNotice, AuthSubmit } from "@/components/AuthLayout";
import { BackButton } from "@/components/BackButton";
import { GoogleButton } from "@/components/GoogleButton";
import { PhotoWall } from "@/components/PhotoWall";
import { authErrorMessage } from "@/constants/auth";
import { auth, fonts, spacing } from "@/constants/theme";

/** The keyboard takes the photos' room, so the form stays in sight while typing. */
function useKeyboardOpen() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const shown = Keyboard.addListener("keyboardDidShow", () => setOpen(true));
    const hidden = Keyboard.addListener("keyboardDidHide", () => setOpen(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  return open;
}

export default function SignInScreen() {
  const { signIn, fetchStatus } = useSignIn();
  const insets = useSafeAreaInsets();
  const typing = useKeyboardOpen();

  // Clerk accepts either identifier on this instance, so the field takes both
  // rather than making people remember which one they signed up with.
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const busy = fetchStatus === "fetching";
  const canSubmit = identifier.trim().length > 0 && password.length > 0 && !busy;

  const submit = async () => {
    if (!canSubmit) return;
    setFormError(null);

    const { error } = await signIn.password({ identifier: identifier.trim(), password });
    if (error) {
      setFormError(authErrorMessage(error, "We could not sign you in. Check your details and try again."));
      return;
    }

    if (signIn.status === "complete") {
      // Promotes the sign-in to the active session. The root layout is watching
      // that, so navigation happens on its own — no router call here.
      const { error: finalizeError } = await signIn.finalize();
      if (finalizeError) setFormError(authErrorMessage(finalizeError));
      return;
    }

    // Multi-factor and device-trust flows land here. Not enabled for this
    // project, so say so plainly rather than failing silently.
    setFormError("This account needs a verification step the app does not support yet.");
  };

  const back = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(auth)/welcome");
  };

  return (
    <View style={styles.screen}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <PhotoWall style={typing ? { height: insets.top + 64 } : styles.wall} />

          <Animated.View
            entering={FadeInDown.duration(550)}
            style={[styles.form, { paddingBottom: Math.max(spacing.lg, insets.bottom + spacing.sm) }]}
          >
            <Text style={styles.hero} accessibilityRole="header">
              Welcome <Text style={styles.heroItalic}>back.</Text>
            </Text>
            <Text style={styles.lede}>Your closet missed you.</Text>

            <View style={styles.fields}>
              <AuthInput
                label="Email or username"
                value={identifier}
                onChangeText={(v) => {
                  setIdentifier(v);
                  setFormError(null);
                }}
                placeholder="you@example.com"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="username"
                textContentType="username"
                keyboardType="email-address"
              />
              <AuthInput
                label="Password"
                value={password}
                onChangeText={(v) => {
                  setPassword(v);
                  setFormError(null);
                }}
                placeholder="Your password"
                autoCapitalize="none"
                autoComplete="current-password"
                secureTextEntry
                textContentType="password"
                onSubmitEditing={submit}
                returnKeyType="go"
              />
            </View>

            <Pressable
              onPress={() => router.push("/(auth)/reset-password")}
              accessibilityRole="button"
              hitSlop={8}
              style={styles.forgot}
            >
              <Text style={styles.forgotLabel}>Forgot password?</Text>
            </Pressable>

            {formError ? <AuthNotice message={formError} tone="error" /> : null}

            <View style={styles.submit}>
              <AuthSubmit label="Sign in" busyLabel="Signing in" onPress={submit} busy={busy} disabled={!canSubmit} />
            </View>

            <View style={styles.divider}>
              <AuthDivider />
            </View>

            <GoogleButton onError={setFormError} disabled={busy} />

            <Text style={styles.small}>
              New to Atelier?{" "}
              <Link href="/(auth)/sign-up" style={styles.link}>
                Create an account
              </Link>
            </Text>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>

      <BackButton onPress={back} style={[styles.back, { top: insets.top + spacing.sm }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: auth.cream },
  flex: { flex: 1 },
  scroll: { flexGrow: 1 },
  wall: { flex: 1, minHeight: 170 },
  form: { width: "100%", maxWidth: 440, alignSelf: "center", paddingHorizontal: 28 },
  hero: { fontFamily: fonts.displayMedium, fontSize: 38, lineHeight: 46, color: auth.espresso, textAlign: "center" },
  heroItalic: { fontFamily: fonts.displayItalic },
  lede: { fontFamily: fonts.light, fontSize: 14, lineHeight: 20, color: auth.taupe, textAlign: "center" },
  fields: { marginTop: spacing.xl, gap: spacing.lg },
  forgot: { marginTop: spacing.md, alignSelf: "flex-end" },
  forgotLabel: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: auth.taupe },
  submit: { marginTop: spacing.lg },
  divider: { marginVertical: spacing.lg },
  small: {
    marginTop: spacing.lg,
    fontFamily: fonts.light,
    fontSize: 13,
    lineHeight: 20,
    color: auth.taupe,
    textAlign: "center",
  },
  link: { fontFamily: fonts.medium, fontSize: 13, color: auth.espresso, textDecorationLine: "underline" },
  back: { position: "absolute", left: spacing.lg },
});
