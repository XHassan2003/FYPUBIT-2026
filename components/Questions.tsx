import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect } from "expo-router";
import { ReactNode, useCallback, useState } from "react";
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
import Animated, { FadeInRight } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { BackButton } from "@/components/BackButton";
import { auth, colors, dna, fonts, spacing } from "@/constants/theme";

/**
 * One question to a screen, shared by Create Account and Reset Password: the
 * back button and progress bar, the large field, and the text around it.
 */

interface QuestionScreenProps {
  /** Changes with the question, so the next one slides in. */
  name: string;
  at: number;
  of: number;
  /** Also what Android's back button does. */
  onBack: () => void;
  children: ReactNode;
}

export function QuestionScreen({ name, at, of, onBack, children }: QuestionScreenProps) {
  // Only while this screen is in front, or it would answer for the one above it.
  useFocusEffect(
    useCallback(() => {
      const listener = BackHandler.addEventListener("hardwareBackPress", () => {
        onBack();
        return true;
      });
      return () => listener.remove();
    }, [onBack])
  );

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={styles.bar}>
          <BackButton onPress={onBack} />
          <View style={styles.track} accessibilityLabel={`Step ${at} of ${of}`}>
            <LinearGradient
              colors={dna.teaser}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[styles.fill, { width: `${(at / of) * 100}%` }]}
            />
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
          <Animated.View key={name} entering={FadeInRight.duration(350)}>
            {children}
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Question({ title, hint }: { title: string; hint: string }) {
  return (
    <>
      <Text style={stepStyles.title} accessibilityRole="header">
        {title}
      </Text>
      <Text style={stepStyles.hint}>{hint}</Text>
    </>
  );
}

/** The one field on a question's screen: large, on a single rule, keyboard already up. */
export function BigInput({ style, ...props }: TextInputProps) {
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

/** A nudge, not the rule: Clerk has the last word on what it accepts. */
function passwordStrength(password: string): { level: 1 | 2 | 3; label: string; color: string } {
  if (password.length < 8) return { level: 1, label: "Use 8 characters or more", color: auth.alert };
  const mixed = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((kind) => kind.test(password)).length;
  if (mixed >= 3 || password.length >= 14) return { level: 3, label: "Strong", color: colors.forest };
  return { level: 2, label: "Okay. A number or symbol makes it stronger", color: auth.clay };
}

/** A password being chosen: the field, a way to see it, and how strong it is. */
export function NewPasswordInput({
  label,
  value,
  onChangeText,
  onSubmit,
}: {
  label: string;
  value: string;
  onChangeText: (password: string) => void;
  onSubmit: () => void;
}) {
  const [revealed, setRevealed] = useState(false);
  const { level, label: verdict, color } = passwordStrength(value);

  return (
    <>
      <View>
        <BigInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
          placeholder={label}
          autoCapitalize="none"
          autoComplete="new-password"
          secureTextEntry={!revealed}
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={onSubmit}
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

      {value ? (
        <View style={styles.meter} accessibilityLiveRegion="polite">
          <View style={styles.meterBars}>
            {[1, 2, 3].map((bar) => (
              <View key={bar} style={[styles.meterBar, bar <= level && { backgroundColor: color }]} />
            ))}
          </View>
          <Text style={styles.meterLabel}>{verdict}</Text>
        </View>
      ) : null}
    </>
  );
}

export function SendAgain({ onPress, disabled }: { onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" hitSlop={8} style={stepStyles.under}>
      <Text style={stepStyles.small}>
        {"Didn't get it? "}
        <Text style={stepStyles.link}>Send again</Text>
      </Text>
    </Pressable>
  );
}

/** What a question's screen lays out for itself. */
export const stepStyles = StyleSheet.create({
  title: { fontFamily: fonts.display, fontSize: 36, lineHeight: 43, color: auth.espresso },
  hint: { marginTop: spacing.md, fontFamily: fonts.light, fontSize: 14, lineHeight: 21, color: auth.taupe },
  boxes: { marginTop: spacing.xxl },
  next: { marginTop: 28 },
  under: { marginTop: spacing.lg, alignSelf: "center" },
  small: { fontFamily: fonts.light, fontSize: 13, lineHeight: 20, color: auth.taupe, textAlign: "center" },
  link: { fontFamily: fonts.medium, fontSize: 13, color: auth.espresso, textDecorationLine: "underline" },
});

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: auth.cream },
  flex: { flex: 1 },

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
});
