import { ReactNode, useEffect, useId } from "react";
import { StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import Animated, {
  Easing,
  interpolate,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Defs, RadialGradient, Stop } from "react-native-svg";

interface AuraProps {
  /** The ground, then the two glows on it. */
  colors: [string, string, string];
  /** Let the glows drift. For the screen being looked at, not for cards in a list. */
  moving?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

/** A Colour DNA glow: two soft lights on a coloured ground, kept to the right because the words go on the left. */
export function Aura({ colors: [ground, first, second], moving = false, style, children }: AuraProps) {
  const drift = useSharedValue(0);

  useEffect(() => {
    if (moving) drift.value = withRepeat(withTiming(1, { duration: 6000, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [moving, drift]);

  return (
    <View style={[styles.ground, { backgroundColor: ground }, style]}>
      <Glow color={second} drift={drift} travel={-46} style={styles.upper} />
      <Glow color={first} drift={drift} travel={34} style={styles.lower} />
      {children}
    </View>
  );
}

interface GlowProps {
  color: string;
  drift: SharedValue<number>;
  travel: number;
  style: ViewStyle;
}

function Glow({ color, drift, travel, style }: GlowProps) {
  // Gradient ids are shared by the whole page on web, so each needs its own.
  const id = `glow${useId().replace(/\W/g, "")}`;
  const moved = useAnimatedStyle(() => ({
    transform: [
      { translateX: drift.value * travel },
      { translateY: drift.value * travel * -0.6 },
      { scale: interpolate(drift.value, [0, 1], [1, 1.18]) },
    ],
  }));

  return (
    <Animated.View pointerEvents="none" style={[styles.glow, style, moved]}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id={id} cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={color} stopOpacity={1} />
            <Stop offset="0.45" stopColor={color} stopOpacity={0.72} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx="50" cy="50" r="50" fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  ground: { overflow: "hidden" },
  glow: { position: "absolute", aspectRatio: 1 },
  upper: { width: "115%", right: "-34%", top: "-30%" },
  lower: { width: "125%", right: "-62%", bottom: "-14%" },
});
