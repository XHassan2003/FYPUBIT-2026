import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { colors, dna, fonts, gutter, inkAlpha, spacing, type } from "@/constants/theme";
import { COLOR_SEASONS } from "@/data/colorSeasons";
import { brandFor } from "@/data/brands";
import { isLight } from "@/data/harmony";
import { matchSeason, matchVerdict } from "@/data/seasonMatch";
import { SWATCHES } from "@/data/swatches";
import { canTryOn, WardrobeItem } from "@/data/wardrobe";
import { useTryOn } from "@/store/useTryOn";
import { useWardrobe } from "@/store/useWardrobe";
import { Aura } from "./Aura";
import { Button } from "./Button";
import { GarmentThumb } from "./GarmentThumb";
import { Sheet } from "./Sheet";
import { HangerIcon } from "@/components/HangerIcon";

interface ItemSheetProps {
  item: WardrobeItem | null;
  onClose: () => void;
}

export function ItemSheet({ item: opened, onClose }: ItemSheetProps) {
  // The wardrobe's own copy, so a corrected colour shows here at once.
  const item = useWardrobe((state) => state.items.find(({ id }) => id === opened?.id)) ?? opened;
  const profile = useWardrobe((state) => state.profile);
  const setItemColor = useWardrobe((state) => state.setItemColor);
  const removeItem = useWardrobe((state) => state.removeItem);
  const markBought = useWardrobe((state) => state.markBought);
  const wear = useTryOn((state) => state.wear);

  const [confirmRemove, setConfirmRemove] = useState(false);
  const [recolouring, setRecolouring] = useState(false);

  useEffect(() => {
    setConfirmRemove(false);
    setRecolouring(false);
  }, [item?.id]);

  const season = profile.colorSeason ? COLOR_SEASONS[profile.colorSeason] : undefined;

  const match = item && season ? matchSeason(item, season) : null;
  const verdict = match ? matchVerdict(match.score, item!.category) : undefined;
  const onAura = { color: season && isLight(season.aura[0]) ? colors.ink : colors.paper };
  const nearest = match ? [...season!.pops, ...season!.neutrals].find(({ hex }) => hex === match.nearest) : undefined;

  return (
    <Sheet open={!!item} onClose={onClose} label="Item details">
      {item ? (
        <View style={styles.body}>
          <View style={styles.headRow}>
            <GarmentThumb item={item} style={styles.thumb} silhouetteSize={64} />
            <View style={styles.headMeta}>
              <Text style={[type.eyebrow, styles.ash]}>{item.brand ?? "Unbranded"}</Text>
              <Text style={[type.h3, styles.title]}>{item.name}</Text>
              <View style={styles.metaRow}>
                <View style={[styles.swatch, { backgroundColor: item.color }]} />
                <Text style={type.small}>{item.colorName}</Text>
                <View style={styles.metaDivider} />
                <Text style={type.small}>{item.category}</Text>
              </View>
              <View style={styles.tagRow}>
                {item.occasions.map((occasion) => (
                  <View key={occasion} style={styles.tag}>
                    <Text style={[type.caps, styles.tagLabel]}>{occasion}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>

          {item.wanted ? (
            <View style={styles.wanted}>
              <Text style={type.body}>Saved from the shop. It joins your styling once you have bought it.</Text>
              {canTryOn(item) ? (
                <Button
                  label="Try it on me"
                  icon={<HangerIcon size={14} color={colors.paper} />}
                  onPress={() => {
                    wear([item]);
                    onClose();
                    router.push({ pathname: "/try-on", params: { step: "confirm" } });
                  }}
                />
              ) : null}
              <Button
                label="I bought it"
                variant="secondary"
                onPress={() => {
                  markBought(item.id);
                  onClose();
                }}
              />
            </View>
          ) : null}

          {item.link && brandFor(item.link) ? (
            <Pressable
              onPress={() => {
                onClose();
                router.push({ pathname: "/explore", params: { url: item.link! } });
              }}
              accessibilityRole="button"
              style={({ pressed }) => [styles.shopLink, pressed && styles.pressed]}
            >
              <Text style={type.caps}>See it at {brandFor(item.link)!.name}</Text>
              <Ionicons name="arrow-forward" size={13} color={colors.ink} />
            </Pressable>
          ) : null}

          <View style={styles.rule} />

          <View style={styles.section}>
            {!season ? (
              <>
                <Text style={type.h3}>Is it your colour?</Text>
                <Text style={[type.body, styles.blockBody]}>
                  Take the Colour DNA quiz and every piece you own gets a match score.
                </Text>
                <Button
                  label="Find my colours"
                  style={styles.cta}
                  onPress={() => {
                    onClose();
                    router.push("/color-quiz");
                  }}
                />
              </>
            ) : match && verdict ? (
              <Animated.View key={item.color} entering={FadeInDown.duration(450)}>
                <Aura colors={season.aura} style={styles.match}>
                  <View>
                    <Text style={[styles.matchScore, onAura]}>{match.score}%</Text>
                    <Text style={[styles.matchTitle, onAura]}>{verdict.title}</Text>
                  </View>
                  <View style={styles.compare}>
                    <View style={[styles.compareDot, { backgroundColor: item.color }]} />
                    <View style={[styles.compareDot, styles.compareSecond, { backgroundColor: match.nearest }]} />
                  </View>
                </Aura>
                <Text style={styles.matchTip}>{verdict.tip}</Text>
                <Text style={[type.body, styles.blockBody]}>
                  This {item.colorName} is closest to {nearest?.name ?? "a neutral"} in your {season.vibe} palette.
                </Text>
              </Animated.View>
            ) : null}

            <Pressable
              onPress={() => setRecolouring((showing) => !showing)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.recolour, pressed && styles.pressed]}
            >
              <Ionicons name="color-palette-outline" size={15} color={colors.smoke} />
              <Text style={type.body}>Not {item.colorName}? Fix the colour</Text>
            </Pressable>
            {recolouring ? (
              <View style={styles.swatches}>
                {SWATCHES.map(({ hex, name }) => (
                  <Pressable
                    key={name}
                    onPress={() => {
                      setItemColor(item.id, hex, name);
                      setRecolouring(false);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={name}
                    style={[styles.swatchPick, { backgroundColor: hex }, item.colorName === name && styles.swatchOn]}
                  />
                ))}
              </View>
            ) : null}
          </View>

          <View style={styles.rule} />

          <View style={styles.removeRow}>
            {confirmRemove ? (
              <View style={styles.confirmRow}>
                <Text style={[type.small, styles.confirmText]}>Remove this piece from your wardrobe?</Text>
                <Pressable onPress={() => setConfirmRemove(false)} style={styles.keepButton}>
                  <Text style={type.caps}>Keep</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    removeItem(item.id);
                    onClose();
                  }}
                  style={styles.removeButton}
                >
                  <Text style={[type.caps, styles.removeLabel]}>Remove</Text>
                </Pressable>
              </View>
            ) : (
              <Pressable
                onPress={() => setConfirmRemove(true)}
                style={({ pressed }) => [styles.removeTrigger, pressed && styles.pressed]}
              >
                <Ionicons name="trash-outline" size={13} color={colors.ash} />
                <Text style={[type.caps, styles.ash]}>Remove from wardrobe</Text>
              </Pressable>
            )}
          </View>
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: gutter, paddingBottom: spacing.xxxl },
  headRow: { flexDirection: "row", gap: spacing.xl },
  thumb: { width: 104, height: 132 },
  headMeta: { flex: 1, paddingTop: spacing.xs },
  ash: { color: colors.ash },
  title: { marginTop: spacing.sm },
  metaRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.md },
  swatch: { width: 12, height: 12, borderWidth: 1, borderColor: inkAlpha.a15 },
  metaDivider: { width: 1, height: 12, backgroundColor: inkAlpha.a15 },
  tagRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: spacing.md },
  tag: { borderWidth: 1, borderColor: inkAlpha.a12, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  tagLabel: { fontSize: 9, letterSpacing: 1.6, color: colors.smoke },

  wanted: { gap: spacing.md, marginTop: spacing.xl },
  shopLink: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.xl },

  rule: { height: 1, backgroundColor: inkAlpha.a10, marginTop: spacing.xxl },
  section: { marginTop: spacing.xl },
  blockBody: { marginTop: spacing.sm },
  cta: { marginTop: spacing.xl },

  match: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: spacing.xl,
    borderRadius: dna.radius,
  },
  matchScore: { fontFamily: fonts.display, fontSize: 56, lineHeight: 60 },
  matchTitle: { fontFamily: fonts.displayItalic, fontSize: 24, lineHeight: 30 },
  compare: { flexDirection: "row" },
  compareDot: { width: 60, height: 60, borderRadius: 30, borderWidth: 3, borderColor: colors.card },
  compareSecond: { marginLeft: -18 },
  matchTip: { marginTop: spacing.lg, fontFamily: fonts.medium, fontSize: 16, lineHeight: 22, color: colors.ink },
  recolour: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.xl },
  swatches: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: spacing.lg },
  swatchPick: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: inkAlpha.a15 },
  swatchOn: { borderWidth: 3, borderColor: colors.ink },

  removeRow: { marginTop: spacing.xl },
  removeTrigger: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  pressed: { opacity: 0.6 },
  confirmRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  confirmText: { flex: 1 },
  keepButton: { borderWidth: 1, borderColor: inkAlpha.a20, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  removeButton: { backgroundColor: colors.ember, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  removeLabel: { color: colors.paper },
});
