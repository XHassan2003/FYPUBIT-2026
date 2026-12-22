import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/**
 * Where the person has dragged the floating stylist button.
 *
 * Held as fractions of the room available (0,0 is top left, 1,1 bottom right)
 * rather than in points, so "bottom left" stays bottom left on screens of
 * different heights. It belongs to the phone, not the account.
 */
export interface Spot {
  x: number;
  y: number;
}

interface StylistButtonState {
  /** Null until it is first dragged; each screen then uses its own place. */
  spot: Spot | null;
  move: (spot: Spot) => void;
}

const fraction = (value: number) => Math.min(Math.max(value, 0), 1);

export const useStylistButton = create<StylistButtonState>()(
  persist(
    (set) => ({
      spot: null,
      move: ({ x, y }) => set({ spot: { x: fraction(x), y: fraction(y) } }),
    }),
    {
      name: "atelier.stylist-button",
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
