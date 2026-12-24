import { useSignUp } from "@clerk/expo";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { Link, router } from "expo-router";
import { useEffect, useState } from "react";
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from "react-native";
import Animated, { FadeInDown, FadeInRight } from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { AuthNotice, AuthSubmit } from "@/components/AuthLayout";
import { BackButton } from "@/components/BackButton";
import { CodeBoxes } from "@/components/CodeBoxes";
import { FitName } from "@/components/FitName";
import { GoogleButton } from "@/components/GoogleButton";
import { PhotoWall } from "@/components/PhotoWall";
import { authErrorMessage } from "@/constants/auth";
import { auth, colors, dna, fonts, spacing } from "@/constants/theme";

/** A wall of looks to start from, then one question to a screen. */
type Step = "start" | "name" | "email" | "password" | "code";

const QUESTIONS: Step[] = ["name", "email", "password"];

/** Which question a refusal from Clerk is about. */
const ABOUT: Record<string, Step> = { username: "name", email_address: "email", password: "password" };

function refusedStep(error: unknown): Step | undefined {
  const param = (error as { errors?: { meta?: { paramName?: string } }[] })?.errors?.[0]?.meta?.paramName;
  return param ? ABOUT[param] : undefined;
}

/** A nudge, not the rule: Clerk has the last word on what it accepts. */
function passwordStrength(password: string): { level: 1 | 2 | 3; label: string; color: string } {
  if (password.length < 8) return { level: 1, label: "Use 8 characters or more", color: auth.alert };
  const mixed = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((kind) => kind.test(password)).length;
  if (mixed >= 3 || password.length >= 14) return { level: 3, label: "Strong", color: colors.forest };
  return { level: 2, label: "Okay. A number or symbol makes it stronger", color: auth.clay };
}

