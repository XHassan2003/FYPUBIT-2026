import { Ionicons } from "@expo/vector-icons";
import { Image, ImageContentPosition, ImageSource } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { ReactNode } from "react";
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import { colors, fonts, gradients, paperAlpha, spacing, type } from "@/constants/theme";

interface PhotoCardProps {
  image: ImageSource;
  /** Which part of the photo survives the crop. */
  focus?: ImageContentPosition;
  title: ReactNode;
  note: string;
  /** Read out in place of the words on the card. */
  label: string;
  onPress: () => void;
  /** Leaves out the arrow, where there is only room for the words. */
  compact?: boolean;
  /** Size and margins: the photo fills whatever it is given. */
  style?: StyleProp<ViewStyle>;
}

/** A photograph with a title set over its foot, the whole of it a button. */
export function PhotoCard({ image, focus = "center", title, note, label, onPress, compact, style }: PhotoCardProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.card, style, pressed && styles.pressed]}
    >
      <Image source={image} style={styles.fill} contentFit="cover" contentPosition={focus} transition={300} />
      <LinearGradient colors={gradients.captionShade} style={styles.shade} pointerEvents="none" />
      <View style={styles.foot}>
        <View style={styles.words}>
          <Text numberOfLines={2} style={styles.title}>
            {title}
          </Text>
          <Text numberOfLines={1} style={[type.small, styles.note]}>
            {note}
          </Text>
        </View>
        {compact ? null : (
          <Ionicons name="arrow-forward" size={14} color={colors.paper} style={styles.arrow} />
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { overflow: "hidden", backgroundColor: colors.ink },
  pressed: { opacity: 0.85 },
  fill: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  shade: { position: "absolute", right: 0, bottom: 0, left: 0, height: "100%" },
  foot: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-end",
    gap: spacing.sm,
    padding: 14,
  },
  words: { flex: 1, minWidth: 0 },
  title: { fontFamily: fonts.display, fontSize: 21, lineHeight: 25, color: colors.paper },
  note: { marginTop: 2, color: paperAlpha.a85 },
  arrow: { marginBottom: 3 },
});
