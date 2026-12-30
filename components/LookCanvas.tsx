import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, ZoomIn } from "react-native-reanimated";
import { GarmentSilhouette } from "@/components/GarmentSilhouette";
import { colors, gradients, paperAlpha, shadow, spacing, type } from "@/constants/theme";
import { harmonyVerdict, lookHarmony } from "@/data/harmony";
import { bodySlot, BodySlot, Category, WardrobeItem } from "@/data/wardrobe";

/**
 * A look laid out head to foot, as a stylist would pin it up.
 *
 * Every card is placed absolutely, in percentages of the canvas. A wrapping
 * flex row was tried first and squashed the pieces on a phone while looking
 * right in the web preview.
 */

interface Frame {
  left: `${number}%`;
  top: `${number}%`;
  width: `${number}%`;
  height: `${number}%`;
  tilt: number;
  layer: number;
}

const FRAMES: Record<Category, Frame> = {
  tops: { left: "5%", top: "10%", width: "49%", height: "41%", tilt: -4, layer: 2 },
  outerwear: { left: "5%", top: "10%", width: "49%", height: "41%", tilt: -4, layer: 2 },
  dresses: { left: "6%", top: "10%", width: "52%", height: "65%", tilt: -3, layer: 2 },
  bottoms: { left: "47%", top: "37%", width: "47%", height: "47%", tilt: 3, layer: 1 },
  shoes: { left: "7%", top: "55%", width: "41%", height: "29%", tilt: 4, layer: 3 },
  accessories: { left: "61%", top: "8%", width: "33%", height: "25%", tilt: 6, layer: 4 },
};

// Shoes move across when a one-piece takes the left side.
const SHOES_BESIDE_DRESS: Frame = { left: "55%", top: "52%", width: "40%", height: "30%", tilt: 4, layer: 3 };

// A jacket is worn over something, so the two prints sit side by side.
const TOP_BESIDE_JACKET: Frame = { left: "3%", top: "9%", width: "33%", height: "34%", tilt: -5, layer: 2 };
const JACKET_OVER_TOP: Frame = { left: "31%", top: "14%", width: "33%", height: "34%", tilt: 3, layer: 3 };
const DRESS_BESIDE_JACKET: Frame = { left: "4%", top: "10%", width: "42%", height: "65%", tilt: -3, layer: 2 };
const JACKET_OVER_DRESS: Frame = { left: "41%", top: "17%", width: "31%", height: "32%", tilt: 4, layer: 3 };

// With two or three accessories they take smaller prints, and the bottom moves
// down to make room. In order: head, face, anything else.
const STACKED_ACCESSORIES: Frame[] = [
  { left: "62%", top: "7%", width: "31%", height: "21%", tilt: 6, layer: 4 },
  { left: "59%", top: "29%", width: "31%", height: "17%", tilt: -4, layer: 4 },
  { left: "36%", top: "59%", width: "27%", height: "19%", tilt: -6, layer: 5 },
];
const BOTTOMS_UNDER_ACCESSORIES: Frame = { left: "47%", top: "47%", width: "47%", height: "39%", tilt: 3, layer: 1 };
const ACCESSORY_ORDER = ["head", "face", "extra"];

const LABELS: Record<Category, string> = {
  tops: "Top",
  outerwear: "Layer",
  dresses: "Dress",
  bottoms: "Bottom",
  shoes: "Shoes",
  accessories: "Extra",
};

interface LookCanvasProps {
  pieces: WardrobeItem[];
  /** Parts of the outfit whose card is still shuffling. */
  spinning: BodySlot[];
  onSwap: (piece: WardrobeItem) => void;
  onRemove: (item: WardrobeItem) => void;
}

