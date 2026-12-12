import { router } from "expo-router";
import { Onboarding } from "@/components/Onboarding";

/**
 * The introduction replayed from Welcome. A first launch does not come through
 * here — Welcome shows the slides itself.
 */
export default function OnboardingScreen() {
  return <Onboarding onDone={() => router.dismissTo("/(auth)/welcome")} />;
}
