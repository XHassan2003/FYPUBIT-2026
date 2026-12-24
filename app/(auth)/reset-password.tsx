import { useSignIn } from "@clerk/expo";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { AuthNotice, AuthSubmit } from "@/components/AuthLayout";
import { CodeBoxes } from "@/components/CodeBoxes";
import { BigInput, NewPasswordInput, Question, QuestionScreen, SendAgain, stepStyles } from "@/components/Questions";
import { authErrorMessage } from "@/constants/auth";

/** Who, then the emailed code, then the new password. */
type Step = "identify" | "code" | "password";

const STEPS: Step[] = ["identify", "code", "password"];

export default function ResetPasswordScreen() {
  const { signIn, fetchStatus } = useSignIn();

  const [step, setStep] = useState<Step>("identify");
  const [identifier, setIdentifier] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);

  const busy = fetchStatus === "fetching";
  const answered = {
    identify: identifier.trim().length > 0,
    code: code.length > 0,
    password: password.length >= 8,
  };
  const canSubmit = answered[step] && !busy;

  const sendCode = async () => {
    const { error } = await signIn.create({ identifier: identifier.trim() });
    if (error) {
      setFormError(authErrorMessage(error, "We could not find that account."));
      return;
    }

    const { error: sendError } = await signIn.resetPasswordEmailCode.sendCode();
    if (sendError) {
      setFormError(authErrorMessage(sendError, "We could not send the code."));
      return;
    }

    setStep("code");
  };

  const checkCode = async () => {
    const { error } = await signIn.resetPasswordEmailCode.verifyCode({ code });
    if (error) {
      setFormError(authErrorMessage(error, "That code was not accepted. Check it and try again."));
      return;
    }

    setStep("password");
  };

  const savePassword = async () => {
    const { error } = await signIn.resetPasswordEmailCode.submitPassword({
      password,
      // Whoever else was signed in may be the reason for the reset.
      signOutOfOtherSessions: true,
    });
    if (error) {
      setFormError(authErrorMessage(error, "That password was not accepted."));
      return;
    }

    if (signIn.status !== "complete") {
      setFormError("This account needs a verification step the app does not support yet.");
      return;
    }

    // Root layout watches the session, so it navigates on its own.
    const { error: finalizeError } = await signIn.finalize();
    if (finalizeError) setFormError(authErrorMessage(finalizeError));
  };

  const submit = () => {
    if (!canSubmit) return;
    setFormError(null);
    void { identify: sendCode, code: checkCode, password: savePassword }[step]();
  };

  const resend = async () => {
    setFormError(null);
    setResent(false);
    const { error } = await signIn.resetPasswordEmailCode.sendCode();
    if (error) setFormError(authErrorMessage(error, "We could not send another code."));
    else setResent(true);
  };

  /** From the first question out to Sign In, from the others back to the first. */
  const back = async () => {
    await signIn.reset();
    setFormError(null);
    setResent(false);
    setCode("");
    setPassword("");

    if (step !== "identify") setStep("identify");
    else if (router.canGoBack()) router.back();
    else router.replace("/(auth)/sign-in");
  };

  const edit = (set: (value: string) => void) => (value: string) => {
    set(value);
    setFormError(null);
  };

  const action = {
    identify: { label: "Send code", busyLabel: "Sending" },
    code: { label: "Verify code", busyLabel: "Verifying" },
    password: { label: "Save password", busyLabel: "Saving" },
  }[step];

  return (
    <QuestionScreen name={step} at={STEPS.indexOf(step) + 1} of={STEPS.length} onBack={back}>
      {step === "identify" ? (
        <>
          <Question title={"Locked out?\nIt happens."} hint="Tell us your email or username and we will send you a code." />
          <BigInput
            accessibilityLabel="Email or username"
            value={identifier}
            onChangeText={edit(setIdentifier)}
            placeholder="you@example.com"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            textContentType="username"
            keyboardType="email-address"
            returnKeyType="go"
            onSubmitEditing={submit}
          />
        </>
      ) : step === "code" ? (
        <>
          <Question title="Check your email." hint="We sent a six-digit code to the address on that account." />
          <View style={stepStyles.boxes}>
            <CodeBoxes value={code} onChange={edit(setCode)} onSubmit={submit} />
          </View>
        </>
      ) : (
        <>
          <Question
            title={"Fresh password,\nfresh start."}
            hint="You will be signed in with it, and signed out everywhere else."
          />
          <NewPasswordInput label="New password" value={password} onChangeText={edit(setPassword)} onSubmit={submit} />
        </>
      )}

      {formError ? <AuthNotice message={formError} tone="error" /> : null}
      {resent && step === "code" ? <AuthNotice message="A new code is on its way. Check spam too." /> : null}

      <View style={stepStyles.next}>
        <AuthSubmit
          label={action.label}
          busyLabel={action.busyLabel}
          onPress={submit}
          busy={busy}
          disabled={!canSubmit}
        />
      </View>

      {step === "code" ? <SendAgain onPress={resend} disabled={busy} /> : null}
    </QuestionScreen>
  );
}
