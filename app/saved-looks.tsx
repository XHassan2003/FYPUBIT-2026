import { Ionicons } from "@expo/vector-icons";
import { File } from "expo-file-system";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { GarmentThumb } from "@/components/GarmentThumb";
import { MatchBadge } from "@/components/MatchBadge";
import { Screen } from "@/components/Screen";
import { colors, gutter, inkAlpha, spacing, type } from "@/constants/theme";
import { COLOR_SEASONS } from "@/data/colorSeasons";
import { matchLook } from "@/data/seasonMatch";
import { canTryOn, WardrobeItem } from "@/data/wardrobe";
import { useTryOn } from "@/store/useTryOn";
import { Outfit, useWardrobe } from "@/store/useWardrobe";

export default function SavedLooksScreen() {
  const outfits = useWardrobe((state) => state.outfits);
  const items = useWardrobe((state) => state.items);
  const removeOutfit = useWardrobe((state) => state.removeOutfit);
  const wear = useTryOn((state) => state.wear);

  const tryOn = (pieces: WardrobeItem[]) => {
    wear(pieces);
    // The flow falls back to the photo step if there is no photo yet.
    router.push({ pathname: "/try-on", params: { step: "confirm" } });
  };

  const confirmRemove = (outfit: Outfit) => {
    Alert.alert("Delete this look?", "The pieces stay in your wardrobe.", [
      { text: "Keep it", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          removeOutfit(outfit.id);
          discardPreview(outfit, outfits);
        },
      },
    ]);
  };

  return (
    <Screen
      variant="modal"
      header={
        <View style={styles.header}>
          <Text style={type.eyebrow}>Saved looks</Text>
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Close"
            hitSlop={8}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Ionicons name="close" size={20} color={inkAlpha.a70} />
          </Pressable>
        </View>
      }
    >
      {outfits.length === 0 ? (
        <EmptyState
          title="No looks saved yet"
          message="Build one in Looks, or save a try-on result, and it will be kept here."
        />
      ) : (
        outfits.map((outfit) => (
          <Look
            key={outfit.id}
            outfit={outfit}
            // A piece deleted since the look was saved simply drops out.
            pieces={outfit.itemIds
              .map((id) => items.find((item) => item.id === id))
              .filter((item): item is WardrobeItem => item !== undefined)}
            onTryOn={tryOn}
            onRemove={confirmRemove}
          />
        ))
      )}
    </Screen>
  );
}

/** Delete the kept picture, unless another look still shows it. */
function discardPreview(removed: Outfit, all: Outfit[]) {
  const uri = removed.previewImage;
  if (!uri || all.some((other) => other.id !== removed.id && other.previewImage === uri)) return;

  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch (error) {
    console.warn("[stylist] could not delete the look's picture:", error);
  }
}

interface LookProps {
  outfit: Outfit;
  pieces: WardrobeItem[];
  onTryOn: (pieces: WardrobeItem[]) => void;
  onRemove: (outfit: Outfit) => void;
}

function Look({ outfit, pieces, onTryOn, onRemove }: LookProps) {
  // The picture is a file on the phone that took it, so it may not load elsewhere.
  const [missing, setMissing] = useState(false);
  const seasonId = useWardrobe((state) => state.profile.colorSeason);
  const season = seasonId ? COLOR_SEASONS[seasonId] : undefined;
  const score = season ? matchLook(pieces, season) : null;
  const saved = new Date(outfit.createdAt).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return (
    <View style={styles.look}>
      <Text style={[type.eyebrow, styles.ash]}>
        {outfit.occasion} · {saved}
      </Text>
      {season && score !== null ? <MatchBadge score={score} season={season} style={styles.match} /> : null}

      {outfit.previewImage && !missing ? (
        <Image
          source={{ uri: outfit.previewImage }}
          style={styles.preview}
          contentFit="contain"
          onError={() => setMissing(true)}
          accessibilityLabel="Your try-on of this look"
        />
      ) : null}

      {pieces.length === 0 ? (
        <Text style={[type.body, styles.gone]}>These pieces are no longer in your wardrobe.</Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pieces}>
          {pieces.map((piece) => (
            <View key={piece.id} style={styles.piece}>
              <GarmentThumb item={piece} style={styles.thumb} silhouetteSize={44} />
              <Text style={[type.small, styles.pieceName]} numberOfLines={1}>
                {piece.name}
              </Text>
            </View>
          ))}
        </ScrollView>
      )}

      <View style={styles.actions}>
        {pieces.some(canTryOn) ? (
          <View style={styles.action}>
            <Button label="Try it on" variant="secondary" onPress={() => onTryOn(pieces)} />
          </View>
        ) : null}
        <View style={styles.action}>
          <Button label="Delete" variant="secondary" onPress={() => onRemove(outfit)} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ash: { color: colors.ash },
  pressed: { opacity: 0.6 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: gutter,
    paddingVertical: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: inkAlpha.a10,
  },
  look: {
    paddingHorizontal: gutter,
    paddingVertical: spacing.xl,
    borderBottomWidth: 1,
    borderBottomColor: inkAlpha.a10,
  },
  match: { marginTop: spacing.md },
  preview: { marginTop: spacing.lg, height: 320, width: "100%", backgroundColor: colors.sand },
  gone: { marginTop: spacing.lg },
  pieces: { flexDirection: "row", gap: spacing.md, marginTop: spacing.lg },
  piece: { width: 88 },
  thumb: { width: "100%", height: 112 },
  pieceName: { marginTop: spacing.sm },
  actions: { flexDirection: "row", gap: spacing.md, marginTop: spacing.lg },
  action: { flex: 1 },
});
