import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, useReducedMotion } from "react-native-reanimated";
import { Button } from "@/components/Button";
import { Chip } from "@/components/Chip";
import { GarmentThumb } from "@/components/GarmentThumb";
import { LookCanvas } from "@/components/LookCanvas";
import { Screen } from "@/components/Screen";
import { SectionHeader } from "@/components/SectionHeader";
import { colors, gutter, spacing, type } from "@/constants/theme";
import {
  bodySlot,
  BodySlot,
  canTryOn,
  Category,
  isOwned,
  Occasion,
  OCCASIONS,
  shuffleOutfit,
  toggleInOutfit,
  WardrobeItem,
} from "@/data/wardrobe";
import { useTryOn } from "@/store/useTryOn";
import { useWardrobe } from "@/store/useWardrobe";
import { HangerIcon } from "@/components/HangerIcon";

// `optional` rows appear only when there is something to put in them.
const RAILS: { category: Category; label: string; optional?: boolean }[] = [
  { category: "tops", label: "Tops" },
  { category: "bottoms", label: "Bottoms" },
  { category: "dresses", label: "Dresses", optional: true },
  { category: "outerwear", label: "Outerwear", optional: true },
  { category: "shoes", label: "Shoes" },
  { category: "accessories", label: "Accessories", optional: true },
];

// How fast the cards shuffle, and how long before the first one settles.
const TICK_MS = 90;
const TICKS_BEFORE_SETTLING = 6;
const TICKS_PER_CARD = 3;

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Haptics are a nicety; a phone that cannot buzz should not care.
const tap = () => {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
};

