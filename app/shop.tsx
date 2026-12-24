import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Image as RNImage, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  FadeInDown,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GarmentThumb } from "@/components/GarmentThumb";
import { HangerIcon } from "@/components/HangerIcon";
import { PhotoAnalysis } from "@/components/PhotoAnalysis";
import { Screen } from "@/components/Screen";
import { colors, fonts, gradients, gutter, inkAlpha, paperAlpha, spacing, type } from "@/constants/theme";
import { COLOR_SEASONS } from "@/data/colorSeasons";
import { judgePurchase, Reason, SeasonFit, Verdict } from "@/data/shopping";
import { SWATCHES } from "@/data/swatches";
import { CATEGORIES, Category, isOwned, Occasion, WardrobeItem } from "@/data/wardrobe";
import { useGarmentAnalysis } from "@/hooks/useGarmentAnalysis";
import { useTryOn } from "@/store/useTryOn";
import { useWardrobe } from "@/store/useWardrobe";

/** An item to try the assistant on without being in a shop. */
const sample = require("@/assets/images/editorial/shop-sample.jpg");
const SAMPLE_URI: string = Platform.OS === "web" ? sample.uri : RNImage.resolveAssetSource(sample)!.uri;

const VERDICTS: Record<Verdict, { title: string; accent: string; line: string; color: string }> = {
  buy: { title: "Worth buying.", accent: "It earns its place", line: "Buy it", color: colors.forest },
  think: { title: "Think twice.", accent: "One thing gives us pause", line: "Maybe", color: colors.ink },
  skip: { title: "Better to skip.", accent: "Too much against it", line: "Skip it", color: colors.ember },
  unsure: { title: "Not enough to judge.", accent: "Add more to your wardrobe", line: "Unsure", color: colors.smoke },
};

const ICONS: Record<Reason["tone"], "checkmark" | "close" | "remove"> = {
  good: "checkmark",
  bad: "close",
  note: "remove",
};

const CHECKS = [
  { title: "Colour", body: "Does it suit your season?" },
  { title: "Pairings", body: "What would you wear it with?" },
  { title: "Repeats", body: "Do you own one already?" },
];

const READING_STEPS = ["Finding the piece", "Reading the colour", "Checking your wardrobe"];
const STEP_MS = 650;
const BAND = 96;

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const singular = (category: Category) =>
  category === "accessories" ? "accessory" : category === "tops" ? "top" : category === "dresses" ? "dress" : category;

/** The four brackets of a viewfinder. */
function Corners() {
  return (
    <View pointerEvents="none" style={styles.corners}>
      <View style={[styles.corner, styles.topLeft]} />
      <View style={[styles.corner, styles.topRight]} />
      <View style={[styles.corner, styles.bottomLeft]} />
      <View style={[styles.corner, styles.bottomRight]} />
    </View>
  );
}

/** A band of light sweeping the photo, and what is being looked at. */
function Scanning() {
  const [step, setStep] = useState(0);
  const [height, setHeight] = useState(0);
  const sweep = useSharedValue(0);

  useEffect(() => {
    sweep.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.linear }), -1, false);
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, READING_STEPS.length - 1)), STEP_MS);
    return () => clearInterval(timer);
  }, [sweep]);

  const band = useAnimatedStyle(() => ({ transform: [{ translateY: sweep.value * (height + BAND) - BAND }] }));

  return (
    <View style={styles.fill} onLayout={(event) => setHeight(event.nativeEvent.layout.height)}>
      <Animated.View style={[styles.band, band]}>
        <LinearGradient colors={gradients.scanLine} style={styles.flex} />
      </Animated.View>
      <LinearGradient colors={gradients.captionShade} style={styles.caption} accessibilityLiveRegion="polite">
        <Animated.Text key={step} entering={FadeInDown.duration(200)} style={styles.captionText}>
          {READING_STEPS[step]}…
        </Animated.Text>
        <View style={styles.progress}>
          {READING_STEPS.map((label, index) => (
            <View key={label} style={[styles.progressBar, index <= step && styles.progressDone]} />
          ))}
        </View>
      </LinearGradient>
    </View>
  );
}

function ReasonIcon({ tone, size }: { tone: Reason["tone"]; size: number }) {
  return (
    <View style={[styles.reasonIcon, { width: size, height: size, borderRadius: size / 2 }]}>
      <Ionicons name={ICONS[tone]} size={size - 6} color={colors.paper} />
    </View>
  );
}

