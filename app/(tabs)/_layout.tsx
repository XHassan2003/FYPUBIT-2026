import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { useState } from "react";
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, inkAlpha, paperAlpha, shadow, type } from "@/constants/theme";

type IconName = keyof typeof Ionicons.glyphMap;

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

/**
 * Virtual try-on sits in the middle, raised out of the bar, because it is what
 * the app is for. The other four are where you keep and arrange things.
 *
 * `index` is the try-on landing and is deliberately absent from this list — it
 * is the raised button, not one of the four.
 */
const TABS: { name: string; label: string; icon: IconName }[] = [
  { name: "wardrobe", label: "Wardrobe", icon: "shirt-outline" },
  { name: "style", label: "Style", icon: "sunny-outline" },
  { name: "builder", label: "Looks", icon: "color-wand-outline" },
  { name: "profile", label: "Profile", icon: "person-outline" },
];

/** Width reserved for the raised button, so the four tabs sit either side. */
const CENTRE_WIDTH = 92;

/** Highlight pill inset from each edge of its tab — snug around icon + label. */
const INDICATOR_INSET = 3;

/** Vertical inset of the highlight pill from the floating bar's own edges. */
const INDICATOR_V_INSET = 4;

/** How rounded the floating bar and its highlight pill are. */
const BAR_RADIUS = 34;
const INDICATOR_RADIUS = 24;

function AtelierTabBar({ state, emitter, navigateToTab }: TabBarProps) {
  const insets = useSafeAreaInsets();

  // The tabs are no longer equal-width — the raised button takes a fixed slot
  // out of the middle — so the indicator is measured rather than calculated.
  const [layouts, setLayouts] = useState<Record<string, { x: number; width: number }>>({});

  const activeName = state.routes[state.index]?.name;
  const activeLayout = activeName ? layouts[activeName] : undefined;
  const onTryOn = activeName === "index";

  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: withTiming(activeLayout && !onTryOn ? 1 : 0, { duration: 180 }),
    width: Math.max((activeLayout?.width ?? 0) - INDICATOR_INSET * 2, 0),
    transform: [
      {
        translateX: withSpring((activeLayout?.x ?? 0) + INDICATOR_INSET, {
          stiffness: 480,
          damping: 40,
        }),
      },
    ],
  }));

  const centreStyle = useAnimatedStyle(() => ({
    transform: [{ scale: withSpring(onTryOn ? 1 : 0.94, { stiffness: 420, damping: 30 }) }],
  }));

  const go = (name: string) => {
    const route = state.routes.find((candidate) => candidate.name === name);
    if (!route) return;

    const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
    if (activeName !== name && !event.defaultPrevented) navigateToTab(route.key);
  };

  const measure = (name: string) => (event: LayoutChangeEvent) => {
    const { x, width } = event.nativeEvent.layout;
    setLayouts((prev) =>
      prev[name]?.x === x && prev[name]?.width === width ? prev : { ...prev, [name]: { x, width } }
    );
  };

  const tab = (name: string) => {
    const config = TABS.find((candidate) => candidate.name === name);
    if (!config) return null;

    const focused = activeName === name;

    return (
      <Pressable
        key={name}
        onPress={() => go(name)}
        onLayout={measure(name)}
        accessibilityRole="button"
        accessibilityState={focused ? { selected: true } : {}}
        accessibilityLabel={config.label}
        style={styles.tab}
      >
        <Ionicons name={config.icon} size={17} color={focused ? colors.ink : colors.ash} />
        <Text
          numberOfLines={1}
          style={[type.tab, styles.tabLabel, { color: focused ? colors.ink : colors.ash }]}
        >
          {config.label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.wrapper, { paddingBottom: insets.bottom || 12 }]}>
      <View style={styles.bar}>
        <Animated.View style={[styles.indicator, indicatorStyle]} pointerEvents="none" />

        {tab("wardrobe")}
        {tab("style")}

        <View style={styles.centreSlot}>
          <Pressable
            onPress={() => go("index")}
            accessibilityRole="button"
            accessibilityState={onTryOn ? { selected: true } : {}}
            accessibilityLabel="Virtual try-on"
            style={styles.centre}
          >
            <Animated.View style={[styles.centreDisc, centreStyle]}>
              <Ionicons name="sparkles" size={21} color={colors.paper} />
            </Animated.View>
            <Text style={[type.tab, styles.centreLabel, { color: onTryOn ? colors.ink : colors.ash }]}>
              Try-on
            </Text>
          </Pressable>
        </View>

        {tab("builder")}
        {tab("profile")}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <AtelierTabBar {...props} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="wardrobe" />
      <Tabs.Screen name="style" />
      <Tabs.Screen name="builder" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  // Transparent gutter around the floating pill — lets the screen's own
  // background show through on all sides instead of the bar docking flush
  // with the edges the way a conventional tab bar does.
  wrapper: {
    backgroundColor: "transparent",
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  bar: {
    flexDirection: "row",
    alignItems: "stretch",
    backgroundColor: paperAlpha.a95,
    borderRadius: BAR_RADIUS,
    borderWidth: 1,
    borderColor: inkAlpha.a10,
    paddingTop: 14,
    paddingBottom: 12,
    ...shadow.lift,
  },
  // A rounded chip that slides beneath the focused tab's icon + label,
  // replacing the old full-width hairline indicator.
  indicator: {
    position: "absolute",
    top: INDICATOR_V_INSET,
    bottom: INDICATOR_V_INSET,
    left: 0,
    borderRadius: INDICATOR_RADIUS,
    backgroundColor: colors.sand,
  },
  tab: { flex: 1, alignItems: "center", justifyContent: "center", gap: 6 },
  // The house `type.tab` letter-spacing (1.6) is tuned for wider labels than
  // this bar has room for — "Wardrobe" at that spacing overruns its own
  // column. Tightened locally rather than in the shared token.
  tabLabel: { letterSpacing: 0.4 },

  centreSlot: { width: CENTRE_WIDTH },
  // Lifted out of the bar. `overflow: visible` is the default on iOS but the
  // bar has no clipping either, so the disc is free to sit above its edge.
  centre: { position: "absolute", left: 0, right: 0, top: -34, alignItems: "center" },
  centreDisc: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.ink,
    ...shadow.lift,
  },
  centreLabel: { marginTop: 8 },
});
