import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, inkAlpha, spacing, type } from "@/constants/theme";
import type { Brand } from "@/data/brands";

/** A shop as its own logo in a square, every shop the same size. */
export function BrandTile({ brand, onPress }: { brand: Brand; onPress: () => void }) {
  // The logo comes from the brand's site, so it can fail where the rest of the
  // app does not. Its name stands in.
  const [missing, setMissing] = useState(false);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open ${brand.name}`}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      <View style={styles.square}>
        {missing ? (
          <Text style={type.h3}>{brand.name}</Text>
        ) : (
          <Image
            source={brand.logo}
            style={[styles.logo, brand.logoScale ? { transform: [{ scale: brand.logoScale }] } : null]}
            contentFit="contain"
            transition={200}
            onError={() => setMissing(true)}
          />
        )}
      </View>
      <Text numberOfLines={1} style={[type.h4, styles.name]}>
        {brand.name}
      </Text>
      <Text numberOfLines={1} style={type.small}>
        {brand.blurb}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.7 },
  // White rather than the app's paper: it is what these logos are drawn for,
  // and one of them carries its own white ground.
  square: {
    width: "100%",
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: inkAlpha.a10,
    backgroundColor: colors.card,
  },
  logo: { width: "68%", height: "44%" },
  name: { marginTop: spacing.md },
});