export default function BuilderScreen() {
  // The rails also hold pieces saved from brands; Style me works from what is owned.
  const items = useWardrobe((state) => state.items);
  const owned = useMemo(() => items.filter(isOwned), [items]);
  const saveOutfit = useWardrobe((state) => state.saveOutfit);
  const savedCount = useWardrobe((state) => state.outfits.length);
  const wear = useTryOn((state) => state.wear);
  const includeAccessories = useWardrobe((state) => state.profile.preferences.includeAccessories);

  const suggestOutfit = useWardrobe((state) => state.suggestOutfit);
  const reducedMotion = useReducedMotion();

  const [selection, setSelection] = useState<WardrobeItem[]>([]);
  const [saved, setSaved] = useState(false);
  const [occasion, setOccasion] = useState<Occasion>("casual");
  const [styling, setStyling] = useState(false);
  const [spinning, setSpinning] = useState<BodySlot[]>([]);
  const [offline, setOffline] = useState(false);

  // The shuffle runs on a timer, so it has to notice the screen going away.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Head to foot, whatever order they were tapped in.
  const chosen = useMemo(
    () => RAILS.flatMap(({ category }) => selection.filter((item) => item.category === category)),
    [selection]
  );
  const picked = (category: Category) => selection.find((item) => item.category === category);

  const railsShown = RAILS.filter(
    ({ category, optional }) => !optional || items.some((item) => item.category === category)
  );

  // Anything without a photograph cannot be tried on.
  const wearable = useMemo(() => chosen.filter(canTryOn), [chosen]);

  const tryOn = () => {
    wear(wearable);
    // The flow falls back to the photo step if there is no photo yet.
    router.push({ pathname: "/try-on", params: { step: "confirm" } });
  };

  // The same rules as try-on for what can be worn together.
  const pick = (item: WardrobeItem) => {
    if (styling) return;
    tap();
    setSelection((prev) => toggleInOutfit(prev, item));
  };

  // Pieces that could stand in for this one: a cap for a cap, not for glasses.
  const alike = (piece: WardrobeItem) =>
    items.filter((item) => item.category === piece.category && bodySlot(item) === bodySlot(piece));

  /** Move one card of the look on to the next piece of its kind. */
  const swap = (piece: WardrobeItem) => {
    const pool = alike(piece);
    if (pool.length < 2) return;
    const current = pool.findIndex((item) => item.id === piece.id);
    pick(pool[(current + 1) % pool.length]);
  };

  /**
   * Ask the recommender for a look, shuffling the cards until it answers and
   * then settling them one at a time.
   */
  const styleMe = async () => {
    if (styling || owned.length === 0) return;
    setStyling(true);
    setOffline(false);
    tap();

    // Hold back the main piece on show, so asking again gives a new look.
    const main = picked("dresses") ?? picked("tops");
    const hasAnother = main && owned.some((item) => item.category === main.category && item.id !== main.id);

    let answer: WardrobeItem[] | null = null;
    suggestOutfit(occasion, hasAnother ? [main.id] : []).then((result) => {
      // Keep only what can be worn at once: a coat would take the top's place.
      answer = result.items.reduce<WardrobeItem[]>((look, piece) => {
        const next = toggleInOutfit(look, piece);
        return next.length > look.length ? next : look;
      }, []);
      if (mounted.current) setOffline(result.styledOffline);
    });

    const random = (piece: WardrobeItem) => {
      const pool = alike(piece);
      return pool[Math.floor(Math.random() * pool.length)];
    };

    let settled = 0;
    for (let tick = 1; mounted.current; tick++) {
      // Read through a cast: TypeScript cannot see the assignment in `then`.
      const look = answer as WardrobeItem[] | null;
      if (look && reducedMotion) break;
      if (look && tick >= TICKS_BEFORE_SETTLING && tick % TICKS_PER_CARD === 0) {
        settled++;
        tap();
      }
      if (look && settled >= look.length) break;

      if (!reducedMotion) {
        // Until the answer lands, shuffle a random look; after, its own slots.
        const reel = look
          ? look.map((piece, index) => (index < settled ? piece : random(piece)))
          : shuffleOutfit(owned, includeAccessories);
        setSpinning(reel.slice(look ? settled : 0).map((piece) => bodySlot(piece) as BodySlot));
        setSelection(reel);
      }
      await pause(TICK_MS);
    }
    if (!mounted.current) return;

    setSelection((answer as WardrobeItem[] | null) ?? []);
    setSpinning([]);
    setStyling(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  const save = () => {
    if (chosen.length === 0) return;
    saveOutfit(
      chosen.map((item) => item.id),
      occasion
    );
    setSelection([]);
    setSaved(true);
    setTimeout(() => setSaved(false), 2400);
  };

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={[type.eyebrow, styles.ash]}>Compose</Text>
        <Text style={[type.h1, styles.title]}>Builder</Text>
        <Text style={[type.body, styles.lede]}>
          Pick an occasion and let Atelier style you, or build the look piece by piece.
        </Text>
        <View style={styles.savedLink}>
          <Button label={`Saved looks (${savedCount})`} variant="ghost" onPress={() => router.push("/saved-looks")} />
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.occasions}>
        {OCCASIONS.map((option) => (
          <Chip
            key={option}
            label={option}
            selected={option === occasion}
            disabled={styling}
            onPress={() => setOccasion(option)}
          />
        ))}
      </ScrollView>

      <View style={styles.stageSection}>
        <LookCanvas
          pieces={chosen}
          spinning={spinning}
          onSwap={swap}
          onRemove={pick}
        />

        {offline ? (
          <Text style={[type.small, styles.tryOnNote]}>
            The stylist could not be reached, so this came from the simpler rules on your phone.
          </Text>
        ) : null}

        <View style={styles.actions}>
          <View style={styles.action}>
            <Button
              label={styling ? "Styling" : "Style me"}
              onPress={styleMe}
              disabled={styling || owned.length === 0}
              icon={<Ionicons name="sparkles-outline" size={14} color={colors.paper} />}
            />
          </View>
          <View style={styles.action}>
            <Button label="Save look" variant="secondary" onPress={save} disabled={styling || chosen.length === 0} />
          </View>
        </View>

        {/* What is picked here goes through as the starting selection, and can
            be changed on the way. */}
        <View style={styles.tryOn}>
          <Button
            label="Try it on"
            variant="secondary"
            disabled={styling || wearable.length === 0}
            onPress={tryOn}
            icon={<HangerIcon size={14} color={colors.ink} />}
          />
          {chosen.length > 0 && wearable.length === 0 ? (
            <Text style={[type.small, styles.tryOnNote]}>
              None of these pieces have a photo yet — add one and you can see it on yourself.
            </Text>
          ) : null}
        </View>

        {saved ? (
          <Animated.View entering={FadeInDown.duration(300)} style={styles.savedRow}>
            <Ionicons name="checkmark" size={13} color={colors.forest} />
            <Text style={[type.caps, styles.savedLabel]}>Look saved to your archive</Text>
          </Animated.View>
        ) : null}
      </View>

      {railsShown.map(({ category, label }) => {
        const rail = items.filter((item) => item.category === category);
        return (
          <View key={category} style={styles.railSection}>
            <View style={styles.gutter}>
              <SectionHeader title={label} />
            </View>
            {rail.length === 0 ? (
              <Text style={[type.body, styles.gutter, styles.railEmpty]}>
                No {label.toLowerCase()} catalogued yet.
              </Text>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.railRow}>
                {rail.map((item) => {
                  const isSelected = selection.some((piece) => piece.id === item.id);
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => pick(item)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                      style={styles.railItem}
                    >
                      <View style={[styles.railFrame, isSelected && styles.railFrameSelected]}>
                        <GarmentThumb item={item} style={styles.railThumb} silhouetteSize={46} />
                        {isSelected ? (
                          <View style={styles.railCheck}>
                            <Ionicons name="checkmark" size={12} color={colors.paper} />
                          </View>
                        ) : null}
                      </View>
                      <Text style={[type.small, styles.railName]} numberOfLines={1}>
                        {item.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
          </View>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  gutter: { paddingHorizontal: gutter },
  ash: { color: colors.ash },

  header: { paddingHorizontal: gutter, paddingTop: spacing.xxl },
  title: { marginTop: 10 },
  lede: { marginTop: 14, maxWidth: 320 },
  savedLink: { marginTop: spacing.lg, paddingBottom: spacing.sm },

  occasions: { gap: spacing.sm, paddingHorizontal: gutter, paddingTop: spacing.xl },
  stageSection: { marginTop: spacing.lg, paddingHorizontal: gutter },

  actions: { flexDirection: "row", gap: spacing.md, marginTop: spacing.lg },
  action: { flex: 1 },
  tryOn: { marginTop: spacing.md },
  tryOnNote: { marginTop: spacing.md },
  savedRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, marginTop: spacing.md },
  savedLabel: { color: colors.forest },

  railSection: { marginTop: spacing.xxxl },
  railEmpty: { marginTop: spacing.lg },
  railRow: { flexDirection: "row", gap: spacing.md, paddingHorizontal: gutter, paddingTop: spacing.lg, paddingBottom: spacing.sm },
  railItem: { width: 104 },
  // Ring always laid out, colour-only change — the rail never shifts on select.
  railFrame: { borderWidth: 1, borderColor: "transparent", padding: 2 },
  railFrameSelected: { borderColor: colors.ink },
  railThumb: { width: "100%", height: 132 },
  railCheck: {
    position: "absolute",
    right: 6,
    top: 6,
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.ink,
  },
  railName: { marginTop: spacing.sm },
});
