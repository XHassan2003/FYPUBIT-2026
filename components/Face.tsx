import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { colors } from "@/constants/theme";
import { isLight } from "@/data/harmony";
import { useSelfie } from "@/store/useSelfie";

const FALLBACK_TONE = "#B27A50";

/** Whoever is having colours held up to them: their selfie, or their skin tone without one. */
export function Face({ size }: { size: number }) {
  const uri = useSelfie((state) => state.uri);
  const tone = useSelfie((state) => state.tone) ?? FALLBACK_TONE;
  const round = { width: size, height: size, borderRadius: size / 2 };

  return uri ? (
    <Image source={{ uri }} style={[styles.ring, round]} contentFit="cover" accessibilityLabel="Your selfie" />
  ) : (
    <View style={[styles.ring, round, { backgroundColor: tone }]}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100">
        <Path
          d="M28 46 q7 7 14 0 M58 46 q7 7 14 0 M36 64 q14 13 28 0"
          stroke={isLight(tone) ? colors.ink : colors.paper}
          strokeWidth={3}
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { borderWidth: 3, borderColor: colors.card, overflow: "hidden" },
});
