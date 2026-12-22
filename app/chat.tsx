import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect } from "react";
import { BackHandler, KeyboardAvoidingView, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { Gesture } from "react-native-gesture-handler";
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { StylistChat } from "@/components/StylistChat";
import { chatRadii, colors, inkAlpha } from "@/constants/theme";

const SPRING = { stiffness: 340, damping: 36 };
/** Past this far down, or this fast, letting go closes the sheet. */
const DISMISS_DISTANCE = 120;
const DISMISS_VELOCITY = 600;

const leave = () => (router.canGoBack() ? router.back() : router.replace("/"));

/**
 * The stylist chat, as a sheet over whatever screen you were on. The route is
 * transparent (see app/_layout.tsx), so the dimming and the slide are drawn here.
 */
export default function ChatScreen() {
  const { height } = useWindowDimensions();
  const translateY = useSharedValue(height);
  const dim = useSharedValue(0);

  useEffect(() => {
    translateY.value = withSpring(0, SPRING);
    dim.value = withTiming(1, { duration: 200 });
  }, [translateY, dim]);

  const close = useCallback(() => {
    dim.value = withTiming(0, { duration: 200 });
    translateY.value = withTiming(height, { duration: 220 }, (finished) => {
      if (finished) runOnJS(leave)();
    });
  }, [dim, translateY, height]);

  // Android's back button slides the sheet away like the close button does.
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
        close();
        return true;
      });
      return () => subscription.remove();
    }, [close])
  );

  const drag = Gesture.Pan()
    .activeOffsetY(10)
    .onUpdate((event) => {
      translateY.value = Math.max(0, event.translationY);
    })
    .onEnd((event) => {
      if (event.translationY > DISMISS_DISTANCE || event.velocityY > DISMISS_VELOCITY) {
        runOnJS(close)();
      } else {
        translateY.value = withSpring(0, SPRING);
      }
    });

  const scrimStyle = useAnimatedStyle(() => ({ opacity: dim.value }));
  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.value }] }));

  return (
    // Android no longer resizes the window for the keyboard, so both platforms pad.
    <KeyboardAvoidingView style={styles.flex} behavior="padding">
      <Animated.View style={[styles.scrim, scrimStyle]}>
        <Pressable onPress={close} accessibilityLabel="Close stylist" style={styles.flex} />
      </Animated.View>
      <View style={styles.above} pointerEvents="none" />
      <Animated.View accessibilityViewIsModal style={[styles.sheet, sheetStyle]}>
        <StylistChat onClose={close} drag={drag} />
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrim: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: inkAlpha.a40 },
  // Shares rather than a fixed height, so the sheet shrinks with the keyboard.
  above: { flex: 12 },
  sheet: {
    flex: 88,
    overflow: "hidden",
    borderTopLeftRadius: chatRadii.sheet,
    borderTopRightRadius: chatRadii.sheet,
    backgroundColor: colors.paper,
  },
});