function Score({ label, value, tone, color }: { label: string; value: string; tone: Reason["tone"]; color: string }) {
  return (
    <View style={[styles.score, { backgroundColor: color }]}>
      <View style={styles.scoreHead}>
        <ReasonIcon tone={tone} size={14} />
        <Text numberOfLines={1} style={styles.scoreLabel}>
          {label}
        </Text>
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.scoreValue}>
        {value}
      </Text>
    </View>
  );
}

function RailTitle({ plain, italic, count }: { plain: string; italic: string; count?: string }) {
  return (
    <View style={styles.railHead}>
      <Text style={styles.railTitle}>
        {plain} <Text style={styles.italic}>{italic}</Text>
      </Text>
      {count ? <Text style={[type.caps, styles.ash]}>{count}</Text> : null}
    </View>
  );
}

export default function ShopScreen() {
  const saved = useWardrobe((state) => state.items);
  const items = useMemo(() => saved.filter(isOwned), [saved]);
  const profile = useWardrobe((state) => state.profile);
  const addItem = useWardrobe((state) => state.addItem);
  const matchItemToProfile = useWardrobe((state) => state.matchItemToProfile);
  const tryCandidate = useTryOn((state) => state.tryCandidate);
  const { analyse, analysing, error, clearError } = useGarmentAnalysis();
  const insets = useSafeAreaInsets();

  const [image, setImage] = useState<string>();
  const [name, setName] = useState<string>();
  const [brand, setBrand] = useState<string>();
  const [category, setCategory] = useState<Category>("tops");
  const [swatch, setSwatch] = useState(SWATCHES[0]);
  const [occasions, setOccasions] = useState<Occasion[]>(["casual"]);
  /** Read from the photo, or picked by hand. No verdict until both are. */
  const [known, setKnown] = useState({ category: false, color: false });
  const identified = known.category && known.color;
  const [correcting, setCorrecting] = useState(false);
  const [measured, setMeasured] = useState<{ color: string; fit: SeasonFit | null }>();
  const [denied, setDenied] = useState<string>();
  /** `before` keeps the piece from being compared with itself once it is bought. */
  const [bought, setBought] = useState<{ item: WardrobeItem; before: WardrobeItem[] }>();
  /** Counts photos, so a slow reading cannot land on a newer one. */
  const photo = useRef(0);

  const stage = !image ? "empty" : analysing ? "reading" : "review";
  const season = profile.colorSeason ? COLOR_SEASONS[profile.colorSeason] : undefined;
  const piece: WardrobeItem = {
    id: "shop-candidate",
    name: name ?? `${capitalise(swatch.name)} ${singular(category)}`,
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
    setCorrecting(false);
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

  const show = async (uri: string) => {
    setImage(uri);
    setName(undefined);
    setBrand(undefined);
    setOccasions(["casual"]);
    setBought(undefined);
    clearError();
    await read(uri);
  };

  // Saved to a file first, so it behaves like any other photo: only a file is
  // uploaded to the account if the piece is added to the wardrobe.
  const trySample = async () => {
    setDenied(undefined);
    try {
      const rendered = await ImageManipulator.manipulate(SAMPLE_URI).renderAsync();
      const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.9 });
      await show(saved.uri);
    } catch (err) {
      console.warn("[stylist] could not open the sample photo:", err);
      setDenied("Could not open the sample photo.");
    }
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
    if (!result.canceled) await show(result.assets[0].uri);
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
  const judgement =
    stage === "review" && identified && !measuring ? judgePurchase(piece, bought?.before ?? items, fit) : null;
  const verdict = judgement ? VERDICTS[judgement.verdict] : undefined;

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
          <View style={styles.headerTitle}>
            <View style={styles.headerMark}>
              <Ionicons name="bag-handle-outline" size={15} color={colors.paper} />
            </View>
            <Text style={type.eyebrow}>Shopping assistant</Text>
          </View>
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Close"
            hitSlop={8}
            style={({ pressed }) => [styles.close, pressed && styles.pressed]}
          >
            <Ionicons name="close" size={18} color={colors.ink} />
          </Pressable>
        </View>
      }
      footer={
        judgement ? (
          <View style={[styles.actions, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
            <Pressable
              onPress={tryOn}
              accessibilityRole="button"
              style={({ pressed }) => [styles.action, styles.actionPrimary, pressed && styles.pressed]}
            >
              <HangerIcon size={16} color={colors.paper} />
              <Text numberOfLines={1} style={[type.caps, styles.onDark]}>
                Try it on me
              </Text>
            </Pressable>
            <Pressable
              onPress={buy}
              disabled={!!bought}
              accessibilityRole="button"
              accessibilityState={{ disabled: !!bought }}
              style={({ pressed }) => [
                styles.action,
                bought ? styles.actionDone : styles.actionPlain,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name={bought ? "checkmark" : "bag-handle-outline"}
                size={15}
                color={bought ? colors.paper : colors.ink}
              />
              <Text numberOfLines={1} style={[type.caps, bought && styles.onDark]}>
                {bought ? "In your wardrobe" : "I bought it"}
              </Text>
            </Pressable>
          </View>
        ) : null
      }
    >
      <View style={styles.gutter}>
        <View style={[styles.viewfinder, stage === "review" && styles.viewfinderReview]}>
          {image ? (
            <Image
              source={{ uri: image }}
              style={[styles.fill, stage === "reading" && styles.dimmed]}
              contentFit="cover"
              transition={400}
              accessibilityLabel="The piece you are considering"
            />
          ) : (
            <View style={styles.aim}>
              <View style={styles.aimMark}>
                <Ionicons name="bag-handle-outline" size={22} color={colors.paper} />
              </View>
              <Text style={styles.aimTitle}>
                Point it at <Text style={styles.italic}>one piece.</Text>
              </Text>
              <Text style={[type.small, styles.aimBody]}>On a hanger, a mannequin, or laid flat.</Text>
            </View>
          )}
          <Corners />

          {stage === "reading" ? <Scanning /> : null}

          {stage === "review" ? (
            <>
              <Pressable
                onPress={() => pick("camera")}
                accessibilityRole="button"
                style={({ pressed }) => [styles.retake, pressed && styles.pressed]}
              >
                <Ionicons name="refresh" size={12} color={colors.paper} />
                <Text style={[type.caps, styles.onDark]}>Retake</Text>
              </Pressable>
              <Pressable
                onPress={() => setCorrecting((open) => !open)}
                disabled={!!bought}
                accessibilityRole="button"
                accessibilityLabel="Correct the type or colour"
                accessibilityState={{ expanded: correcting }}
                style={styles.reading}
              >
                <View style={[styles.readingDot, { backgroundColor: known.color ? swatch.hex : colors.line }]} />
                <Text style={styles.readingText}>
                  {identified ? `${capitalise(swatch.name)} · ${singular(category)}` : "Pick type and colour"}
                </Text>
                <Ionicons name={correcting ? "chevron-up" : "chevron-down"} size={13} color={colors.ink} />
              </Pressable>
            </>
          ) : null}
        </View>
      </View>
      {denied ? <Text style={[type.small, styles.gutter, styles.denied]}>{denied}</Text> : null}

      {stage === "empty" ? (
        <View style={[styles.gutter, styles.intro]}>
          <Text style={styles.headline}>
            Should I{"\n"}
            <Text style={styles.italic}>buy this?</Text>
          </Text>
          <Text style={[type.body, styles.lede]}>
            Photograph one item in the shop. See whether the colour suits you, what you could wear it with, and whether
            you already own one.
          </Text>

          <View style={styles.checks}>
            {CHECKS.map((check, index) => (
              <View key={check.title} style={[styles.check, index > 0 && styles.checkDivided]}>
                <Text style={styles.checkNumber}>0{index + 1}</Text>
                <Text style={styles.checkTitle}>{check.title}</Text>
                <Text style={styles.checkBody}>{check.body}</Text>
              </View>
            ))}
          </View>

          <View style={styles.pickers}>
            <Pressable
              onPress={() => pick("camera")}
              accessibilityRole="button"
              style={({ pressed }) => [styles.scan, pressed && styles.pressed]}
            >
              <Ionicons name="camera-outline" size={17} color={colors.paper} />
              <Text style={[type.capsButton, styles.onDark]}>Scan an item</Text>
            </Pressable>
            <Pressable
              onPress={() => pick("library")}
              accessibilityRole="button"
              accessibilityLabel="Choose from gallery"
              style={({ pressed }) => [styles.gallery, pressed && styles.pressed]}
            >
              <Ionicons name="image-outline" size={19} color={colors.ink} />
            </Pressable>
          </View>
          <Pressable onPress={trySample} accessibilityRole="button" style={styles.sample}>
            <Text style={[type.caps, styles.sampleLabel]}>Try it with a sample</Text>
          </Pressable>
          <Text style={[type.footnote, styles.notice]}>The photo of the item is sent to Google Gemini to be read.</Text>
        </View>
      ) : null}

      {stage === "review" ? (
        <>
          {error && image ? (
            <PhotoAnalysis analysing={false} error={error} result={null} onRetry={() => read(image)} />
          ) : null}

          {!bought && (correcting || !identified) ? (
            <Animated.View entering={FadeInDown.duration(250)} exiting={FadeOut.duration(150)} style={styles.corrections}>
              <Text style={[type.eyebrow, styles.gutter, styles.ash]}>
                {identified ? "Not quite? Tap to correct" : "Pick the type and colour"}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                {CATEGORIES.map((item) => {
                  const active = known.category && category === item;
                  return (
                    <Pressable
                      key={item}
                      onPress={() => correct("category", () => setCategory(item))}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipLabel, active && styles.onDark]}>{capitalise(item)}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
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
            </Animated.View>
          ) : null}

          {identified && measuring ? (
            <Text style={[type.small, styles.gutter, styles.checking]}>Checking the colour…</Text>
          ) : null}

          {judgement && verdict ? (
            <>
              <Animated.View
                key={`${judgement.verdict}-${category}-${swatch.name}`}
                entering={FadeInDown.duration(400)}
                accessibilityLiveRegion="polite"
                style={[styles.verdict, { backgroundColor: verdict.color }]}
              >
                <View style={styles.verdictHead}>
                  <Text numberOfLines={1} style={[type.eyebrow, styles.verdictName]}>
                    {piece.name}
                  </Text>
                  <Text style={[type.caps, styles.verdictPill]}>{verdict.line}</Text>
                </View>
                <Text style={styles.verdictTitle}>{verdict.title}</Text>
                <Text style={styles.verdictAccent}>{verdict.accent}</Text>

                <View style={styles.scores}>
                  <Score
                    label="Colour"
                    value={fit ? `${fit.score}%` : "—"}
                    tone={fit ? (fit.isMatch ? "good" : "bad") : "note"}
                    color={verdict.color}
                  />
                  <Score
                    label="Pairs"
                    value={`${judgement.goesWith.length}/${judgement.partners}`}
                    tone={
                      judgement.goesWith.length >= 2
                        ? "good"
                        : judgement.partners > 0 && judgement.goesWith.length === 0
                          ? "bad"
                          : "note"
                    }
                    color={verdict.color}
                  />
                  <Score
                    label="Repeats"
                    value={judgement.similar.length ? `${judgement.similar.length} owned` : "New"}
                    tone={judgement.similar.length ? "bad" : "good"}
                    color={verdict.color}
                  />
                </View>

                <View style={styles.reasons}>
                  {judgement.reasons.map((reason) => (
                    <View key={reason.text} style={styles.reason}>
                      <ReasonIcon tone={reason.tone} size={18} />
                      <Text style={styles.reasonText}>{reason.text}</Text>
                    </View>
                  ))}
                </View>
              </Animated.View>

              {!season ? (
                <Pressable onPress={() => router.push("/color-quiz")} accessibilityRole="button" style={styles.quiz}>
                  <Text style={[type.small, styles.quizText]}>
                    Take the colour quiz to check whether this colour suits you.
                  </Text>
                  <Ionicons name="arrow-forward" size={14} color={colors.ink} />
                </Pressable>
              ) : !fit ? (
                <Text style={[type.small, styles.gutter, styles.checking]}>
                  The colour was not checked: the service could not be reached.
                </Text>
              ) : null}

              {judgement.goesWith.length > 0 ? (
                <View style={styles.section}>
                  <RailTitle
                    plain="Wear it"
                    italic="with"
                    count={`${judgement.goesWith.length} ${judgement.goesWith.length === 1 ? "piece" : "pieces"}`}
                  />
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
                    {judgement.goesWith.slice(0, 10).map((partner) => (
                      <View key={partner.id} style={styles.pair}>
                        <View style={styles.pairFrame}>
                          <GarmentThumb item={piece} style={styles.pairThumb} silhouetteSize={32} />
                          <GarmentThumb item={partner} style={styles.pairThumb} silhouetteSize={32} />
                          <View pointerEvents="none" style={styles.plusWrap}>
                            <View style={styles.plus}>
                              <Ionicons name="add" size={14} color={colors.ink} />
                            </View>
                          </View>
                        </View>
                        <Text numberOfLines={1} style={[type.h5, styles.pairName]}>
                          {partner.name}
                        </Text>
                        <Text numberOfLines={1} style={type.small}>
                          {capitalise(partner.colorName)} · {partner.category}
                        </Text>
                      </View>
                    ))}
                  </ScrollView>
                </View>
              ) : null}

              {judgement.similar.length > 0 ? (
                <View style={styles.section}>
                  <RailTitle plain="You" italic="already own" />
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
                    {judgement.similar.map((twin) => (
                      <View key={twin.id} style={styles.twin}>
                        <View>
                          <GarmentThumb item={twin} style={styles.twinThumb} silhouetteSize={34} />
                          <Text style={[type.caps, styles.twinBadge]}>Similar</Text>
                        </View>
                        <Text numberOfLines={1} style={[type.h5, styles.pairName]}>
                          {twin.name}
                        </Text>
                      </View>
                    ))}
                  </ScrollView>
                </View>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  fill: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  gutter: { paddingHorizontal: gutter },
  ash: { color: colors.ash },
  onDark: { color: colors.paper },
  italic: { fontFamily: fonts.displayItalic },
  pressed: { opacity: 0.8 },

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: gutter,
    paddingVertical: spacing.lg,
  },
  headerTitle: { flexDirection: "row", alignItems: "center", gap: 10 },
  headerMark: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.ink,
  },
  close: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.sand,
  },

  viewfinder: { width: "100%", aspectRatio: 4 / 5, overflow: "hidden", backgroundColor: colors.ink },
  viewfinderReview: { aspectRatio: 5 / 6 },
  dimmed: { opacity: 0.7 },
  corners: { position: "absolute", top: 16, right: 16, bottom: 16, left: 16 },
  corner: { position: "absolute", width: 28, height: 28, borderColor: paperAlpha.a70 },
  topLeft: { top: 0, left: 0, borderTopWidth: 2, borderLeftWidth: 2 },
  topRight: { top: 0, right: 0, borderTopWidth: 2, borderRightWidth: 2 },
  bottomLeft: { bottom: 0, left: 0, borderBottomWidth: 2, borderLeftWidth: 2 },
  bottomRight: { bottom: 0, right: 0, borderBottomWidth: 2, borderRightWidth: 2 },

  aim: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.xxl },
  aimMark: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: paperAlpha.a25,
    alignItems: "center",
    justifyContent: "center",
  },
  aimTitle: { ...type.h4, fontSize: 22, lineHeight: 27, color: colors.paper, marginTop: spacing.xl, textAlign: "center" },
  aimBody: { marginTop: spacing.sm, color: paperAlpha.a50, textAlign: "center" },

  band: { position: "absolute", left: 0, right: 0, top: 0, height: BAND },
  caption: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xxxl,
    paddingBottom: spacing.xl,
  },
  captionText: { fontFamily: fonts.displayItalic, fontSize: 19, lineHeight: 24, color: colors.paper },
  progress: { flexDirection: "row", gap: 6, marginTop: spacing.md },
  progressBar: { flex: 1, height: 2, backgroundColor: paperAlpha.a25 },
  progressDone: { backgroundColor: colors.paper },

  retake: {
    position: "absolute",
    top: spacing.md,
    right: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: inkAlpha.a50,
  },
  reading: {
    position: "absolute",
    left: spacing.md,
    bottom: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingLeft: 6,
    paddingRight: spacing.md,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: paperAlpha.a92,
  },
  readingDot: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: inkAlpha.a15 },
  readingText: { ...type.label, fontSize: 12 },

  denied: { color: colors.ember, marginTop: spacing.md },
  intro: { paddingTop: spacing.xxl },
  headline: { ...type.h1, lineHeight: 42 },
  lede: { marginTop: spacing.lg, maxWidth: 320 },
  checks: {
    flexDirection: "row",
    marginTop: spacing.xl,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: inkAlpha.a10,
  },
  check: { flex: 1, paddingVertical: spacing.lg, paddingRight: spacing.sm },
  checkDivided: { borderLeftWidth: 1, borderLeftColor: inkAlpha.a10, paddingLeft: spacing.md },
  checkNumber: { ...type.h5, fontSize: 11, color: colors.ash },
  checkTitle: { ...type.label, fontFamily: fonts.medium, fontSize: 12.5, marginTop: 6 },
  checkBody: { ...type.small, fontSize: 10.5, lineHeight: 14, marginTop: spacing.xs },
  pickers: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.xl },
  scan: {
    flex: 1,
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: colors.ink,
  },
  gallery: {
    width: 56,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: inkAlpha.a20,
  },
  sample: { marginTop: spacing.lg, alignSelf: "center", paddingVertical: spacing.xs },
  sampleLabel: { color: colors.ash, textDecorationLine: "underline" },
  notice: { marginTop: spacing.xxl, textAlign: "center" },

  corrections: { paddingTop: spacing.xl },
  chips: { flexDirection: "row", gap: spacing.sm, paddingHorizontal: gutter, paddingTop: spacing.md },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: inkAlpha.a15 },
  chipActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipLabel: { ...type.small, color: colors.ink },
  swatchFrame: { padding: 3, borderRadius: 999, borderWidth: 1, borderColor: "transparent" },
  swatchFrameActive: { borderColor: colors.ink },
  swatch: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: inkAlpha.a15 },
  checking: { marginTop: spacing.xl, color: colors.ash },

  verdict: { marginTop: spacing.xl, marginHorizontal: gutter, padding: spacing.xl },
  verdictHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md },
  verdictName: { flex: 1, color: paperAlpha.a70 },
  verdictPill: {
    color: colors.paper,
    paddingHorizontal: 10,
    paddingVertical: spacing.xs,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: paperAlpha.a35,
  },
  verdictTitle: { ...type.h1, color: colors.paper, marginTop: spacing.md },
  verdictAccent: {
    fontFamily: fonts.displayItalic,
    fontSize: 14,
    lineHeight: 19,
    color: paperAlpha.a70,
    marginTop: spacing.sm,
  },
  scores: { flexDirection: "row", gap: 1, marginTop: spacing.xl, backgroundColor: paperAlpha.a15 },
  score: { flex: 1, paddingHorizontal: spacing.sm, paddingVertical: spacing.md },
  scoreHead: { flexDirection: "row", alignItems: "center", gap: 5 },
  scoreLabel: { ...type.caps, fontSize: 9, letterSpacing: 1.2, color: paperAlpha.a70 },
  scoreValue: { fontFamily: fonts.display, fontSize: 20, lineHeight: 24, color: colors.paper, marginTop: spacing.sm },
  reasons: { marginTop: spacing.xl, gap: 10 },
  reason: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  reasonIcon: { alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: paperAlpha.a40 },
  reasonText: { ...type.body, flex: 1, fontSize: 12.5, color: colors.paper },

  quiz: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    marginTop: spacing.md,
    marginHorizontal: gutter,
    padding: spacing.lg,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: inkAlpha.a20,
  },
  quizText: { flex: 1, color: colors.ink },

  section: { marginTop: spacing.xxxl - spacing.sm },
  railHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", paddingHorizontal: gutter },
  railTitle: { ...type.h3, fontSize: 24 },
  rail: { flexDirection: "row", gap: spacing.md, paddingHorizontal: gutter, paddingTop: spacing.lg },
  pair: { width: 168 },
  pairFrame: {
    flexDirection: "row",
    gap: spacing.xs,
    padding: spacing.xs,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: inkAlpha.a8,
  },
  pairThumb: { flex: 1, aspectRatio: 3 / 4 },
  plusWrap: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center" },
  plus: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: inkAlpha.a10,
  },
  pairName: { marginTop: spacing.sm },
  twin: { width: 110 },
  twinThumb: { width: 110, height: 147 },
  twinBadge: {
    position: "absolute",
    top: 0,
    left: 0,
    color: colors.paper,
    backgroundColor: colors.ember,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },

  actions: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingHorizontal: gutter,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: inkAlpha.a8,
    backgroundColor: paperAlpha.a95,
  },
  action: { flex: 1, height: 54, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm },
  actionPrimary: { backgroundColor: colors.ink },
  actionPlain: { borderWidth: 1, borderColor: inkAlpha.a20 },
  actionDone: { backgroundColor: colors.forest },
});
