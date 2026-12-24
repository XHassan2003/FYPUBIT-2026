import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import { Aura } from "@/components/Aura";
import { colors, dna, fonts, spacing, type } from "@/constants/theme";
import { COLOR_QUIZ, COLOR_SEASONS } from "@/data/colorSeasons";
import { isLight } from "@/data/harmony";
import { useWardrobe } from "@/store/useWardrobe";

/** The way into Colour DNA: your type once you have one, an invitation until then. */
export function DnaCard({ style }: { style?: StyleProp<ViewStyle> }) {
  const seasonId = useWardrobe((state) => state.profile.colorSeason);
  const season = seasonId ? COLOR_SEASONS[seasonId] : undefined;
  const aura = season?.aura ?? dna.teaser;
  const ink = { color: isLight(aura[0]) ? colors.ink : colors.paper };

  return (
    <Pressable
      onPress={() => router.push(season ? "/color-dna" : "/color-quiz")}
      accessibilityRole="button"
      accessibilityLabel={season ? `Colour DNA: ${season.vibe}, ${season.name}` : "Take the Colour DNA quiz"}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Aura colors={aura} style={[styles.card, style]}>
        <Text style={[type.eyebrow, ink]}>{season ? `Colour DNA · ${season.name}` : "Colour DNA"}</Text>

        <View>
          {season ? (
            <>
              <Text style={[styles.title, ink]} numberOfLines={1} adjustsFontSizeToFit>
                {season.vibe}
              </Text>
              <Text style={[styles.tagline, ink]}>{season.tagline}</Text>
            </>
          ) : (
            <>
              <Text style={[styles.title, ink]}>What&apos;s your</Text>
              <Text style={[styles.title, styles.italic, ink]}>colour vibe?</Text>
            </>
          )}

          <View style={styles.foot}>
            {season ? (
              <View style={styles.dots}>
                {season.pops.slice(0, 6).map(({ hex }) => (
                  <View key={hex} style={[styles.dot, { backgroundColor: hex }]} />
                ))}
              </View>
            ) : (
              <Text style={[styles.tagline, ink]}>{COLOR_QUIZ.length} taps. One selfie, if you like.</Text>
            )}
            <View style={styles.go}>
              <Ionicons name="arrow-forward" size={18} color={colors.ink} />
            </View>
          </View>
        </View>
      </Aura>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.92 },
  card: { height: 280, borderRadius: dna.radius, padding: spacing.xl, justifyContent: "space-between" },
  title: { fontFamily: fonts.display, fontSize: 42, lineHeight: 47 },
  italic: { fontFamily: fonts.displayItalic },
  tagline: { marginTop: 4, fontFamily: fonts.regular, fontSize: 14, lineHeight: 19 },
  foot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: spacing.lg },
  dots: { flexDirection: "row", paddingLeft: 8 },
  dot: { width: 34, height: 34, borderRadius: 17, marginLeft: -8, borderWidth: 2, borderColor: colors.card },
  go: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.card },
});
