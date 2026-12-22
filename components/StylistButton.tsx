import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { LayoutChangeEvent, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { colors, shadow, spacing } from "@/constants/theme";
import { Spot, useStylistButton } from "@/store/useStylistButton";

const SIZE = 56;
const MARGIN = spacing.lg;
/** A finger that moves less than this is tapping, not dragging. */
const SLOP = 6;

const BOTTOM_RIGHT: Spot = { x: 1, y: 1 };

interface StylistButtonProps {
  /** Where it sits until the person has dragged it somewhere. */
  home?: Spot;
  /** Room to leave clear at the bottom, for a screen that runs to the edge. */
  bottomInset?: number;
}

const openChat = () => router.navigate("/chat");

/**
 * The round button that opens the stylist chat from wherever you are. Tap it to
 * chat; drag it to put it anywhere on the screen, and it stays there on every
 * screen.
 *
 * It floats over whatever holds it, so it must be placed inside a view that
 * covers only the area it may move in. `Screen` does that for the tab screens
 * and modals; the try-on flow, which has its own layout, places it itself.
 */
export function StylistButton({ home = BOTTOM_RIGHT, bottomInset = 0 }: StylistButtonProps) {
  const spot = useStylistButton((state) => state.spot) ?? home;
  const move = useStylistButton((state) => state.move);
  const [area, setArea] = useState({ width: 0, height: 0 });

  // How far the button's top left corner can travel.
  const spanX = Math.max(area.width - SIZE - MARGIN * 2, 0);
  const spanY = Math.max(area.height - SIZE - MARGIN * 2 - bottomInset, 0);

  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const scale = useSharedValue(1);
  // Hidden until it has a place, so it never flashes in the top corner.
  const shown = useSharedValue(0);

  useEffect(() => {
    if (!area.width) return;
    x.value = MARGIN + spot.x * spanX;
    y.value = MARGIN + spot.y * spanY;
    shown.value = 1;
  }, [spot.x, spot.y, spanX, spanY, area.width, x, y, shown]);

  const drop = (left: number, top: number) => {
    move({ x: spanX ? (left - MARGIN) / spanX : 0, y: spanY ? (top - MARGIN) / spanY : 0 });
  };

  const drag = Gesture.Pan()
    .minDistance(SLOP)
    .onStart(() => {
      startX.value = x.value;
      startY.value = y.value;
      scale.value = withTiming(1.08, { duration: 120 });
    })
    .onUpdate((event) => {
      x.value = Math.min(Math.max(startX.value + event.translationX, MARGIN), MARGIN + spanX);
      y.value = Math.min(Math.max(startY.value + event.translationY, MARGIN), MARGIN + spanY);
    })
    .onEnd(() => {
      runOnJS(drop)(x.value, y.value);
    })
    .onFinalize(() => {
      scale.value = withTiming(1, { duration: 120 });
    });

  const tap = Gesture.Tap().onEnd(() => {
    runOnJS(openChat)();
  });

  const placed = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }],
  }));

  const measure = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setArea({ width, height });
  };

  return (
    // Covers the area without taking its touches.
    <View style={styles.area} pointerEvents="box-none" onLayout={measure}>
      <GestureDetector gesture={Gesture.Exclusive(drag, tap)}>
        <Animated.View
          accessible
          accessibilityRole="button"
          accessibilityLabel="Ask your stylist"
          accessibilityHint="Drag to move it"
          onAccessibilityTap={openChat}
          style={[styles.button, placed]}
        >
          <Ionicons name="chatbubble-ellipses" size={24} color={colors.paper} />
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  area: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  button: {
    position: "absolute",
    top: 0,
    left: 0,
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.ink,
    // A paper rim keeps it visible over the dark panels and photographs.
    borderWidth: 2,
    borderColor: colors.paper,
    ...shadow.navBar,
  },
});
