import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { Button } from "@/components/Button";
import { Chip } from "@/components/Chip";
import { GarmentThumb } from "@/components/GarmentThumb";
import { PhotoAnalysis } from "@/components/PhotoAnalysis";
import { Screen } from "@/components/Screen";
import { SectionHeader } from "@/components/SectionHeader";
import { colors, gutter, inkAlpha, paperAlpha, spacing, type } from "@/constants/theme";
import { COLOR_SEASONS } from "@/data/colorSeasons";
import { judgePurchase, Reason, SeasonFit, Verdict } from "@/data/shopping";
import { SWATCHES } from "@/data/swatches";
import { CATEGORIES, Category, Occasion, WardrobeItem } from "@/data/wardrobe";
import { useGarmentAnalysis } from "@/hooks/useGarmentAnalysis";
import { useTryOn } from "@/store/useTryOn";
import { useWardrobe } from "@/store/useWardrobe";

const VERDICTS: Record<Verdict, { title: string; color: string }> = {
  buy: { title: "Worth buying.", color: colors.forest },
  think: { title: "Think twice.", color: colors.ink },
  skip: { title: "Better to skip.", color: colors.ember },
  unsure: { title: "Not enough to judge.", color: colors.smoke },
};

const ICONS: Record<Reason["tone"], "checkmark" | "close" | "remove"> = {
  good: "checkmark",
  bad: "close",
  note: "remove",
};