export default function SignUpScreen() {
  const { signUp, fetchStatus } = useSignUp();
  const insets = useSafeAreaInsets();

  const [step, setStep] = useState<Step>("start");
  const [emailAddress, setEmailAddress] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);

  const busy = fetchStatus === "fetching";
  const answered = {
    name: username.length > 0,
    email: /\S+@\S+\.\S+/.test(emailAddress),
    password: password.length >= 8,
  };
  const canSubmitCode = code.length > 0 && !busy;

  const go = (next: Step) => {
    setFormError(null);
    setStep(next);
  };

  const createAccount = async () => {
    if (!answered.password || busy) return;
    setFormError(null);

    // Username is required by the Clerk instance, so it is sent up front rather
    // than collected in a second step after verification.
    const { error } = await signUp.password({ emailAddress, username, password });
    if (error) {
      // Back to the question that was refused, such as a taken username.
      setStep(refusedStep(error) ?? "password");
      setFormError(authErrorMessage(error, "We could not create that account."));
      return;
    }

    const { error: sendError } = await signUp.verifications.sendEmailCode();
    if (sendError) {
      setFormError(authErrorMessage(sendError, "We could not send the verification email."));
      return;
    }

    go("code");
  };

  const submitCode = async () => {
    if (!canSubmitCode) return;
    setFormError(null);

    const { error } = await signUp.verifications.verifyEmailCode({ code });
    if (error) {
      setFormError(authErrorMessage(error, "That code was not accepted. Check it and try again."));
      return;
    }

    if (signUp.status !== "complete") {
      setFormError("Your account needs more details than this app collects yet.");
      return;
    }

    // Root layout watches the session, so it navigates on its own once this
    // resolves.
    const { error: finalizeError } = await signUp.finalize();
    if (finalizeError) setFormError(authErrorMessage(finalizeError));
  };

  const changeEmail = async () => {
    await signUp.reset();
    setCode("");
    setResent(false);
    go("email");
  };

  const resend = async () => {
    setFormError(null);
    setResent(false);
    const { error } = await signUp.verifications.sendEmailCode();
    if (error) setFormError(authErrorMessage(error, "We could not send another code."));
    else setResent(true);
  };

  const back = () => {
    if (step === "code") void changeEmail();
    else if (step === "password") go("email");
    else if (step === "email") go("name");
    else if (step === "name") go("start");
    else if (router.canGoBack()) router.back();
    else router.replace("/(auth)/welcome");
  };

  // Android's back button steps back a question instead of leaving the form.
  useEffect(() => {
    if (step === "start") return;
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      back();
      return true;
    });
    return () => listener.remove();
  });

  if (step === "start") {
    return (
      <View style={styles.screen}>
        <ScrollView contentContainerStyle={styles.start} showsVerticalScrollIndicator={false}>
          <PhotoWall style={styles.wall} />

          <Animated.View
            entering={FadeInDown.duration(550)}
            style={[styles.startFoot, { paddingBottom: Math.max(spacing.lg, insets.bottom + spacing.sm) }]}
          >
            <Text style={styles.hero} accessibilityRole="header">
              Your closet,{"\n"}
              <Text style={styles.heroItalic}>but smarter.</Text>
            </Text>
            <Text style={styles.lede}>Outfits, colours and a stylist that knows what you own.</Text>

            {formError ? <AuthNotice message={formError} tone="error" /> : null}

            <View style={styles.choices}>
              <AuthSubmit label="Sign up with email" busyLabel="" onPress={() => go("name")} />
              <GoogleButton onError={setFormError} disabled={busy} />
            </View>

            <Text style={styles.small}>
              Already have an account?{" "}
              <Link href="/(auth)/sign-in" style={styles.link}>
                Sign in
              </Link>
            </Text>
            <Text style={styles.legal}>By continuing you agree to let Atelier style you from your own wardrobe.</Text>
          </Animated.View>
        </ScrollView>

        <BackButton onPress={back} style={[styles.floatingBack, { top: insets.top + spacing.sm }]} />
      </View>
    );
  }

  const number = step === "code" ? QUESTIONS.length : QUESTIONS.indexOf(step) + 1;

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={styles.bar}>
          <BackButton onPress={back} />
          <View style={styles.track} accessibilityLabel={`Question ${number} of ${QUESTIONS.length}`}>
            <LinearGradient
              colors={dna.teaser}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[styles.fill, { width: `${(number / QUESTIONS.length) * 100}%` }]}
            />
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
          <Animated.View key={step} entering={FadeInRight.duration(350)}>
            {step === "name" ? (
              <>
                <Question title={"What should we\ncall you?"} hint="Your username. No spaces, up to 20 characters." />
                <BigInput
                  accessibilityLabel="Username"
                  value={username}
                  onChangeText={(v) => {
                    setUsername(v.replace(/\s/g, ""));
                    setFormError(null);
                  }}
                  placeholder="yourname"
                  maxLength={20}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="username-new"
                  textContentType="username"
                  onSubmitEditing={() => answered.name && go("email")}
                />
              </>
            ) : step === "email" ? (
              <>
                <Text style={styles.question}>Nice to meet you,</Text>
                <FitName size={36} style={styles.questionName}>{`${username}.`}</FitName>
                <Text style={styles.hint}>Where should we send your code?</Text>
                <BigInput
                  accessibilityLabel="Email"
                  value={emailAddress}
                  onChangeText={(v) => {
                    setEmailAddress(v.trim());
                    setFormError(null);
                  }}
                  placeholder="you@example.com"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  onSubmitEditing={() => answered.email && go("password")}
                />
              </>
            ) : step === "password" ? (
              <>
                <Question title={"Last one. Lock\nyour closet."} hint="Make a password only you would know." />
                <View>
                  <BigInput
                    accessibilityLabel="Password"
                    value={password}
                    onChangeText={(v) => {
                      setPassword(v);
                      setFormError(null);
                    }}
                    placeholder="Password"
                    autoCapitalize="none"
                    autoComplete="new-password"
                    secureTextEntry={!revealed}
                    textContentType="newPassword"
                    returnKeyType="go"
                    onSubmitEditing={createAccount}
                    style={styles.withEye}
                  />
                  <Pressable
                    onPress={() => setRevealed((on) => !on)}
                    accessibilityRole="button"
                    accessibilityLabel={revealed ? "Hide password" : "Show password"}
                    hitSlop={8}
                    style={styles.eye}
                  >
                    <Ionicons name={revealed ? "eye-off-outline" : "eye-outline"} size={22} color={auth.taupe} />
                  </Pressable>
                </View>
                {password ? <StrengthMeter password={password} /> : null}
              </>
            ) : (
              <>
                <Question title="Check your email." hint={`We sent a six-digit code to ${emailAddress}.`} />
                <View style={styles.boxes}>
                  <CodeBoxes
                    value={code}
                    onChange={(v) => {
                      setCode(v);
                      setFormError(null);
                    }}
                    onSubmit={submitCode}
                  />
                </View>
              </>
            )}

            {formError ? <AuthNotice message={formError} tone="error" /> : null}
            {resent && step === "code" ? <AuthNotice message="A new code is on its way. Check spam too." /> : null}

            <View style={styles.next}>
              {step === "name" ? (
                <AuthSubmit label="Continue" busyLabel="" onPress={() => go("email")} disabled={!answered.name} />
              ) : step === "email" ? (
                <AuthSubmit label="Continue" busyLabel="" onPress={() => go("password")} disabled={!answered.email} />
              ) : step === "password" ? (
                <AuthSubmit
                  label="Create account"
                  busyLabel="Creating account"
                  onPress={createAccount}
                  busy={busy}
                  disabled={!answered.password}
                />
              ) : (
                <AuthSubmit
                  label="Verify and continue"
                  busyLabel="Verifying"
                  onPress={submitCode}
                  busy={busy}
                  disabled={!canSubmitCode}
                />
              )}
            </View>

            {step === "email" && formError ? (
              <Link href="/(auth)/sign-in" style={[styles.under, styles.link]}>
                Sign in instead
              </Link>
            ) : null}
            {step === "code" ? (
              <Pressable onPress={resend} disabled={busy} accessibilityRole="button" hitSlop={8} style={styles.under}>
                <Text style={styles.small}>
                  {"Didn't get it? "}
                  <Text style={styles.link}>Send again</Text>
                </Text>
              </Pressable>
            ) : null}
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Question({ title, hint }: { title: string; hint: string }) {
  return (
    <>
      <Text style={styles.question} accessibilityRole="header">
        {title}
      </Text>
      <Text style={styles.hint}>{hint}</Text>
    </>
  );
}

