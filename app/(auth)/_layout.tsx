import { Stack } from "expo-router";
import { colors } from "@/constants/theme";

// Welcome sits at the bottom of this stack, so going back from either form
// lands there.
export const unstable_settings = {
  anchor: "welcome",
};

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.paper },
      }}
    >
      <Stack.Screen name="welcome" />
      <Stack.Screen name="onboarding" options={{ animation: "fade" }} />
      <Stack.Screen name="sign-in" />
      <Stack.Screen name="sign-up" />
      <Stack.Screen name="reset-password" />
    </Stack>
  );
}
