import { Tabs } from "expo-router";
import { House, Shirt, User } from "lucide-react-native";
import { ComponentType, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SunglassesIcon } from "@/components/SunglassesIcon";
import { HangerIcon } from "@/components/HangerIcon";
import { colors, emberAlpha, fonts, inkAlpha, shadow } from "@/constants/theme";

/**
 * The props expo-router hands a custom tab bar.
 *
 * Read off `Tabs` itself rather than imported. SDK 56 detached expo-router from
 * react-navigation, so `BottomTabBarProps` from `@react-navigation/bottom-tabs`
 * is now a *different* type that no longer matches what arrives here — and the
 * one that does match lives under expo-router's build directory, which is not a
 * path to depend on. Deriving it from the public prop keeps this correct
 * through the next move.
 */
type TabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>["tabBar"]>>[0];

type TabIcon = ComponentType<{ size: number; color: string; strokeWidth?: number }>;
type Tab = { name: string; label: string; Icon: TabIcon };

/**
 * Two either side of try-on (`tryon`), which is the raised button. `index` is
 * what "/" opens, so it is the first thing seen after signing in.
 */
const TABS: Tab[] = [
  { name: "index", label: "Home", Icon: House },
  { name: "wardrobe", label: "Wardrobe", Icon: Shirt },
  { name: "builder", label: "Looks", Icon: SunglassesIcon },
  { name: "profile", label: "Profile", Icon: User },
];

/** How far the try-on button stands above the pill. */
const RISE = 22;
/** Room kept in the middle of the pill for it. */
const CENTRE = 72;
const BAR_PADDING = 7;

const REVEAL = { duration: 200, easing: Easing.bezier(0.2, 0, 0, 1) };

/** One tab: a centred icon that lifts to show its name when selected. */
function TabItem({ label, Icon, focused, onPress }: Omit<Tab, "name"> & { focused: boolean; onPress: () => void }) {
  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: withTiming(focused ? -7 : 0, REVEAL) }],
  }));
  const labelStyle = useAnimatedStyle(() => ({ opacity: withTiming(focused ? 1 : 0, REVEAL) }));

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={focused ? { selected: true } : {}}
      accessibilityLabel={label}
      style={styles.tab}
    >
      <Animated.View style={iconStyle}>
        <Icon size={20} strokeWidth={focused ? 2 : 1.6} color={focused ? colors.paper : inkAlpha.a40} />
      </Animated.View>
      <Animated.Text numberOfLines={1} style={[styles.label, styles.labelOnPill, labelStyle]}>
        {label}
      </Animated.Text>
    </Pressable>
  );
}

/**
 * A floating pill with a dark highlight that slides to the selected tab, and
 * try-on raised out of its middle: it is what the app is for.
 */
function AtelierTabBar({ state, emitter, navigateToTab }: TabBarProps) {
  const insets = useSafeAreaInsets();
  const press = useSharedValue(1);
  const [barWidth, setBarWidth] = useState(0);

  const activeName = state.routes[state.index]?.name;
  const onTryOn = activeName === "tryon";

  // Four equal slots around the gap; `2` is the pill's two border widths.
  const slot = Math.max(barWidth - BAR_PADDING * 2 - CENTRE - 2, 0) / TABS.length;
  const index = TABS.findIndex((tab) => tab.name === activeName);
  const x = BAR_PADDING + Math.max(index, 0) * slot + (index > 1 ? CENTRE : 0);

  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: withTiming(slot && index >= 0 ? 1 : 0, REVEAL),
    width: slot,
    transform: [{ translateX: withSpring(x, { stiffness: 380, damping: 34 }) }],
  }));
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: press.value }] }));

  const go = (name: string) => {
    const route = state.routes.find((candidate) => candidate.name === name);
    if (!route) return;

    const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
    if (activeName !== name && !event.defaultPrevented) navigateToTab(route.key);
  };

  const tab = ({ name, label, Icon }: Tab) => (
    <TabItem key={name} label={label} Icon={Icon} focused={activeName === name} onPress={() => go(name)} />
  );

  return (
    // Pulled up by RISE so the button sits inside these bounds (Android ignores
    // touches outside them) while the screen still shows around it.
    <View style={styles.wrapper} pointerEvents="box-none">
      <View style={[styles.backdrop, { paddingBottom: insets.bottom || 12 }]}>
        <View style={styles.bar} onLayout={(event) => setBarWidth(event.nativeEvent.layout.width)}>
          <Animated.View style={[styles.indicator, indicatorStyle]} pointerEvents="none" />
          {TABS.slice(0, 2).map(tab)}
          <View style={styles.centre} />
          {TABS.slice(2).map(tab)}
        </View>
      </View>

      <View style={styles.tryOnSlot} pointerEvents="box-none">
        <Pressable
          onPress={() => go("tryon")}
          onPressIn={() => (press.value = withTiming(0.92, REVEAL))}
          onPressOut={() => (press.value = withTiming(1, REVEAL))}
          accessibilityRole="button"
          accessibilityState={onTryOn ? { selected: true } : {}}
          accessibilityLabel="Virtual try-on"
        >
          <Animated.View style={[styles.outer, pressStyle]}>
            <View style={styles.ring}>
              <View style={styles.core}>
                <HangerIcon size={25} color={colors.paper} />
              </View>
            </View>
          </Animated.View>
        </Pressable>
        {onTryOn ? (
          <Animated.Text entering={FadeIn.duration(REVEAL.duration)} style={[styles.label, styles.tryOnLabel]}>
            Try-on
          </Animated.Text>
        ) : null}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <AtelierTabBar {...props} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="wardrobe" />
      <Tabs.Screen name="tryon" />
      <Tabs.Screen name="builder" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  wrapper: { marginTop: -RISE, paddingTop: RISE },
  // Paper around the pill, so it matches the screen it floats on.
  backdrop: { backgroundColor: colors.paper, paddingHorizontal: 16 },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    height: 64,
    paddingHorizontal: BAR_PADDING,
    backgroundColor: colors.card,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: inkAlpha.a8,
    ...shadow.navBar,
  },
  indicator: { position: "absolute", left: 0, top: 6, height: 50, borderRadius: 999, backgroundColor: colors.ink },
  tab: { flex: 1, height: 50, alignItems: "center", justifyContent: "center" },
  centre: { width: CENTRE },
  // Absolute, so the hidden name takes no room and the icon sits dead centre.
  label: { position: "absolute", bottom: 7, fontFamily: fonts.medium, fontSize: 10, lineHeight: 12 },
  labelOnPill: { color: colors.paper },

  tryOnSlot: { position: "absolute", top: 0, left: 0, right: 0, alignItems: "center" },
  outer: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.card,
    ...shadow.navButton,
  },
  ring: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: emberAlpha.a35,
  },
  core: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.ember,
  },
  tryOnLabel: { position: "relative", bottom: 0, marginTop: 1, color: colors.ember },
});
