import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Defs, RadialGradient, Rect, Stop, Text as SvgText } from "react-native-svg";
import { Button } from "@/components/Button";
import { Sheet } from "@/components/Sheet";
import { colors, dna, fonts, gutter, spacing, type } from "@/constants/theme";
import { ColorSeason } from "@/data/colorSeasons";
import { isLight } from "@/data/harmony";

/** Story-sized, so it fills an Instagram or WhatsApp status. */
const SIZE = { width: 1080, height: 1920 };

/** The card people post. Drawn as one SVG, because that is what can be turned into a picture. */
export function ShareDna({ season, open, onClose }: { season: ColorSeason; open: boolean; onClose: () => void }) {
  const card = useRef<Svg>(null);
  const [problem, setProblem] = useState<string>();
  const ink = isLight(season.aura[0]) ? colors.ink : colors.paper;
  const [ground, first, second] = season.aura;

  const share = async () => {
    setProblem(undefined);
    try {
      if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing is not available on this device");
      const picture = await new Promise<string>((resolve) => card.current!.toDataURL(resolve, SIZE));
      const file = new File(Paths.cache, "atelier-colour-dna.png");
      file.create({ overwrite: true });
      await file.write(picture.replace(/\s/g, ""), { encoding: "base64" });
      await Sharing.shareAsync(file.uri, { mimeType: "image/png", dialogTitle: "Share your Colour DNA" });
    } catch (error) {
      console.warn("[stylist] could not share the card:", error);
      setProblem("Could not make the picture. A screenshot works too.");
    }
  };

  return (
    <Sheet open={open} onClose={onClose} label="Share your Colour DNA">
      <View style={styles.body}>
        <View style={styles.frame}>
          <Svg ref={card} width="100%" height="100%" viewBox="0 0 360 640">
            <Defs>
              <RadialGradient id="shareFirst" cx="350" cy="430" r="230" gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor={first} stopOpacity={1} />
                <Stop offset="0.45" stopColor={first} stopOpacity={0.72} />
                <Stop offset="1" stopColor={first} stopOpacity={0} />
              </RadialGradient>
              <RadialGradient id="shareSecond" cx="270" cy="170" r="240" gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor={second} stopOpacity={1} />
                <Stop offset="0.45" stopColor={second} stopOpacity={0.72} />
                <Stop offset="1" stopColor={second} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect width="360" height="640" fill={ground} />
            <Rect width="360" height="640" fill="url(#shareSecond)" />
            <Rect width="360" height="640" fill="url(#shareFirst)" />

            <SvgText x="28" y="400" fill={ink} fontFamily={fonts.medium} fontSize="13">
              My colour vibe is
            </SvgText>
            {season.vibe.split(" ").map((word, line) => (
              <SvgText
                key={word}
                x="26"
                y={450 + line * 50}
                fill={ink}
                fontFamily={line === 0 ? fonts.display : fonts.displayItalic}
                fontSize="50"
              >
                {word}
              </SvgText>
            ))}
            <SvgText x="28" y="532" fill={ink} fontFamily={fonts.regular} fontSize="14">
              {season.tagline}
            </SvgText>
            {season.pops.slice(0, 6).map(({ hex }, index) => (
              <Circle key={hex} cx={45 + index * 36} cy="574" r="15" fill={hex} stroke={colors.card} strokeWidth="2" />
            ))}
            <SvgText x="28" y="616" fill={ink} fontFamily={fonts.medium} fontSize="11">
              {`${season.name}  ·  Atelier`}
            </SvgText>
          </Svg>
        </View>
        {problem ? <Text style={[type.small, styles.problem]}>{problem}</Text> : null}
        <Button label="Share it" onPress={share} style={styles.button} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: gutter, paddingBottom: spacing.xxxl, alignItems: "center" },
  frame: { width: 252, height: 448, borderRadius: dna.radius, overflow: "hidden", marginTop: spacing.sm },
  problem: { marginTop: spacing.md },
  button: { alignSelf: "stretch", marginTop: spacing.xl, borderRadius: dna.pill },
});
