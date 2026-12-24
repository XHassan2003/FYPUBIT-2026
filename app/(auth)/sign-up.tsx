import { useSignUp } from "@clerk/expo";
import { Link, router } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AuthNotice, AuthSubmit } from "@/components/AuthLayout";
import { BackButton } from "@/components/BackButton";
import { CodeBoxes } from "@/components/CodeBoxes";
import { FitName } from "@/components/FitName";
import { GoogleButton } from "@/components/GoogleButton";
import { PhotoWall } from "@/components/PhotoWall";
import { BigInput, NewPasswordInput, Question, QuestionScreen, SendAgain, stepStyles } from "@/components/Questions";
import { authErrorMessage } from "@/constants/auth";
import { auth, fonts, spacing } from "@/constants/theme";

/** A wall of looks to start from, then one question to a screen. */
type Step = "start" | "name" | "email" | "password" | "code";

const QUESTIONS: Step[] = ["name", "email", "password"];

/** Which question a refusal from Clerk is about. */
const ABOUT: Record<string, Step> = { username: "name", email_address: "email", password: "password" };

function refusedStep(error: unknown): Step | undefined {
  const param = (error as { errors?: { meta?: { paramName?: string } }[] })?.errors?.[0]?.meta?.paramName;
  return param ? ABOUT[param] : undefined;
}

export default function SignUpScreen() {
  const { signUp, fetchStatus } = useSignUp();
  const insets = useSafeAreaInsets();

  const [step, setStep] = useState<Step>("start");
  const [emailAddress, setEmailAddress] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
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
    <QuestionScreen name={step} at={number} of={QUESTIONS.length} onBack={back}>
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
          <Text style={stepStyles.title}>Nice to meet you,</Text>
          <FitName size={36} style={styles.name}>{`${username}.`}</FitName>
          <Text style={stepStyles.hint}>Where should we send your code?</Text>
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
          <NewPasswordInput
            label="Password"
            value={password}
            onChangeText={(v) => {
              setPassword(v);
              setFormError(null);
            }}
            onSubmit={createAccount}
          />
        </>
      ) : (
        <>
          <Question title="Check your email." hint={`We sent a six-digit code to ${emailAddress}.`} />
          <View style={stepStyles.boxes}>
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

      <View style={stepStyles.next}>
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
        <Link href="/(auth)/sign-in" style={[stepStyles.under, stepStyles.link]}>
          Sign in instead
        </Link>
      ) : null}
      {step === "code" ? <SendAgain onPress={resend} disabled={busy} /> : null}
    </QuestionScreen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: auth.cream },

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
  name: { fontFamily: fonts.displayItalic, color: auth.clay },
});