/** The one field on a question's screen: large, on a single rule, keyboard already up. */
function BigInput({ style, ...props }: TextInputProps) {
  return (
    <TextInput
      autoFocus
      returnKeyType="next"
      placeholderTextColor={auth.taupeA50}
      selectionColor={auth.clay}
      {...props}
      style={[styles.input, style]}
    />
  );
}

function StrengthMeter({ password }: { password: string }) {
  const { level, label, color } = passwordStrength(password);

  return (
    <View style={styles.meter} accessibilityLiveRegion="polite">
      <View style={styles.meterBars}>
        {[1, 2, 3].map((bar) => (
          <View key={bar} style={[styles.meterBar, bar <= level && { backgroundColor: color }]} />
        ))}
      </View>
      <Text style={styles.meterLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: auth.cream },
  flex: { flex: 1 },

  start: { flexGrow: 1 },
  wall: { flex: 1, minHeight: 200 },
  startFoot: { width: "100%", maxWidth: 440, alignSelf: "center", paddingHorizontal: 28 },
  hero: { fontFamily: fonts.displayMedium, fontSize: 40, lineHeight: 46, color: auth.espresso, textAlign: "center" },
  heroItalic: { fontFamily: fonts.displayItalic },
  lede: {
    marginTop: spacing.sm,
    fontFamily: fonts.light,
    fontSize: 14,
    lineHeight: 20,
    color: auth.taupe,
    textAlign: "center",
  },
  choices: { marginTop: spacing.xl, gap: spacing.md },
  small: {
    marginTop: spacing.lg,
    fontFamily: fonts.light,
    fontSize: 13,
    lineHeight: 20,
    color: auth.taupe,
    textAlign: "center",
  },
  link: { fontFamily: fonts.medium, fontSize: 13, color: auth.espresso, textDecorationLine: "underline" },
  legal: {
    marginTop: spacing.sm,
    fontFamily: fonts.light,
    fontSize: 11,
    lineHeight: 16,
    color: auth.taupeA80,
    textAlign: "center",
  },

  floatingBack: { position: "absolute", left: spacing.lg },

  bar: { flexDirection: "row", alignItems: "center", gap: spacing.lg, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  track: { flex: 1, height: 6, borderRadius: auth.pill, overflow: "hidden", backgroundColor: auth.espressoA10 },
  fill: { height: "100%", borderRadius: auth.pill },

  page: {
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
    paddingHorizontal: 28,
    paddingTop: spacing.xxxl,
    paddingBottom: spacing.xl,
  },
  question: { fontFamily: fonts.display, fontSize: 36, lineHeight: 43, color: auth.espresso },
  questionName: { fontFamily: fonts.displayItalic, color: auth.clay },
  hint: { marginTop: spacing.md, fontFamily: fonts.light, fontSize: 14, lineHeight: 21, color: auth.taupe },
  input: {
    marginTop: spacing.xxl,
    height: 56,
    borderBottomWidth: 2,
    borderBottomColor: auth.espresso,
    fontFamily: fonts.regular,
    fontSize: 24,
    color: auth.espresso,
  },
  withEye: { paddingRight: 40 },
  eye: { position: "absolute", right: 0, bottom: 16 },
  meter: { marginTop: spacing.md, gap: 6 },
  meterBars: { flexDirection: "row", gap: 6 },
  meterBar: { flex: 1, height: 4, borderRadius: auth.pill, backgroundColor: auth.espressoA10 },
  meterLabel: { fontFamily: fonts.light, fontSize: 12, lineHeight: 16, color: auth.taupe },
  boxes: { marginTop: spacing.xxl },
  next: { marginTop: 28 },
  under: { marginTop: spacing.lg, alignSelf: "center" },
});
