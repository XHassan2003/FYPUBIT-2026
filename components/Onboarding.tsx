import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { ArrowRightIcon } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  LinearTransition,
  SharedValue,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { colors, fonts, gradients, paperAlpha, type } from "@/constants/theme";
import { OnboardingSlide, onboardingSlides } from "@/data/onboarding";
import { useOnboarding } from "@/store/useOnboarding";

/**
 * The three introductory slides. Skip and Get started both record that this
 * device has seen them; `onDone` is for a caller that also needs to navigate.
 */
export function Onboarding({ onDone }: { onDone?: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const complete = useOnboarding((state) => state.complete);

  const scroller = useAnimatedRef<Animated.ScrollView>();
  const offset = useSharedValue(0);
  const [index, setIndex] = useState(0);
  const isLast = index === onboardingSlides.length - 1;

  // 60% of the screen, as designed — less on a short phone, so the copy and the
  // controls below it are never pushed off.
  const imageHeight = Math.max(260, Math.min(height * 0.6, height - 340));

  const onScroll = useAnimatedScrollHandler((event) => {
    offset.value = event.contentOffset.x;
  });

  // Follows the scroll position, not the end of the momentum, so swipes, dot
  // taps and the button all keep the controls in step.
  useAnimatedReaction(
    () => Math.round(offset.value / width),
    (page, previous) => {
      if (page !== previous) scheduleOnRN(setIndex, page);
    }
  );

  const goTo = (page: number) => scroller.current?.scrollTo({ x: page * width, animated: true });

  const finish = () => {
    complete();
    onDone?.();
  };

  return (
    <View style={styles.screen} accessibilityLabel="Welcome to Atelier">
      <StatusBar style="light" />

      <Animated.ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        bounces={false}
        overScrollMode="never"
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={styles.pages}
      >
        {onboardingSlides.map((slide, i) => (
          <Slide
            key={slide.id}
            slide={slide}
            number={i}
            width={width}
            imageHeight={imageHeight}
            offset={offset}
          />
        ))}
      </Animated.ScrollView>

      {/* Sits still while the photographs move underneath it. */}
      <LinearGradient colors={gradients.topShade} style={styles.topShade} pointerEvents="none" />
      <View style={[styles.header, { paddingTop: Math.max(24, insets.top + 12) }]}>
        <Text style={styles.wordmark}>ATELIER</Text>
        {isLast ? null : (
          <Pressable onPress={finish} accessibilityRole="button" hitSlop={12}>
            {({ pressed }) => <Text style={[styles.skip, pressed && styles.pressed]}>Skip</Text>}
          </Pressable>
        )}
      </View>

      <View style={[styles.controls, { paddingBottom: Math.max(28, insets.bottom + 12) }]}>
        <View style={styles.dots}>
          {onboardingSlides.map((slide, i) => (
            <Pressable
              key={slide.id}
              onPress={() => goTo(i)}
              accessibilityRole="button"
              accessibilityLabel={`Go to page ${i + 1}`}
              accessibilityState={{ selected: i === index }}
              hitSlop={{ top: 10, bottom: 10, left: 4, right: 4 }}
              style={styles.dotTarget}
            >
              <Dot number={i} width={width} offset={offset} />
            </Pressable>
          ))}
        </View>

        <Animated.View layout={LinearTransition.duration(300)}>
          <Pressable
            onPress={() => (isLast ? finish() : goTo(index + 1))}
            accessibilityRole="button"
            style={({ pressed }) => [styles.next, pressed && styles.nextPressed]}
          >
            <Text style={styles.nextLabel}>{isLast ? "Get started" : "Next"}</Text>
            <ArrowRightIcon size={14} strokeWidth={1.5} color={colors.paper} />
          </Pressable>
        </Animated.View>
      </View>
    </View>
  );
}

interface SlideProps {
  slide: OnboardingSlide;
  number: number;
  width: number;
  imageHeight: number;
  offset: SharedValue<number>;
}

function Slide({ slide, number, width, imageHeight, offset }: SlideProps) {
  // The copy fades and trails the photograph slightly as the page moves.
  const copyStyle = useAnimatedStyle(() => {
    const progress = offset.value / width - number;
    return {
      opacity: interpolate(Math.abs(progress), [0, 0.8], [1, 0], Extrapolation.CLAMP),
      transform: [{ translateX: -progress * 24 }],
    };
  });

  return (
    <View style={{ width }}>
      <View style={[styles.photo, { height: imageHeight }]}>
        <Image
          source={slide.image}
          style={styles.fill}
          contentFit="cover"
          accessibilityLabel={slide.alt}
        />
      </View>

      <Animated.View style={[styles.copy, copyStyle]}>
        <Text style={styles.kicker}>
          {String(number + 1).padStart(2, "0")} — {slide.kicker}
        </Text>
        <Text style={styles.title} accessibilityRole="header">
          {slide.title}
          {"\n"}
          <Text style={styles.titleAccent}>{slide.titleAccent}</Text>
        </Text>
        <Text style={styles.description}>{slide.description}</Text>
      </Animated.View>
    </View>
  );
}

function Dot({ number, width, offset }: { number: number; width: number; offset: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const distance = Math.abs(offset.value / width - number);
    return {
      width: interpolate(distance, [0, 1], [26, 6], Extrapolation.CLAMP),
      opacity: interpolate(distance, [0, 1], [1, 0.25], Extrapolation.CLAMP),
    };
  });

  return <Animated.View style={[styles.dot, style]} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  pages: { flex: 1 },
  photo: { width: "100%", overflow: "hidden", backgroundColor: colors.sand },
  fill: { width: "100%", height: "100%" },

  topShade: { position: "absolute", top: 0, left: 0, right: 0, height: 112 },
  header: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 24,
  },
  wordmark: {
    fontFamily: fonts.display,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: 4.8,
    color: colors.paper,
  },
  skip: { ...type.tab, fontSize: 10, letterSpacing: 2, color: paperAlpha.a85 },
  pressed: { opacity: 0.6 },

  copy: { paddingHorizontal: 28, paddingTop: 32 },
  kicker: { ...type.eyebrow, color: colors.ash },
  title: {
    marginTop: 16,
    fontFamily: fonts.displayMedium,
    fontSize: 38,
    lineHeight: 41,
    letterSpacing: -0.4,
    color: colors.ink,
  },
  titleAccent: { fontFamily: fonts.displayItalic },
  description: { ...type.body, marginTop: 16, maxWidth: 290, fontSize: 13.5, lineHeight: 22 },

  controls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 28,
    paddingTop: 16,
  },
  dots: { flexDirection: "row", alignItems: "center", gap: 8 },
  dotTarget: { height: 24, justifyContent: "center" },
  dot: { height: 6, borderRadius: 3, backgroundColor: colors.ink },
  next: {
    height: 54,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingHorizontal: 28,
    backgroundColor: colors.ink,
  },
  nextPressed: { backgroundColor: colors.inkPressed },
  nextLabel: { ...type.capsButton, color: colors.paper },
});
