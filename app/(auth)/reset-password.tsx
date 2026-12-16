import { useSignIn } from "@clerk/expo";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { AuthInput, AuthLayout, AuthNotice, AuthSubmit } from "@/components/AuthLayout";
import { authErrorMessage } from "@/constants/auth";

/** Who, then the emailed code, then the new password. */
type Step = "identify" | "code" | "password";

export default function ResetPasswordScreen() {
  const { signIn, fetchStatus } = useSignIn();

  const [step, setStep] = useState<Step>("identify");
  const [identifier, setIdentifier] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const busy = fetchStatus === "fetching";
  const value = step === "identify" ? identifier : step === "code" ? code : password;
  const canSubmit = value.trim().length > 0 && !busy;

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
    const { error } = await signIn.resetPasswordEmailCode.verifyCode({ code: code.trim() });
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

  const leave = async () => {
    await signIn.reset();
    if (router.canGoBack()) router.back();
    else router.replace("/(auth)/sign-in");
  };

  const copy = {
    identify: {
      title: "Reset your password.",
      subtitle: "Enter your email or username and we will email you a code.",
      action: "Send code",
      busyAction: "Sending",
    },
    code: {
      title: "Check your inbox\nto continue.",
      subtitle: "We emailed a six-digit code to the address on that account.",
      action: "Verify code",
      busyAction: "Verifying",
    },
    password: {
      title: "Choose a new password.",
      subtitle: "You will be signed in with it, and signed out everywhere else.",
      action: "Save password",
      busyAction: "Saving",
    },
  }[step];

  return (
    <AuthLayout
      label="Reset password"
      title={copy.title}
      subtitle={copy.subtitle}
      onBack={leave}
      backLabel="Back to sign in"
    >
      {step === "identify" ? (
        <AuthInput
          key="identify"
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
          onSubmitEditing={submit}
          returnKeyType="go"
        />
      ) : step === "code" ? (
        <AuthInput
          key="code"
          label="Verification code"
          value={code}
          onChangeText={(v) => {
            setCode(v);
            setFormError(null);
          }}
          placeholder="––––––"
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          onSubmitEditing={submit}
          returnKeyType="go"
          maxLength={6}
          center
        />
      ) : (
        <AuthInput
          key="password"
          label="New password"
          value={password}
          onChangeText={(v) => {
            setPassword(v);
            setFormError(null);
          }}
          placeholder="Your new password"
          autoCapitalize="none"
          autoComplete="new-password"
          secureTextEntry
          textContentType="newPassword"
          onSubmitEditing={submit}
          returnKeyType="go"
        />
      )}

      {formError ? <AuthNotice message={formError} tone="error" /> : null}

      <View style={styles.submit}>
        <AuthSubmit
          label={copy.action}
          busyLabel={copy.busyAction}
          onPress={submit}
          busy={busy}
          disabled={!canSubmit}
        />
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  submit: { marginTop: 28 },
});
