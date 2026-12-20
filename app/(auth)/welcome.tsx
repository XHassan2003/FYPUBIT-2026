import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Onboarding } from "@/components/Onboarding";
import { colors, easeOutExpo, fonts, gradients, inkAlpha, paperAlpha, type } from "@/constants/theme";
import { useOnboarding } from "@/store/useOnboarding";

const BACKDROP = require("@/assets/images/onboarding/welcome.jpg");

/**
 * The front door for anyone signed out, including straight after signing out.
 * A device that has never seen the introduction gets that first, in place —
 * redirecting to it on the first render left a blank screen.
 */
export default function WelcomeScreen() {
  const onboarded = useOnboarding((state) => state.completed);

  return onboarded ? <Welcome /> : <Onboarding />;
}

function Welcome() {
  const insets = useSafeAreaInsets();

  const scale = useSharedValue(1.08);
  useEffect(() => {
    const { x1, y1, x2, y2 } = easeOutExpo;
    scale.value = withTiming(1, { duration: 2000, easing: Easing.bezier(x1, y1, x2, y2) });
  }, [scale]);
  const backdropStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <View style={styles.screen}>
      <Animated.View style={[styles.backdrop, backdropStyle]}>
        <Image
          source={BACKDROP}
          style={styles.fill}
          contentFit="cover"
          accessibilityLabel="A young couple in a kurta and a black kurta walking under a red sandstone arcade"
        />
      </Animated.View>
      <LinearGradient
        colors={gradients.welcomeScrim}
        locations={[0, 0.4, 1]}
        style={styles.scrim}
        pointerEvents="none"
      />

      <Text style={[styles.wordmark, { top: Math.max(28, insets.top + 14) }]}>ATELIER</Text>

      <View style={[styles.foot, { paddingBottom: Math.max(32, insets.bottom + 16) }]}>
        <Animated.View entering={FadeInDown.duration(700).delay(150)}>
          <Text style={styles.kicker}>Your personal stylist</Text>
          <Text style={styles.title} accessibilityRole="header">
            Dress the life{"\n"}
            <Text style={styles.titleAccent}>you live.</Text>
          </Text>
          <Text style={styles.subtitle}>Sign in to your wardrobe, or create an account to start styling.</Text>
        </Animated.View>

        <Animated.View entering={FadeInDown.duration(700).delay(280)} style={styles.actions}>
          <Pressable
            onPress={() => router.push("/(auth)/sign-up")}
            accessibilityRole="button"
            style={({ pressed }) => [styles.button, styles.solid, pressed && styles.solidPressed]}
          >
            <Text style={[type.capsButton, styles.solidLabel]}>Create account</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push("/(auth)/sign-in")}
            accessibilityRole="button"
            style={({ pressed }) => [styles.button, styles.outline, pressed && styles.outlinePressed]}
          >
            <Text style={[type.capsButton, styles.outlineLabel]}>Sign in</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push("/(auth)/onboarding")}
            accessibilityRole="button"
            hitSlop={10}
            style={styles.replay}
          >
            {({ pressed }) => (
              <Text style={[styles.replayLabel, pressed && styles.replayPressed]}>View introduction</Text>
            )}
          </Pressable>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: "hidden", backgroundColor: colors.ink },
  backdrop: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  fill: { width: "100%", height: "100%" },
  scrim: { position: "absolute", left: 0, right: 0, bottom: 0, height: "62%" },
  wordmark: {
    position: "absolute",
    left: 0,
    right: 0,
    textAlign: "center",
    fontFamily: fonts.display,
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: 6.1,
    color: inkAlpha.a80,
  },

  foot: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    width: "100%",
    maxWidth: 440,
    marginHorizontal: "auto",
    paddingHorizontal: 28,
  },
  kicker: { ...type.eyebrow, color: paperAlpha.a60 },
  title: {
    marginTop: 16,
    fontFamily: fonts.displayMedium,
    fontSize: 42,
    lineHeight: 44,
    color: colors.paper,
  },
  titleAccent: { fontFamily: fonts.displayItalic },
  subtitle: { ...type.body, marginTop: 16, maxWidth: 270, color: paperAlpha.a70 },

  actions: { marginTop: 32, gap: 12 },
  button: { height: 54, alignItems: "center", justifyContent: "center" },
  solid: { backgroundColor: colors.paper },
  solidPressed: { backgroundColor: colors.card },
  solidLabel: { color: colors.ink },
  outline: { borderWidth: 1, borderColor: paperAlpha.a40 },
  outlinePressed: { borderColor: colors.paper },
  outlineLabel: { color: colors.paper },
  replay: { alignSelf: "center", paddingTop: 8 },
  replayLabel: { ...type.tab, fontSize: 10, letterSpacing: 1.8, color: paperAlpha.a50 },
  replayPressed: { color: paperAlpha.a85 },
});
