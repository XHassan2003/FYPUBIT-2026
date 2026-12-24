import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleProp, StyleSheet, ViewStyle } from "react-native";
import { auth } from "@/constants/theme";

/** The round back button on the sign-in and create account screens. */
export function BackButton({ onPress, style }: { onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} style={[styles.back, style]}>
      <Ionicons name="chevron-back" size={20} color={auth.espresso} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  back: {
    width: 40,
    height: 40,
    borderRadius: auth.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: auth.field,
  },
});
