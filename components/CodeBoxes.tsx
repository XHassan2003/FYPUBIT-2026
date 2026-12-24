import { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { auth, fonts, spacing } from "@/constants/theme";

const LENGTH = 6;

/**
 * The emailed code as six boxes. One real field lies invisibly over them, so
 * typing, pasting and the keyboard's one-time-code suggestion all just work.
 */
export function CodeBoxes({
  value,
  onChange,
  onSubmit,
}: {
  value: string;
  onChange: (code: string) => void;
  onSubmit: () => void;
}) {
  const [focused, setFocused] = useState(false);

  return (
    <View>
      <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {Array.from({ length: LENGTH }, (_, i) => (
          <View key={i} style={[styles.box, focused && i === Math.min(value.length, LENGTH - 1) && styles.boxActive]}>
            <Text style={styles.digit}>{value[i] ?? ""}</Text>
          </View>
        ))}
      </View>
      <TextInput
        value={value}
        onChangeText={(text) => onChange(text.replace(/\D/g, "").slice(0, LENGTH))}
        onSubmitEditing={onSubmit}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityLabel="Verification code"
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        returnKeyType="go"
        autoFocus
        caretHidden
        selectionColor="transparent"
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: spacing.sm },
  box: {
    flex: 1,
    height: 58,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: auth.radius,
    borderWidth: 1,
    borderColor: auth.espressoA10,
    backgroundColor: auth.field,
  },
  boxActive: { borderColor: auth.clay, borderWidth: 2 },
  digit: { fontFamily: fonts.display, fontSize: 24, lineHeight: 30, color: auth.espresso },
  input: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, color: "transparent", fontSize: 1 },
});
