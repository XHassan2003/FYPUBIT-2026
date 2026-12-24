import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect } from "react";
import { StyleProp, StyleSheet, useWindowDimensions, View, ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { auth, gradients } from "@/constants/theme";

const COLUMNS = [
  [
    require("@/assets/images/editorial/auth-look.jpg"),
    require("@/assets/images/onboarding/discover.jpg"),
    require("@/assets/images/editorial/shop-sample.jpg"),
    require("@/assets/images/onboarding/welcome.jpg"),
  ],
  [
    require("@/assets/images/editorial/quiz-result.jpg"),
    require("@/assets/images/onboarding/personal.jpg"),
    require("@/assets/images/editorial/auth-fabric.jpg"),
    require("@/assets/images/editorial/today-hero.jpg"),
  ],
  [
    require("@/assets/images/editorial/home-hero.jpg"),
    require("@/assets/images/editorial/profile-cover.jpg"),
    require("@/assets/images/onboarding/elevate.jpg"),
    require("@/assets/images/editorial/explore-hero.jpg"),
  ],
];

const GAP = 10;
/** Height of a photo against its width. */
const SHAPE = 1.35;

/**
 * Three columns of looks drifting past each other, fading into the paper at the
 * foot. Decorative, so screen readers skip it.
 */
export function PhotoWall({ style }: { style?: StyleProp<ViewStyle> }) {
  // The app never draws wider than the auth column, however wide the window.
  const width = Math.min(useWindowDimensions().width, 520);
  const tile = (width - GAP * 2) / 3;

  return (
    <View style={[styles.wall, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.columns}>
        {COLUMNS.map((photos, i) => (
          <Column key={i} photos={photos} width={tile} down={i === 1} duration={38000 + i * 6000} />
        ))}
      </View>
      <LinearGradient colors={gradients.paperFade} style={styles.fade} pointerEvents="none" />
    </View>
  );
}

function Column({ photos, width, down, duration }: { photos: number[]; width: number; down: boolean; duration: number }) {
  const still = useReducedMotion();
  const travel = useSharedValue(0);
  /** One full set, after which the second copy looks exactly like the first. */
  const loop = photos.length * (width * SHAPE + GAP);

  useEffect(() => {
    if (still) return;
    travel.value = 0;
    travel.value = withRepeat(withTiming(1, { duration, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(travel);
  }, [still, duration, travel]);

  const moved = useAnimatedStyle(() => ({
    transform: [{ translateY: -(down ? 1 - travel.value : travel.value) * loop }],
  }));

  return (
    <Animated.View style={[styles.column, { width }, moved]}>
      {[...photos, ...photos].map((photo, i) => (
        <Image key={i} source={photo} style={[styles.photo, { height: width * SHAPE }]} contentFit="cover" />
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wall: { overflow: "hidden", backgroundColor: auth.cream },
  columns: { position: "absolute", top: 0, left: 0, right: 0, flexDirection: "row", justifyContent: "center", gap: GAP },
  column: { gap: GAP },
  photo: { width: "100%", borderRadius: 18 },
  fade: { position: "absolute", left: 0, right: 0, bottom: 0, height: "38%" },
});
