import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/**
 * Whether this device has been through the introduction.
 *
 * Kept apart from `useWardrobe` on purpose: that store is swapped out per
 * account, and this belongs to the phone — signing into another account should
 * not replay the introduction.
 */
interface OnboardingState {
  completed: boolean;
  complete: () => void;
}

export const useOnboarding = create<OnboardingState>()(
  persist(
    (set) => ({
      completed: false,
      complete: () => set({ completed: true }),
    }),
    {
      name: "atelier.onboarding.complete",
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
