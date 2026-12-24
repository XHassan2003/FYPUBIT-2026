import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Redirect, router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown, ZoomIn } from "react-native-reanimated";
import { Aura } from "@/components/Aura";
import { Button } from "@/components/Button";
import { Face } from "@/components/Face";
import { GarmentThumb } from "@/components/GarmentThumb";
import { MatchBadge } from "@/components/MatchBadge";
import { Screen } from "@/components/Screen";
import { ShareDna } from "@/components/ShareDna";
import { colors, dna, fonts, gutter, inkAlpha, spacing, type } from "@/constants/theme";
import { COLOR_SEASONS, ColorSeason, NamedColor, Traits } from "@/data/colorSeasons";
import { isLight } from "@/data/harmony";
import { matchSeason } from "@/data/seasonMatch";
import { useSelfie } from "@/store/useSelfie";
import { useWardrobe } from "@/store/useWardrobe";

const SCALES: { trait: keyof Traits; from: string; to: string }[] = [
  { trait: "warmth", from: "Cool", to: "Warm" },
  { trait: "depth", from: "Light", to: "Deep" },
  { trait: "clarity", from: "Soft", to: "Bright" },
];

const on = (hex: string) => ({ color: isLight(hex) ? colors.ink : colors.paper });

export default function ColorDnaScreen() {
  const id = useWardrobe((state) => state.profile.colorSeason);
  return id ? <Result season={COLOR_SEASONS[id]} /> : <Redirect href="/color-quiz" />;
}

