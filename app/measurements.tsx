import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Button } from "@/components/Button";
import { Screen } from "@/components/Screen";
import { colors, fonts, gutter, inkAlpha, spacing, type } from "@/constants/theme";
import { Measurements, useWardrobe } from "@/store/useWardrobe";

const FIELDS: { key: keyof Measurements; label: string; placeholder: string }[] = [
  { key: "height", label: "Height", placeholder: "5'8\" or 173 cm" },
  { key: "chest", label: "Chest", placeholder: "36\" or 91 cm" },
  { key: "waist", label: "Waist", placeholder: "30\" or 76 cm" },
  { key: "hips", label: "Hips", placeholder: "38\" or 97 cm" },
  { key: "shoeSize", label: "Shoe size", placeholder: "8" },
];

export default function MeasurementsScreen() {
  const updateProfile = useWardrobe((state) => state.updateProfile);
  // A working copy, so closing without saving changes nothing.
  const [values, setValues] = useState<Measurements>(() => useWardrobe.getState().profile.measurements);

  const save = () => {
    updateProfile({
      measurements: {
        height: values.height.trim(),
        chest: values.chest.trim(),
        waist: values.waist.trim(),
        hips: values.hips.trim(),
        shoeSize: values.shoeSize.trim(),
      },
    });
    router.back();
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding">
      <Screen
        variant="modal"
        header={
          <View style={styles.header}>
            <Text style={type.eyebrow}>Measurements</Text>
            <Pressable
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel="Close"
              hitSlop={8}
              style={({ pressed }) => pressed && styles.pressed}
            >
              <Ionicons name="close" size={20} color={inkAlpha.a70} />
            </Pressable>
          </View>
        }
      >
        <View style={styles.form}>
          {FIELDS.map(({ key, label, placeholder }) => (
            <View key={key}>
              <Text style={[type.eyebrow, styles.ash]}>{label}</Text>
              <TextInput
                value={values[key]}
                onChangeText={(text) => setValues((previous) => ({ ...previous, [key]: text }))}
                placeholder={placeholder}
                placeholderTextColor={colors.ash}
                accessibilityLabel={label}
                maxLength={20}
                style={styles.field}
              />
            </View>
          ))}
          <Button label="Save" onPress={save} />
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  ash: { color: colors.ash },
  pressed: { opacity: 0.6 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: gutter,
    paddingVertical: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: inkAlpha.a10,
  },
  form: { gap: spacing.xl, paddingHorizontal: gutter, paddingTop: spacing.xl },
  field: {
    borderBottomWidth: 1,
    borderBottomColor: inkAlpha.a20,
    paddingVertical: spacing.sm,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.ink,
  },
});
