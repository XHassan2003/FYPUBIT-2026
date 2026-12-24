import { StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import { colors, dna, fonts } from "@/constants/theme";
import { ColorSeason } from "@/data/colorSeasons";

/** "94% you", with the wearer's own glow as its dot. */
export function MatchBadge({ score, season, style }: { score: number; season: ColorSeason; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.badge, style]} accessibilityLabel={`${score}% your colours`}>
      <View style={[styles.dot, { backgroundColor: season.pops[0].hex }]} />
      <Text style={styles.label}>{score}% you</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: dna.pill,
    backgroundColor: colors.card,
  },
  dot: { width: 9, height: 9, borderRadius: 5 },
  label: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 14, color: colors.ink },
});
