import { CircleAlertIcon, EyeIcon, EyeOffIcon, LoaderCircleIcon } from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { auth, fonts, spacing } from "@/constants/theme";

/** The parts the signed-out screens share: the field, the submit button, the spinner, the divider and the notice. */

interface AuthInputProps extends Omit<TextInputProps, "style"> {
  label: string;
  error?: string | null;
  hint?: string;
}

export function AuthInput({ label, error, hint, secureTextEntry, ...inputProps }: AuthInputProps) {
  const [revealed, setRevealed] = useState(false);
  const [focused, setFocused] = useState(false);
  const isPassword = !!secureTextEntry;

  return (
    <View>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.fieldWrap}>
        <TextInput
          {...inputProps}
          secureTextEntry={isPassword && !revealed}
          onFocus={(e) => {
            setFocused(true);
            inputProps.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            inputProps.onBlur?.(e);
          }}
          placeholderTextColor={auth.taupeA50}
          selectionColor={auth.clay}
          accessibilityLabel={label}
          style={[
            styles.input,
            isPassword && styles.inputWithAction,
            focused && styles.inputFocused,
            error ? styles.inputError : null,
            error && focused ? styles.inputErrorFocused : null,
          ]}
        />
        {isPassword ? (
          <Pressable
            onPress={() => setRevealed((prev) => !prev)}
            accessibilityRole="button"
            accessibilityLabel={revealed ? "Hide password" : "Show password"}
            hitSlop={6}
            style={({ pressed }) => [styles.reveal, pressed && styles.revealPressed]}
          >
            {revealed ? (
              <EyeOffIcon size={16} strokeWidth={1.5} color={auth.taupe} />
            ) : (
              <EyeIcon size={16} strokeWidth={1.5} color={auth.taupe} />
            )}
          </Pressable>
        ) : null}
      </View>

      {error ? (
        <View style={styles.fieldError}>
          <CircleAlertIcon size={12} strokeWidth={1.7} color={auth.alert} />
          <Text style={styles.fieldErrorLabel}>{error}</Text>
        </View>
      ) : hint ? (
        <Text style={styles.fieldHint}>{hint}</Text>
      ) : null}
    </View>
  );
}

interface AuthSubmitProps {
  label: string;
  busyLabel: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
}

export function AuthSubmit({ label, busyLabel, onPress, busy, disabled }: AuthSubmitProps) {
  const off = !!disabled || !!busy;

  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy: !!busy }}
      style={({ pressed }) => [
        styles.submit,
        pressed && !off && styles.submitPressed,
        off && styles.submitDisabled,
      ]}
    >
      {busy ? <AuthSpinner color={auth.espressoA35} /> : null}
      <Text style={[styles.submitLabel, off && styles.submitLabelDisabled]}>{busy ? busyLabel : label}</Text>
    </Pressable>
  );
}

/** The `animate-spin` loader, shared by the submit and the Google button. */
export function AuthSpinner({ color = auth.espresso, size = 15 }: { color?: string; size?: number }) {
  const spin = useSharedValue(0);

  useEffect(() => {
    spin.value = 0;
    spin.value = withRepeat(withTiming(360, { duration: 900, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(spin);
  }, [spin]);

  const spinStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));

  return (
    <Animated.View style={spinStyle}>
      <LoaderCircleIcon size={size} strokeWidth={2} color={color} />
    </Animated.View>
  );
}

/** Hairline rule with a centred label — separates the email form from SSO. */
export function AuthDivider({ label = "or" }: { label?: string }) {
  return (
    <View style={styles.divider}>
      <View style={styles.dividerRule} />
      <Text style={styles.dividerLabel}>{label}</Text>
      <View style={styles.dividerRule} />
    </View>
  );
}

/**
 * The alert and notice slabs the two screens share: a warm red for a failure,
 * linen for anything merely informational.
 */
export function AuthNotice({ message, tone = "info" }: { message: string; tone?: "error" | "info" }) {
  return (
    <View style={[styles.notice, tone === "error" ? styles.noticeError : styles.noticeInfo]}>
      <Text style={[styles.noticeLabel, tone === "error" ? styles.noticeLabelError : styles.noticeLabelInfo]}>
        {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fieldLabel: {
    fontFamily: fonts.regular,
    fontSize: 10,
    lineHeight: 13,
    letterSpacing: 2,
    textTransform: "uppercase",
    color: auth.taupe,
  },
  fieldWrap: { position: "relative", marginTop: 10 },
  input: {
    height: 54,
    width: "100%",
    borderRadius: auth.radius,
    borderWidth: 1,
    borderColor: auth.espressoA10,
    backgroundColor: auth.field,
    paddingHorizontal: spacing.lg,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: auth.espresso,
  },
  inputWithAction: { paddingRight: 48 },
  // The web build's focus ring. iOS renders it as a soft clay halo; Android
  // gets the border alone rather than a drop shadow it would misread.
  inputFocused: {
    borderColor: auth.clay,
    ...Platform.select({
      ios: { shadowColor: auth.clay, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.3, shadowRadius: 4 },
      default: {},
    }),
  },
  inputError: { borderColor: auth.alertA50 },
  inputErrorFocused: {
    borderColor: auth.alert,
    ...Platform.select({
      ios: { shadowColor: auth.alert, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.28, shadowRadius: 4 },
      default: {},
    }),
  },
  reveal: {
    position: "absolute",
    right: spacing.md,
    top: 9,
    height: 36,
    width: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: auth.pill,
  },
  revealPressed: { backgroundColor: auth.linen },

  fieldError: { marginTop: spacing.sm, flexDirection: "row", alignItems: "center", gap: 6 },
  fieldErrorLabel: { flex: 1, fontFamily: fonts.light, fontSize: 11.5, lineHeight: 16, color: auth.alert },
  fieldHint: {
    marginTop: spacing.sm,
    fontFamily: fonts.light,
    fontSize: 11.5,
    lineHeight: 16,
    color: auth.taupeA80,
  },

  submit: {
    height: 56,
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    borderRadius: auth.pill,
    backgroundColor: auth.espresso,
  },
  submitPressed: { backgroundColor: auth.espressoPressed },
  submitDisabled: { backgroundColor: auth.espressoA12 },
  submitLabel: {
    fontFamily: fonts.medium,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 2.2,
    textTransform: "uppercase",
    color: auth.cream,
  },
  submitLabelDisabled: { color: auth.espressoA35 },

  divider: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  dividerRule: { flex: 1, height: 1, backgroundColor: auth.espressoA10 },
  dividerLabel: {
    fontFamily: fonts.regular,
    fontSize: 9.5,
    lineHeight: 12,
    letterSpacing: 2,
    textTransform: "uppercase",
    color: auth.taupe,
  },

  notice: { marginTop: spacing.lg, borderRadius: auth.radius, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  noticeError: { backgroundColor: auth.alertA08 },
  noticeInfo: { backgroundColor: auth.linen },
  noticeLabel: { fontFamily: fonts.light, fontSize: 12.5, lineHeight: 19 },
  noticeLabelError: { color: auth.alert },
  noticeLabelInfo: { color: auth.taupe },
});