function Result({ season }: { season: ColorSeason }) {
  const items = useWardrobe((state) => state.items);
  const selfie = useSelfie((state) => state.uri);
  const chooseSelfie = useSelfie((state) => state.choose);
  const [held, setHeld] = useState<NamedColor>(season.pops[0]);
  const [sharing, setSharing] = useState(false);

  const mine = useMemo(
    () =>
      items
        .map((item) => ({ item, match: matchSeason(item, season) }))
        .filter(({ match }) => match?.isMatch)
        .sort((a, b) => b.match!.score - a.match!.score),
    [items, season]
  );

  const ink = on(season.aura[0]);
  const clash = season.skip.includes(held);
  const hold = (color: NamedColor) => {
    Haptics.selectionAsync().catch(() => {});
    setHeld(color);
  };

  const swatch = (color: NamedColor) => (
    <Pressable
      key={color.hex}
      onPress={() => hold(color)}
      accessibilityRole="button"
      accessibilityLabel={color.name}
      accessibilityState={{ selected: held === color }}
      style={[styles.swatchRing, held === color && styles.swatchHeld]}
    >
      <View style={[styles.swatch, { backgroundColor: color.hex }]} />
    </Pressable>
  );

  return (
    <Screen variant="modal" overlay={<ShareDna season={season} open={sharing} onClose={() => setSharing(false)} />}>
      <Animated.View entering={FadeIn.duration(700)}>
        <Aura colors={season.aura} moving style={styles.hero}>
          <View style={styles.heroTop}>
            <Text style={[type.eyebrow, ink]}>Colour DNA</Text>
            <Pressable
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel="Close"
              hitSlop={8}
              style={styles.close}
            >
              <Ionicons name="close" size={20} color={colors.ink} />
            </Pressable>
          </View>

          <View>
            <Animated.Text entering={FadeInDown.duration(500).delay(300)} style={[styles.heroLead, ink]}>
              Your colour vibe is
            </Animated.Text>
            {season.vibe.split(" ").map((word, line) => (
              <Animated.Text
                key={word}
                entering={FadeInDown.duration(600).delay(550 + line * 160)}
                style={[styles.heroVibe, line > 0 && styles.italic, ink]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {word}
              </Animated.Text>
            ))}
            <Animated.View entering={FadeInDown.duration(500).delay(950)} style={styles.heroFoot}>
              <View style={styles.pill}>
                <Text style={styles.pillLabel}>{season.name}</Text>
              </View>
              <Text style={[styles.heroTagline, ink]}>{season.tagline}</Text>
            </Animated.View>
          </View>
        </Aura>
      </Animated.View>

      <Text style={styles.about}>{season.about}</Text>

      <View style={styles.actions}>
        <Button
          label="Share my vibe"
          onPress={() => setSharing(true)}
          icon={<Ionicons name="share-outline" size={16} color={colors.paper} />}
          style={styles.share}
        />
        <Button label="Retake" variant="secondary" onPress={() => router.replace("/color-quiz")} style={styles.retake} />
      </View>

      <Text style={styles.heading}>
        Try them <Text style={styles.italic}>on</Text>
      </Text>
      <View style={[styles.mirror, { backgroundColor: held.hex }]}>
        <Pressable onPress={chooseSelfie} accessibilityRole="button" accessibilityLabel="Add or change your selfie">
          <Face size={168} />
          {selfie ? null : (
            <View style={styles.addSelfie}>
              <Ionicons name="camera" size={15} color={colors.paper} />
              <Text style={styles.addSelfieLabel}>Add selfie</Text>
            </View>
          )}
        </Pressable>
        <Animated.View key={held.hex} entering={ZoomIn.duration(220)} style={styles.mirrorCopy}>
          <Text style={[styles.mirrorName, on(held.hex)]}>{held.name}</Text>
          <Text style={[styles.mirrorNote, on(held.hex)]}>
            {clash ? "Not it. This one drains you." : held === season.pops[0] ? "Your power colour" : "Yes. This is you."}
          </Text>
        </Animated.View>
      </View>

      <Text style={styles.railLabel}>Your colours</Text>
      <View style={styles.swatches}>{[...season.pops, ...season.neutrals].map(swatch)}</View>
      <Text style={styles.railLabel}>Leave these on the rack</Text>
      <View style={styles.swatches}>{season.skip.map(swatch)}</View>

      <Text style={styles.heading}>
        Your cheat <Text style={styles.italic}>sheet</Text>
      </Text>
      <View style={styles.tiles}>
        <View style={[styles.tile, { backgroundColor: season.pops[0].hex }]}>
          <Text style={[styles.tileLabel, on(season.pops[0].hex)]}>Power colour</Text>
          <Text style={[styles.tileValue, on(season.pops[0].hex)]}>{season.pops[0].name}</Text>
        </View>
        <View style={[styles.tile, { backgroundColor: season.neutrals[0].hex }, styles.tileEdge]}>
          <Text style={[styles.tileLabel, on(season.neutrals[0].hex)]}>Everyday base</Text>
          <Text style={[styles.tileValue, on(season.neutrals[0].hex)]}>{season.neutrals[0].name}</Text>
        </View>
        <View style={[styles.tile, { backgroundColor: season.pops[1].hex }]}>
          <Text style={[styles.tileLabel, on(season.pops[1].hex)]}>For photos</Text>
          <Text style={[styles.tileValue, on(season.pops[1].hex)]}>{season.pops[1].name}</Text>
        </View>
        <View style={[styles.tile, styles.tilePlain]}>
          <Text style={styles.tileLabel}>Jewellery</Text>
          <Text style={styles.tileValue}>{season.metal}</Text>
        </View>
      </View>

      <View style={styles.scales}>
        {SCALES.map(({ trait, from, to }) => (
          <View key={trait} style={styles.scale}>
            <Text style={styles.scaleEnd}>{from}</Text>
            <View style={styles.scaleTrack}>
              <View
                style={[
                  styles.scaleDot,
                  { left: `${((season.traits[trait] + 1) / 2) * 100}%`, backgroundColor: season.pops[0].hex },
                ]}
              />
            </View>
            <Text style={[styles.scaleEnd, styles.scaleRight]}>{to}</Text>
          </View>
        ))}
      </View>

      {items.length > 0 ? (
        <>
          <Text style={styles.heading}>
            In your <Text style={styles.italic}>wardrobe</Text>
          </Text>
          <Text style={styles.count}>
            {mine.length} of {items.length} {items.length === 1 ? "piece is" : "pieces are"} your colours.
          </Text>
          {mine.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
              {mine.slice(0, 12).map(({ item, match }) => (
                <View key={item.id} style={styles.piece}>
                  <GarmentThumb item={item} style={styles.thumb} />
                  <MatchBadge score={match!.score} season={season} style={styles.badge} />
                  <Text style={[type.label, styles.pieceName]} numberOfLines={1}>
                    {item.name}
                  </Text>
                </View>
              ))}
            </ScrollView>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  italic: { fontFamily: fonts.displayItalic },

  hero: {
    height: 500,
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    borderRadius: dna.radius,
    padding: spacing.xl,
    justifyContent: "space-between",
  },
  heroTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.card },
  heroLead: { fontFamily: fonts.medium, fontSize: 15 },
  heroVibe: { fontFamily: fonts.display, fontSize: 64, lineHeight: 68 },
  heroFoot: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: spacing.lg },
  heroTagline: { flex: 1, fontFamily: fonts.regular, fontSize: 14, lineHeight: 19 },
  pill: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: dna.pill, backgroundColor: colors.card },
  pillLabel: { fontFamily: fonts.semibold, fontSize: 12, color: colors.ink },

  about: {
    marginTop: spacing.xl,
    paddingHorizontal: gutter,
    fontFamily: fonts.regular,
    fontSize: 17,
    lineHeight: 25,
    color: colors.ink,
  },
  actions: { flexDirection: "row", gap: spacing.md, marginTop: spacing.xl, paddingHorizontal: gutter },
  share: { flex: 1, borderRadius: dna.pill },
  retake: { borderRadius: dna.pill },

  heading: {
    marginTop: spacing.xxxl,
    paddingHorizontal: gutter,
    fontFamily: fonts.display,
    fontSize: 32,
    lineHeight: 38,
    color: colors.ink,
  },
  mirror: {
    alignItems: "center",
    marginHorizontal: spacing.md,
    marginTop: spacing.lg,
    paddingVertical: spacing.xxl,
    borderRadius: dna.radius,
    borderWidth: 1,
    borderColor: inkAlpha.a8,
  },
  addSelfie: {
    position: "absolute",
    bottom: -8,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: dna.pill,
    backgroundColor: colors.ink,
  },
  addSelfieLabel: { fontFamily: fonts.medium, fontSize: 13, color: colors.paper },
  mirrorCopy: { alignItems: "center", marginTop: spacing.xl },
  mirrorName: { fontFamily: fonts.display, fontSize: 34, lineHeight: 40 },
  mirrorNote: { marginTop: 2, fontFamily: fonts.medium, fontSize: 14 },

  railLabel: { marginTop: spacing.xl, paddingHorizontal: gutter, fontFamily: fonts.medium, fontSize: 14, color: colors.smoke },
  swatches: { flexDirection: "row", flexWrap: "wrap", gap: 4, marginTop: spacing.sm, paddingHorizontal: gutter - 5 },
  swatchRing: { padding: 3, borderRadius: 30, borderWidth: 2, borderColor: "transparent" },
  swatchHeld: { borderColor: colors.ink },
  swatch: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, borderColor: inkAlpha.a10 },

  tiles: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: spacing.lg, paddingHorizontal: gutter },
  tile: { flexGrow: 1, flexBasis: "46%", height: 124, borderRadius: dna.radius, padding: 18, justifyContent: "space-between" },
  tileEdge: { borderWidth: 1, borderColor: inkAlpha.a10 },
  tilePlain: { backgroundColor: colors.sand },
  tileLabel: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink },
  tileValue: { fontFamily: fonts.display, fontSize: 23, lineHeight: 27, color: colors.ink },

  scales: { gap: spacing.lg, marginTop: spacing.xl, paddingHorizontal: gutter },
  scale: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  scaleEnd: { width: 46, fontFamily: fonts.medium, fontSize: 13, color: colors.ink },
  scaleRight: { textAlign: "right" },
  // Inset by the dot's radius, so an extreme sits on the end and not past it.
  scaleTrack: { flex: 1, height: 6, marginHorizontal: 9, borderRadius: 3, backgroundColor: inkAlpha.a10 },
  scaleDot: {
    position: "absolute",
    top: -6,
    width: 18,
    height: 18,
    marginLeft: -9,
    borderRadius: 9,
    borderWidth: 3,
    borderColor: colors.card,
  },

  count: { marginTop: spacing.xs, paddingHorizontal: gutter, fontFamily: fonts.regular, fontSize: 15, color: colors.smoke },
  rail: { gap: spacing.md, paddingHorizontal: gutter, paddingTop: spacing.lg },
  piece: { width: 140 },
  thumb: { width: 140, height: 180, borderRadius: 18 },
  badge: { position: "absolute", left: 8, top: 8 },
  pieceName: { marginTop: spacing.sm },
});
