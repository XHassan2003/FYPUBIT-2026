import { useAuth, useUser } from "@clerk/expo";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { Button } from "@/components/Button";
import { Chip } from "@/components/Chip";
import { GarmentThumb } from "@/components/GarmentThumb";
import { Screen } from "@/components/Screen";
import { SectionHeader } from "@/components/SectionHeader";
import { Toggle } from "@/components/Toggle";
import { colors, fonts, gradients, gutter, inkAlpha, paperAlpha, spacing, type } from "@/constants/theme";
import { COLOR_SEASONS } from "@/data/colorSeasons";
import { isOwned } from "@/data/wardrobe";
import { useDisplayName } from "@/hooks/useDisplayName";
import { useWardrobe } from "@/store/useWardrobe";

const COVER = require("@/assets/images/editorial/profile-cover.jpg");

const PREFERENCES: { key: "includeAccessories"; label: string; hint: string }[] = [
  {
    key: "includeAccessories",
    label: "Include accessories",
    hint: "Finish suggested looks with jewellery and bags",
  },
];

const STYLE_TAGS = [
  "Minimal",
  "Tailored",
  "Classic",
  "Relaxed",
  "Streetwear",
  "Traditional",
  "Sporty",
  "Monochrome",
  "Warm neutrals",
  "Bold colour",
];

// The swatches down the side of the "not analysed yet" card.
const TEASER_COLOURS = [colors.gold, colors.sage, colors.plum, colors.forest, colors.sand];