export function LookCanvas({ pieces, spinning, onSwap, onRemove }: LookCanvasProps) {
  const has = (category: Category) => pieces.some((piece) => piece.category === category);

  // Outlines for whatever a whole look still lacks.
  const gaps: Category[] = [];
  if (!has("dresses")) {
    if (!has("tops") && !has("outerwear")) gaps.push("tops");
    if (!has("bottoms")) gaps.push("bottoms");
  }
  if (!has("shoes")) gaps.push("shoes");

  const accessories = pieces
    .filter((piece) => piece.category === "accessories")
    .sort((a, b) => ACCESSORY_ORDER.indexOf(bodySlot(a)!) - ACCESSORY_ORDER.indexOf(bodySlot(b)!));
  const stacked = accessories.length > 1;

  const frameFor = (category: Category) => {
    if (category === "shoes" && has("dresses")) return SHOES_BESIDE_DRESS;
    if (has("outerwear")) {
      if (category === "tops") return TOP_BESIDE_JACKET;
      if (category === "outerwear" && has("tops")) return JACKET_OVER_TOP;
      if (category === "dresses") return DRESS_BESIDE_JACKET;
      if (category === "outerwear" && has("dresses")) return JACKET_OVER_DRESS;
    }
    if (category === "bottoms" && stacked) return BOTTOMS_UNDER_ACCESSORIES;
    return FRAMES[category];
  };

  const score = spinning.length === 0 ? lookHarmony(pieces.map((piece) => piece.color)) : null;

  return (
    <View style={styles.canvas}>
      <LinearGradient colors={gradients.studio} style={styles.backdrop} />

      <View style={styles.masthead}>
        <Text style={[type.eyebrow, styles.light]}>The look</Text>
        <Text style={[type.footnote, styles.faint]}>tap to swap · hold to remove</Text>
      </View>

      {gaps.map((category) => {
        const frame = frameFor(category);
        return (
          <Animated.View key={`gap-${category}`} entering={FadeIn.duration(300)} style={[styles.slot, place(frame)]}>
            <View style={[styles.gap, { transform: [{ rotate: `${frame.tilt}deg` }] }]}>
              <Text style={[type.eyebrow, styles.faint]}>{LABELS[category]}</Text>
            </View>
          </Animated.View>
        );
      })}

      {pieces.map((piece) => {
        const slot = bodySlot(piece)!;
        const frame =
          stacked && piece.category === "accessories"
            ? STACKED_ACCESSORIES[accessories.indexOf(piece)]
            : frameFor(piece.category);
        const shuffling = spinning.includes(slot);
        return (
          // A new key once a card settles, so it lands with a spring.
          <Animated.View
            key={shuffling ? `spin-${slot}` : piece.id}
            entering={ZoomIn.springify().damping(14)}
            style={[styles.slot, place(frame)]}
          >
            {/* Tilted on an inner view: the entering animation owns the outer transform. */}
            <Pressable
              onPress={() => onSwap(piece)}
              onLongPress={() => onRemove(piece)}
              disabled={spinning.length > 0}
              accessibilityRole="button"
              accessibilityLabel={`${piece.name}. Tap to swap, hold to remove.`}
              style={({ pressed }) => [
                styles.card,
                { transform: [{ rotate: `${frame.tilt}deg` }, { scale: pressed ? 0.96 : 1 }] },
              ]}
            >
              <View style={styles.photo}>
                {piece.image ? (
                  <Image source={{ uri: piece.image }} style={styles.image} contentFit="cover" />
                ) : (
                  <GarmentSilhouette category={piece.category} color={piece.color} size={56} />
                )}
              </View>
              <Text style={[type.small, styles.name]} numberOfLines={1}>
                {piece.name}
              </Text>
            </Pressable>
          </Animated.View>
        );
      })}

      <View style={styles.verdict}>
        {score !== null ? (
          <Animated.View key={score} entering={FadeIn.duration(400)} style={styles.verdictRow}>
            <Text style={[type.numeral, styles.light]}>{score}</Text>
            <View style={styles.verdictText}>
              <Text style={[type.eyebrow, styles.light]}>{harmonyVerdict(score)}</Text>
              <Text style={[type.footnote, styles.faint]}>colour harmony out of 100</Text>
            </View>
            <View style={styles.dots}>
              {pieces.map((piece) => (
                <View key={piece.id} style={[styles.dot, { backgroundColor: piece.color }]} />
              ))}
            </View>
          </Animated.View>
        ) : (
          <Text style={[type.footnote, styles.faint, styles.prompt]}>
            {spinning.length > 0 ? "Styling your look…" : "Tap “Style me”, or pick pieces below."}
          </Text>
        )}
      </View>
    </View>
  );
}

function place({ left, top, width, height, layer }: Frame) {
  return { left, top, width, height, zIndex: layer };
}

const styles = StyleSheet.create({
  canvas: { width: "100%", aspectRatio: 0.74, overflow: "hidden", backgroundColor: colors.ink },
  backdrop: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  light: { color: colors.paper },
  faint: { color: paperAlpha.a60 },

  masthead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },

  slot: { position: "absolute" },
  card: { flex: 1, backgroundColor: colors.card, padding: 5, ...shadow.pinned },
  photo: { flex: 1, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: colors.sand },
  image: { width: "100%", height: "100%" },
  name: { paddingTop: 4, fontSize: 10, lineHeight: 14, textAlign: "center", color: colors.ink },
  gap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: paperAlpha.a40,
  },

  verdict: {
    position: "absolute",
    left: spacing.lg,
    right: spacing.lg,
    bottom: spacing.md,
    height: 40,
    justifyContent: "center",
  },
  verdictRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  verdictText: { flex: 1 },
  dots: { flexDirection: "row", gap: spacing.xs },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1, borderColor: paperAlpha.a60 },
  prompt: { textAlign: "center" },
});
