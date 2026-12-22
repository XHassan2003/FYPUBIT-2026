import { router, usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { LayoutChangeEvent, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { chatRadii, colors, inkAlpha, shadow, type } from "@/constants/theme";
import { useChat } from "@/store/useChat";
import { Spot, useStylistButton } from "@/store/useStylistButton";
import { StylistMark } from "./StylistMark";

const SIZE = 58;
const MARGIN = 14;
/** A finger that moves less than this is tapping, not dragging. */
const SLOP = 6;
const HINT_MS = 4200;
const HINT_WIDTH = 156;
const SNAP = { stiffness: 420, damping: 34 };

const BOTTOM_RIGHT: Spot = { x: 1, y: 1 };

interface StylistButtonProps {
  /** Where it sits until the person has dragged it somewhere. */
  home?: Spot;
  /** Room to leave clear at the bottom, for a screen that runs to the edge. */
  bottomInset?: number;
}

const openChat = () => router.navigate("/chat");

/** The slow ring that says it is there to be talked to. */
function Breathing() {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withRepeat(withTiming(1, { duration: 2200, easing: Easing.out(Easing.quad) }), -1, false);
  }, [progress]);
  const ring = useAnimatedStyle(() => ({
    opacity: 0.5 * (1 - progress.value),
    transform: [{ scale: 1 + 0.35 * progress.value }],
  }));
  return <Animated.View pointerEvents="none" style={[styles.ring, ring]} />;
}

/**
 * The floating stylist bubble. Tap it to chat; drag it anywhere, and on release
 * it settles against the nearer side, at the height you left it, on every
 * screen.
 *
 * It floats over whatever holds it, so it must be placed inside a view that
 * covers only the area it may move in. `Screen` does that for the tab screens
 * and modals; the try-on flow, which has its own layout, places it itself.
 */
export function StylistButton({ home = BOTTOM_RIGHT, bottomInset = 0 }: StylistButtonProps) {
  const spot = useStylistButton((state) => state.spot) ?? home;
  const move = useStylistButton((state) => state.move);
  const hinted = useStylistButton((state) => state.hinted);
  const dismissHint = useStylistButton((state) => state.dismissHint);
  const thinking = useChat((state) => state.sending);
  const fresh = useChat((state) => state.messages.length === 0);
  // Out of the way while its own chat is open over this screen.
  const chatting = usePathname() === "/chat";
  const [area, setArea] = useState({ width: 0, height: 0 });

  const onRight = spot.x >= 0.5;
  const hint = !hinted && fresh && !chatting;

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
    x.value = MARGIN + (onRight ? spanX : 0);
    y.value = MARGIN + spot.y * spanY;
    shown.value = 1;
  }, [onRight, spot.y, spanX, spanY, area.width, x, y, shown]);

  useEffect(() => {
    if (!hint) return;
    const timer = setTimeout(dismissHint, HINT_MS);
    return () => clearTimeout(timer);
  }, [hint, dismissHint]);

  const drop = (left: number, top: number) => {
    const right = left > MARGIN + spanX / 2;
    // Slid from here, because a drop on the same side changes nothing in the store.
    x.value = withSpring(MARGIN + (right ? spanX : 0), SNAP);
    move({ x: right ? 1 : 0, y: spanY ? (top - MARGIN) / spanY : 0 });
  };

  const drag = Gesture.Pan()
    .minDistance(SLOP)
    .onStart(() => {
      startX.value = x.value;
      startY.value = y.value;
      scale.value = withTiming(1.08, { duration: 120 });
      runOnJS(dismissHint)();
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
    <View style={[styles.area, chatting && styles.away]} pointerEvents={chatting ? "none" : "box-none"} onLayout={measure}>
      <GestureDetector gesture={Gesture.Exclusive(drag, tap)}>
        <Animated.View
          accessible
          accessibilityRole="button"
          accessibilityLabel="Open your stylist"
          accessibilityHint="Drag to move it"
          onAccessibilityTap={openChat}
          style={[styles.anchor, placed]}
        >
          {hint && area.width > 0 ? (
            <Animated.View
              entering={FadeIn.duration(220)}
              exiting={FadeOut.duration(220)}
              pointerEvents="none"
              style={[styles.hint, onRight ? styles.hintLeft : styles.hintRight]}
            >
              <Text numberOfLines={1} style={[type.small, styles.hintText]}>
                Need an outfit idea?
              </Text>
            </Animated.View>
          ) : null}
          <Breathing />
          <View style={styles.face}>
            <StylistMark size={SIZE} />
          </View>
          <View style={[styles.status, { backgroundColor: thinking ? colors.gold : colors.forest }]} />
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  area: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  away: { opacity: 0 },
  anchor: { position: "absolute", top: 0, left: 0, width: SIZE, height: SIZE },
  face: { borderRadius: SIZE / 2, ...shadow.assistant },
  ring: {
    position: "absolute",
    top: 0,
    left: 0,
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 1,
    borderColor: inkAlpha.a40,
  },
  status: {
    position: "absolute",
    top: 2,
    right: 2,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.ink,
  },
  hint: {
    position: "absolute",
    top: (SIZE - 34) / 2,
    width: HINT_WIDTH,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: chatRadii.pill,
    backgroundColor: colors.card,
    ...shadow.assistantHint,
  },
  hintLeft: { right: SIZE + 12 },
  hintRight: { left: SIZE + 12 },
  hintText: { color: colors.ink },
});
