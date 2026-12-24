import { useState } from "react";
import { StyleProp, Text, TextStyle, View } from "react-native";

/** Roughly how wide a letter of the display face is, against its size. */
const LETTER = 0.54;

/**
 * A line with someone's name in it. Long names shrink to stay on one line rather
 * than breaking in the middle of a word.
 */
export function FitName({ children, size, style }: { children: string; size: number; style?: StyleProp<TextStyle> }) {
  const [width, setWidth] = useState(0);
  const fitted = width ? Math.max(size * 0.4, Math.min(size, width / (children.length * LETTER))) : size;

  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <Text style={[style, { fontSize: fitted, lineHeight: fitted * 1.2 }]} numberOfLines={1} adjustsFontSizeToFit>
        {children}
      </Text>
    </View>
  );
}