export default function ProfileScreen() {
  const profile = useWardrobe((state) => state.profile);
  const items = useWardrobe((state) => state.items);
  const outfits = useWardrobe((state) => state.outfits);
  const togglePreference = useWardrobe((state) => state.togglePreference);
  const setAvatarUri = useWardrobe((state) => state.setAvatarUri);
  const updateProfile = useWardrobe((state) => state.updateProfile);

  const { signOut } = useAuth();
  const { user } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress;
  const displayName = useDisplayName();

  const season = profile.colorSeason ? COLOR_SEASONS[profile.colorSeason] : undefined;
  const loved = items.filter((item) => item.favorite);

  // Only a portrait the user chose themselves fills the cover. The account's own
  // picture (a Google avatar, say) is a few hundred pixels across, which is
  // fine in a small circle and soft across a full-width cover.
  const portrait = profile.avatarUri;

  // Confirmed because the wardrobe lives on this device: signing out does not
  // delete it, but the next person to sign in will not see it either.
  const handleSignOut = () => {
    Alert.alert("Sign out?", "You will need to sign in again to reach your wardrobe.", [
      { text: "Stay signed in", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: () => signOut() },
    ]);
  };

  // `allowsEditing` opens the system's own crop screen — drag to reposition,
  // pinch to zoom — which is what people know from every social app. The 3:4
  // ratio matches the cover (Android honours it; iOS always crops a square,
  // which the cover then centres).
  const pickPortrait = async (source: "camera" | "library") => {
    const permission =
      source === "camera"
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        "Permission needed",
        source === "camera" ? "Atelier needs camera access to take your photo." : "Atelier needs access to your photos."
      );
      return;
    }
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.85,
    };
    const result =
      source === "camera"
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    if (!result.canceled) setAvatarUri(result.assets[0].uri);
  };

  const changeCover = () =>
    Alert.alert("Cover photo", undefined, [
      { text: "Take a photo", onPress: () => pickPortrait("camera") },
      { text: "Choose from library", onPress: () => pickPortrait("library") },
      ...(portrait
        ? [{ text: "Remove photo", style: "destructive" as const, onPress: () => setAvatarUri(undefined) }]
        : []),
      { text: "Cancel", style: "cancel" as const },
    ]);

  // A tag saved by another version of the app stays listed, so it can be removed.
  const tagChoices = [...new Set([...STYLE_TAGS, ...profile.styleTags])];
  const toggleTag = (tag: string) =>
    updateProfile({
      styleTags: profile.styleTags.includes(tag)
        ? profile.styleTags.filter((other) => other !== tag)
        : [...profile.styleTags, tag],
    });

  const stats = [
    { label: "Pieces", value: items.filter(isOwned).length, to: "/wardrobe" as const },
    { label: "Looks", value: outfits.length, to: "/saved-looks" as const },
    { label: "Loved", value: loved.length, to: "/wardrobe" as const },
  ];

  const measurements = [
    { label: "Height", value: profile.measurements.height },
    { label: "Chest", value: profile.measurements.chest },
    { label: "Waist", value: profile.measurements.waist },
    { label: "Hips", value: profile.measurements.hips },
    { label: "Shoe", value: profile.measurements.shoeSize },
  ];

  return (
    <Screen>
      {/* The cover: your portrait, full bleed, with the controls floated over it. */}
      <View style={styles.cover}>
        <Animated.View entering={FadeIn.duration(700)} style={StyleSheet.absoluteFill}>
          <Image
            source={portrait ? { uri: portrait } : COVER}
            style={styles.coverImage}
            contentFit="cover"
            contentPosition="top"
            transition={500}
          />
        </Animated.View>
        <LinearGradient colors={gradients.topShade} style={styles.coverTopScrim} pointerEvents="none" />
        <LinearGradient
          colors={["transparent", inkAlpha.a80, colors.ink]}
          locations={[0, 0.5, 1]}
          style={styles.coverBottomScrim}
          pointerEvents="none"
        />

        <View style={styles.masthead}>
          <Pressable
            onPress={changeCover}
            accessibilityRole="button"
            accessibilityLabel="Change cover photo"
            hitSlop={6}
            style={({ pressed }) => [styles.glassButton, pressed && styles.glassPressed]}
          >
            <Ionicons name="camera-outline" size={18} color={colors.paper} />
          </Pressable>
        </View>

        <Animated.View entering={FadeInDown.duration(600).delay(150)} style={styles.coverFoot}>
          <Text style={[type.eyebrow, styles.onCoverDim]}>The wardrobe of</Text>
          <Text style={styles.coverName} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.6}>
            {displayName}
          </Text>
          <Text style={styles.coverLine}>
            {season ? `A ${season.name} palette` : "Palette yet to be read"}
            {profile.styleTags.length ? ` — ${profile.styleTags.slice(0, 2).join(", ").toLowerCase()}.` : "."}
          </Text>
        </Animated.View>
      </View>

      {/* Figures, set like a masthead's contents line. */}
      <View style={styles.stats} accessibilityLabel="Your numbers">
        {stats.map(({ label, value, to }, index) => (
          <Pressable
            key={label}
            onPress={() =>
              label === "Loved"
                ? router.push({ pathname: "/wardrobe", params: { favourites: String(Date.now()) } })
                : router.push(to)
            }
            accessibilityRole="button"
            accessibilityLabel={`${value} ${label}`}
            style={({ pressed }) => [styles.stat, index > 0 && styles.statDivided, pressed && styles.statPressed]}
          >
            <Text style={styles.statValue}>{value}</Text>
            <Text style={[type.tab, styles.statLabel]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      {/* Most loved: the pieces that make the wardrobe yours. */}
      <View style={styles.sectionWide}>
        <View style={styles.padded}>
          <SectionHeader title="Most loved" action="Wardrobe" onAction={() => router.push("/wardrobe")} />
        </View>
        {loved.length === 0 ? (
          <View style={styles.lovedEmpty}>
            <Ionicons name="heart-outline" size={18} color={colors.ash} />
            <Text style={[type.small, styles.lovedEmptyText]}>
              Heart pieces in your wardrobe and they will be kept here, front and centre.
            </Text>
          </View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.lovedRail}
            style={styles.lovedScroll}
          >
            {loved.map((item, index) => (
              <Animated.View
                key={item.id}
                entering={FadeInDown.duration(400).delay(Math.min(index, 6) * 40)}
                style={styles.lovedItem}
              >
                <View>
                  <GarmentThumb item={item} style={styles.lovedThumb} silhouetteSize={52} />
                  <Text style={styles.lovedNumber}>{String(index + 1).padStart(2, "0")}</Text>
                </View>
                <Text style={styles.lovedBrand} numberOfLines={1}>
                  {item.brand ?? item.category}
                </Text>
                <Text style={styles.lovedName} numberOfLines={1}>
                  {item.name}
                </Text>
              </Animated.View>
            ))}
          </ScrollView>
        )}
      </View>

      {/* Colour DNA as a swatch book. */}
      <View style={styles.section}>
        <SectionHeader
          title="Colour DNA"
          action={season ? "Retake" : undefined}
          onAction={() => router.push("/color-quiz")}
        />
        {season ? (
          <Animated.View entering={FadeInDown.duration(500)} style={styles.dnaCard}>
            <View style={styles.dnaHead}>
              <View style={styles.dnaHeadLeft}>
                <Text style={[type.eyebrow, styles.onDarkDim]}>Your season</Text>
                <Text style={styles.dnaSeason}>{season.name}</Text>
              </View>
              <Text style={styles.dnaTagline}>{season.tagline}</Text>
            </View>
            <View style={styles.dnaPalette}>
              {season.palette.map((hex) => (
                <View key={hex} style={[styles.dnaSwatch, { backgroundColor: hex }]}>
                  <Text style={styles.dnaHex}>{hex.replace("#", "")}</Text>
                </View>
              ))}
            </View>
          </Animated.View>
        ) : (
          <Pressable
            onPress={() => router.push("/color-quiz")}
            accessibilityRole="button"
            style={({ pressed }) => [styles.dnaPrompt, pressed && styles.pressed]}
          >
            <View style={styles.dnaPromptCopy}>
              <Text style={[type.eyebrow, styles.onDarkDim]}>Not analysed yet</Text>
              <Text style={styles.dnaPromptTitle}>Find the colours</Text>
              <Text style={[styles.dnaPromptTitle, styles.italic]}>made for you.</Text>
              <View style={styles.dnaPromptCta}>
                <Text style={[type.caps, styles.onDark]}>Take the quiz · 4 questions</Text>
                <Ionicons name="arrow-forward" size={13} color={colors.paper} />
              </View>
            </View>
            <View style={styles.dnaTeaser} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {TEASER_COLOURS.map((hex) => (
                <View key={hex} style={[styles.dnaTeaserStripe, { backgroundColor: hex }]} />
              ))}
            </View>
          </Pressable>
        )}
      </View>

      <View style={styles.section}>
        <SectionHeader title="Style signature" />
        <Text style={[type.small, styles.signatureIntro]}>
          Choose the words that describe you. Your stylist leans on them for every suggestion.
        </Text>
        <View style={styles.tagRow}>
          {tagChoices.map((tag) => (
            <Chip key={tag} label={tag} selected={profile.styleTags.includes(tag)} onPress={() => toggleTag(tag)} />
          ))}
        </View>
      </View>

      {/* The fit card, read like a tailor's ticket. */}
      <View style={styles.section}>
        <SectionHeader title="Fit card" action="Edit" onAction={() => router.push("/measurements")} />
        <View style={styles.fitCard}>
          {measurements.map(({ label, value }, index) => (
            <View key={label} style={[styles.fitCell, index > 0 && styles.fitCellDivided]}>
              <Text style={styles.fitLabel}>{label}</Text>
              <Text style={[styles.fitValue, !value && styles.ash]} numberOfLines={1}>
                {value || "—"}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <Pressable
          onPress={() => router.push("/saved-looks")}
          accessibilityRole="button"
          style={({ pressed }) => [styles.savedRow, pressed && styles.pressed]}
        >
          <View style={styles.savedText}>
            <Text style={styles.savedTitle}>Saved looks</Text>
            <Text style={[type.small, styles.savedHint]}>
              {outfits.length === 0
                ? "Your archive is empty — build your first look."
                : `${outfits.length} look${outfits.length === 1 ? "" : "s"} in your archive`}
            </Text>
          </View>
          <Ionicons name="arrow-up-outline" size={18} color={colors.ink} style={styles.savedArrow} />
        </Pressable>
      </View>

      <View style={styles.section}>
        <SectionHeader title="Preferences" />
        <View style={styles.list}>
          {PREFERENCES.map(({ key, label, hint }) => (
            <View key={key} style={styles.preferenceRow}>
              <View style={styles.preferenceText}>
                <Text style={type.label}>{label}</Text>
                <Text style={[type.small, styles.preferenceHint]}>{hint}</Text>
              </View>
              <Toggle checked={profile.preferences[key]} onChange={() => togglePreference(key)} label={label} />
            </View>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <SectionHeader title="Account" />
        {email ? (
          <View style={styles.accountRow}>
            <Text style={type.body}>Signed in as</Text>
            <Text style={[type.h5, styles.accountEmail]} numberOfLines={1}>
              {email}
            </Text>
          </View>
        ) : null}
        <View style={styles.signOut}>
          <Button label="Sign out" variant="secondary" onPress={handleSignOut} />
        </View>
      </View>

      <Text style={[type.footnote, styles.footnote]}>Atelier — your wardrobe, considered.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  ash: { color: colors.ash },
  italic: { fontFamily: fonts.displayItalic },
  pressed: { opacity: 0.85 },
  onDark: { color: colors.paper },
  onDarkDim: { color: paperAlpha.a60 },
  onCoverDim: { color: paperAlpha.a70 },

  cover: { height: 520, width: "100%", overflow: "hidden", backgroundColor: colors.ink },
  coverImage: { width: "100%", height: "100%" },
  coverTopScrim: { position: "absolute", left: 0, right: 0, top: 0, height: 144 },
  coverBottomScrim: { position: "absolute", left: 0, right: 0, bottom: 0, height: "62%" },

  masthead: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    paddingHorizontal: gutter,
    paddingTop: spacing.lg,
  },
  // Glass, without a blur library: a see-through dark fill and a hairline edge
  // read as frosted over any photograph, light or dark.
  glassButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: paperAlpha.a40,
    backgroundColor: inkAlpha.a35,
  },
  glassPressed: { backgroundColor: inkAlpha.a70 },

  coverFoot: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: gutter, paddingBottom: spacing.xl },
  coverName: { marginTop: spacing.md, fontFamily: fonts.display, fontSize: 60, lineHeight: 58, color: colors.paper },
  coverLine: {
    marginTop: spacing.md,
    fontFamily: fonts.displayItalic,
    fontSize: 17,
    lineHeight: 24,
    color: paperAlpha.a85,
  },

  stats: { flexDirection: "row", backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: inkAlpha.a10 },
  stat: { flex: 1, alignItems: "center", paddingVertical: 20 },
  statDivided: { borderLeftWidth: 1, borderLeftColor: inkAlpha.a10 },
  statPressed: { backgroundColor: colors.sand },
  statValue: { fontFamily: fonts.display, fontSize: 34, lineHeight: 36, color: colors.ink },
  statLabel: { marginTop: spacing.sm, color: colors.smoke },

  section: { marginTop: spacing.xxxl, paddingHorizontal: gutter },
  sectionWide: { marginTop: spacing.xxxl },
  padded: { paddingHorizontal: gutter },

  lovedEmpty: {
    marginHorizontal: gutter,
    marginTop: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: inkAlpha.a20,
    paddingHorizontal: 20,
    paddingVertical: spacing.xl,
  },
  lovedEmptyText: { flex: 1 },
  lovedScroll: { marginTop: spacing.lg },
  lovedRail: { gap: spacing.md, paddingHorizontal: gutter, paddingBottom: 4 },
  lovedItem: { width: 132 },
  lovedThumb: { width: 132, height: 172 },
  // A soft shadow, because it sits on whatever the piece looks like, pale or not.
  lovedNumber: {
    position: "absolute",
    left: 8,
    top: 8,
    fontFamily: fonts.display,
    fontSize: 13,
    color: colors.paper,
    textShadowColor: inkAlpha.a70,
    textShadowRadius: 4,
    textShadowOffset: { width: 0, height: 1 },
  },
  lovedBrand: {
    marginTop: spacing.sm,
    fontFamily: fonts.medium,
    fontSize: 9,
    lineHeight: 12,
    letterSpacing: 1.6,
    textTransform: "uppercase",
    color: colors.ash,
  },
  lovedName: { marginTop: 2, fontFamily: fonts.display, fontSize: 14, lineHeight: 18, color: colors.ink },

  dnaCard: { marginTop: spacing.xl, backgroundColor: colors.ink, padding: 20 },
  dnaHead: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: spacing.lg },
  dnaHeadLeft: { flexShrink: 1 },
  dnaSeason: { marginTop: spacing.sm, fontFamily: fonts.display, fontSize: 34, lineHeight: 36, color: colors.paper },
  dnaTagline: {
    maxWidth: 150,
    textAlign: "right",
    fontFamily: fonts.displayItalic,
    fontSize: 12,
    lineHeight: 16,
    color: paperAlpha.a70,
  },
  dnaPalette: { flexDirection: "row", gap: 6, height: 112, marginTop: spacing.xl },
  dnaSwatch: { flex: 1, justifyContent: "flex-end" },
  dnaHex: {
    paddingVertical: 4,
    textAlign: "center",
    fontFamily: fonts.medium,
    fontSize: 7.5,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: paperAlpha.a92,
    backgroundColor: inkAlpha.a40,
  },

  dnaPrompt: { marginTop: spacing.xl, flexDirection: "row", backgroundColor: colors.ink, overflow: "hidden" },
  dnaPromptCopy: { flex: 1, paddingHorizontal: 20, paddingVertical: spacing.xl },
  dnaPromptTitle: { marginTop: spacing.sm, fontFamily: fonts.display, fontSize: 24, lineHeight: 27, color: colors.paper },
  dnaPromptCta: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.lg },
  dnaTeaser: { width: 64 },
  dnaTeaserStripe: { flex: 1 },

  signatureIntro: { marginTop: spacing.lg },
  tagRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.lg },

  fitCard: {
    marginTop: 20,
    flexDirection: "row",
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: inkAlpha.a10,
  },
  fitCell: { flex: 1, alignItems: "center", paddingVertical: spacing.lg },
  fitCellDivided: { borderLeftWidth: 1, borderLeftColor: inkAlpha.a10 },
  fitLabel: {
    fontFamily: fonts.medium,
    fontSize: 9,
    lineHeight: 12,
    letterSpacing: 1.4,
    textTransform: "uppercase",
    color: colors.ash,
  },
  fitValue: { marginTop: spacing.sm, paddingHorizontal: 4, fontFamily: fonts.display, fontSize: 17, lineHeight: 22, color: colors.ink },

  savedRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: inkAlpha.a10,
    paddingVertical: spacing.lg,
  },
  savedText: { flex: 1 },
  savedTitle: { fontFamily: fonts.display, fontSize: 22, lineHeight: 28, color: colors.ink },
  savedHint: { marginTop: 4 },
  // "arrow-up" turned to point up and to the right, which Ionicons has no glyph for.
  savedArrow: { transform: [{ rotate: "45deg" }] },

  list: { marginTop: spacing.md },
  preferenceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: inkAlpha.a8,
    paddingVertical: spacing.lg,
  },
  preferenceText: { flex: 1 },
  preferenceHint: { marginTop: spacing.xs },

  accountRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: inkAlpha.a8,
    paddingVertical: 14,
    marginTop: spacing.md,
  },
  accountEmail: { flexShrink: 1, fontSize: 15, lineHeight: 20 },
  signOut: { marginTop: spacing.xl },

  footnote: { marginTop: spacing.xxxl, textAlign: "center", paddingHorizontal: gutter },
});