function PieceRail({ title, pieces }: { title: string; pieces: WardrobeItem[] }) {
  return (
    <View style={styles.section}>
      <View style={styles.gutter}>
        <SectionHeader title={title} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
        {pieces.map((piece) => (
          <View key={piece.id} style={styles.railPiece}>
            <GarmentThumb item={piece} style={styles.railThumb} silhouetteSize={40} />
            <Text numberOfLines={1} style={[type.small, styles.railName]}>
              {piece.name}
            </Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

export default function ShopScreen() {
  const items = useWardrobe((state) => state.items);
  const profile = useWardrobe((state) => state.profile);
  const addItem = useWardrobe((state) => state.addItem);
  const matchItemToProfile = useWardrobe((state) => state.matchItemToProfile);
  const tryCandidate = useTryOn((state) => state.tryCandidate);
  const { analyse, analysing, error, clearError } = useGarmentAnalysis();

  const [image, setImage] = useState<string>();
  const [name, setName] = useState<string>();
  const [brand, setBrand] = useState<string>();
  const [category, setCategory] = useState<Category>("tops");
  const [swatch, setSwatch] = useState(SWATCHES[0]);
  const [occasions, setOccasions] = useState<Occasion[]>(["casual"]);
  /** Read from the photo, or picked by hand. No verdict until both are. */
  const [known, setKnown] = useState({ category: false, color: false });
  const identified = known.category && known.color;
  const [measured, setMeasured] = useState<{ color: string; fit: SeasonFit | null }>();
  const [denied, setDenied] = useState<string>();
  /** `before` keeps the piece from being compared with itself once it is bought. */
  const [bought, setBought] = useState<{ item: WardrobeItem; before: WardrobeItem[] }>();
  /** Counts photos, so a slow reading cannot land on a newer one. */
  const photo = useRef(0);

  const season = profile.colorSeason ? COLOR_SEASONS[profile.colorSeason] : undefined;
  const piece: WardrobeItem = {
    id: "shop-candidate",
    name: name ?? `${swatch.name} ${category}`,
    brand,
    category,
    color: swatch.hex,
    colorName: swatch.name,
    occasions,
    image,
  };

  // A piece still in the shop should not linger in the try-on list.
  useEffect(
    () => () => {
      if (useTryOn.getState().candidate) useTryOn.getState().wear([]);
    },
    []
  );

  const read = async (uri: string) => {
    const mine = (photo.current += 1);
    setKnown({ category: false, color: false });
    const found = await analyse(uri);
    if (mine !== photo.current || !found) return;

    setName(found.name);
    setBrand(found.brand);
    if (found.category) setCategory(found.category);
    const matched = SWATCHES.find((option) => option.hex === found.color);
    if (matched) setSwatch(matched);
    if (found.occasions.length > 0) setOccasions(found.occasions);
    setKnown({ category: !!found.category, color: !!matched });
  };

  const pick = async (source: "camera" | "library") => {
    setDenied(undefined);
    const permission =
      source === "camera"
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setDenied(source === "camera" ? "Atelier needs camera access for this." : "Atelier needs access to your photos.");
      return;
    }

    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.8 };
    const result =
      source === "camera"
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled) return;

    const uri = result.assets[0].uri;
    setImage(uri);
    setName(undefined);
    setBrand(undefined);
    setOccasions(["casual"]);
    setBought(undefined);
    clearError();
    await read(uri);
  };

  const correct = (field: "category" | "color", change: () => void) => {
    change();
    setName(undefined);
    setKnown((previous) => ({ ...previous, [field]: true }));
  };

  useEffect(() => {
    if (!identified || !season) return;
    let current = true;
    void matchItemToProfile({
      id: "shop-candidate",
      name: swatch.name,
      category,
      color: swatch.hex,
      colorName: swatch.name,
      occasions: [],
    }).then((match) => {
      // The on-device score is a placeholder, not a measurement: leave it out.
      if (current) {
        setMeasured({
          color: swatch.hex,
          fit: match.scoredOffline ? null : { isMatch: match.isMatch, score: match.score },
        });
      }
    });
    return () => {
      current = false;
    };
  }, [identified, season, category, swatch, matchItemToProfile]);

  // Nothing is said until the colour has been measured, so a verdict never
  // appears and then changes its mind.
  const measuring = !!season && measured?.color !== swatch.hex;
  const fit = season && measured?.color === swatch.hex ? measured.fit : null;
  const judgement = identified && !measuring ? judgePurchase(piece, bought?.before ?? items, fit) : null;

  const buy = () => {
    if (bought) return;
    addItem({
      name: piece.name,
      brand,
      category,
      color: swatch.hex,
      colorName: swatch.name,
      occasions,
      image,
    });
    setBought({ item: useWardrobe.getState().items[0], before: items });
  };

  const tryOn = () => {
    if (bought) useTryOn.getState().wear([bought.item]);
    else tryCandidate(piece);
    // Pushed, so closing try-on comes back to this verdict.
    router.push({ pathname: "/try-on", params: { step: "confirm" } });
  };

  return (
    <Screen
      variant="modal"
      header={
        <View style={styles.header}>
          <Text style={type.eyebrow}>Shopping assistant</Text>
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
      {!image ? (
        <View style={[styles.gutter, styles.intro]}>
          <Text style={type.h2}>Should I buy this?</Text>
          <Text style={[type.body, styles.lede]}>
            Photograph one item, on a hanger, a mannequin or laid flat. See whether the colour suits you, what you
            could wear it with and whether you already own one.
          </Text>
        </View>
      ) : (
        <View style={[styles.gutter, styles.photoFrame]}>
          <Image source={{ uri: image }} style={styles.photo} contentFit="contain" transition={300} />
        </View>
      )}

      <View style={[styles.gutter, styles.pickers]}>
        <Button
          label={image ? "Retake" : "Take a photo"}
          variant={image ? "secondary" : "primary"}
          onPress={() => pick("camera")}
          style={styles.picker}
        />
        <Button label="Gallery" variant="secondary" onPress={() => pick("library")} style={styles.picker} />
      </View>
      {denied ? <Text style={[type.small, styles.gutter, styles.denied]}>{denied}</Text> : null}

      {image ? (
        <>
          <PhotoAnalysis
            analysing={analysing}
            error={error}
            result={null}
            onRetry={() => read(image)}
          />

          {!analysing && !bought ? (
            <View style={styles.section}>
              <View style={styles.gutter}>
                <SectionHeader title={identified ? "Tap to correct" : "Pick the type and colour"} />
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                {CATEGORIES.map((item) => (
                  <Chip
                    key={item}
                    label={item}
                    selected={known.category && category === item}
                    onPress={() => correct("category", () => setCategory(item))}
                  />
                ))}
              </ScrollView>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.swatches}>
                {SWATCHES.map((item) => {
                  const active = known.color && swatch.name === item.name;
                  return (
                    <Pressable
                      key={item.name}
                      onPress={() => correct("color", () => setSwatch(item))}
                      accessibilityRole="button"
                      accessibilityLabel={item.name}
                      accessibilityState={{ selected: active }}
                      style={[styles.swatchFrame, active && styles.swatchFrameActive]}
                    >
                      <View style={[styles.swatch, { backgroundColor: item.hex }]} />
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          {identified && measuring ? (
            <Text style={[type.small, styles.gutter, styles.checking]}>Checking the colour…</Text>
          ) : null}

          {judgement ? (
            <>
              <Animated.View
                entering={FadeInDown.duration(400)}
                accessibilityLiveRegion="polite"
                style={[styles.verdict, { backgroundColor: VERDICTS[judgement.verdict].color }]}
              >
                <Text style={[type.eyebrow, styles.verdictEyebrow]}>{piece.name}</Text>
                <Text style={[type.h2, styles.onDark]}>{VERDICTS[judgement.verdict].title}</Text>
                <View style={styles.reasons}>
                  {judgement.reasons.map((reason) => (
                    <View key={reason.text} style={styles.reason}>
                      <Ionicons name={ICONS[reason.tone]} size={15} color={colors.paper} />
                      <Text style={[type.small, styles.reasonText]}>{reason.text}</Text>
                    </View>
                  ))}
                </View>
              </Animated.View>

              {!season ? (
                <Pressable
                  onPress={() => router.push("/color-quiz")}
                  accessibilityRole="button"
                  style={[styles.gutter, styles.quiz]}
                >
                  <Text style={[type.small, styles.quizText]}>
                    Take the colour quiz to check whether this colour suits you.
                  </Text>
                  <Ionicons name="arrow-forward" size={13} color={colors.ink} />
                </Pressable>
              ) : !fit ? (
                <Text style={[type.small, styles.gutter, styles.quizText, styles.quiz]}>
                  The colour was not checked: the service could not be reached.
                </Text>
              ) : null}

              {judgement.goesWith.length > 0 ? (
                <PieceRail title="Wear it with" pieces={judgement.goesWith.slice(0, 10)} />
              ) : null}
              {judgement.similar.length > 0 ? (
                <PieceRail title="You already own" pieces={judgement.similar} />
              ) : null}

              <View style={[styles.gutter, styles.actions]}>
                <Button label="Try it on me" onPress={tryOn} />
                <Button
                  label={bought ? "Added to your wardrobe" : "I bought it"}
                  variant="secondary"
                  onPress={buy}
                  disabled={!!bought}
                />
              </View>
            </>
          ) : null}
        </>
      ) : (
        <Text style={[type.footnote, styles.gutter, styles.notice]}>
          The photo of the item is sent to Google Gemini to be read.
        </Text>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  gutter: { paddingHorizontal: gutter },
  pressed: { opacity: 0.7 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: gutter,
    paddingVertical: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: inkAlpha.a10,
    backgroundColor: paperAlpha.a95,
  },
  intro: { paddingTop: spacing.xxl },
  lede: { marginTop: spacing.md },
  photoFrame: { paddingTop: spacing.xl },
  photo: { width: "100%", height: 280, backgroundColor: colors.sand },
  pickers: { flexDirection: "row", gap: spacing.md, marginTop: spacing.xl },
  picker: { flex: 1 },
  denied: { color: colors.ember, marginTop: spacing.md },
  notice: { marginTop: spacing.xl },
  checking: { marginTop: spacing.xl, color: colors.ash },

  section: { marginTop: spacing.xxl },
  chips: { flexDirection: "row", gap: spacing.sm, paddingHorizontal: gutter, paddingTop: spacing.lg },
  swatches: { flexDirection: "row", gap: spacing.sm, paddingHorizontal: gutter, paddingTop: spacing.md },
  swatchFrame: { borderWidth: 1, borderColor: "transparent", padding: 2 },
  swatchFrameActive: { borderColor: colors.ink },
  swatch: { width: 34, height: 34, borderWidth: 1, borderColor: inkAlpha.a15 },

  verdict: { marginTop: spacing.xxl, paddingHorizontal: gutter, paddingVertical: spacing.xxl },
  verdictEyebrow: { color: colors.paper, opacity: 0.6, marginBottom: spacing.sm },
  onDark: { color: colors.paper },
  reasons: { marginTop: spacing.lg, gap: spacing.md },
  reason: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  reasonText: { flex: 1, color: colors.paper },

  quiz: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.lg },
  quizText: { flexShrink: 1, color: colors.ink },

  rail: { flexDirection: "row", gap: spacing.md, paddingHorizontal: gutter, paddingTop: spacing.lg },
  railPiece: { width: 104 },
  railThumb: { width: 104, height: 132 },
  railName: { marginTop: spacing.xs },

  actions: { marginTop: spacing.xxxl, gap: spacing.md },
});
