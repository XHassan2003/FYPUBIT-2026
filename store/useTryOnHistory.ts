import AsyncStorage from "@react-native-async-storage/async-storage";
import { Directory, File, Paths } from "expo-file-system";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/**
 * Every try-on that was made, so one that was not saved can still be found.
 *
 * The pictures stay on the phone that made them: they are photographs of a
 * person, so they are not synced.
 */

/** How many pictures are kept for one account. Older ones are deleted. */
export const HISTORY_LIMIT = 50;

export interface PastTryOn {
  id: string;
  /** The account that made it. History is never shown to anyone else. */
  owner: string;
  /** A file name, not a path: iOS can move the app's folder when it updates. */
  file: string;
  mimeType: string;
  createdAt: number;
  /** The pieces' names as text, so they survive a piece being deleted. */
  pieces: string[];
}

interface HistoryState {
  /** Newest first, for every account that has used this phone. */
  entries: PastTryOn[];
  /** Keep a copy of a new result. Never throws: the try-on has already worked. */
  add: (made: { owner: string; uri: string; mimeType: string; pieces: string[] }) => Promise<void>;
  remove: (id: string) => void;
}

const folder = () => new Directory(Paths.document, "try-on-history");

export const historyUri = (entry: PastTryOn) => new File(folder(), entry.file).uri;

function discard(entry: PastTryOn) {
  try {
    const file = new File(folder(), entry.file);
    if (file.exists) file.delete();
  } catch (err) {
    console.warn("[stylist] could not delete a past try-on:", err);
  }
}

export const useTryOnHistory = create<HistoryState>()(
  persist(
    (set, get) => ({
      entries: [],

      add: async ({ owner, uri, mimeType, pieces }) => {
        try {
          folder().create({ intermediates: true, idempotent: true });
          const source = new File(uri);
          // The result is in the cache, which the OS empties when it likes.
          await source.copy(new File(folder(), source.name));

          const made = { id: source.name, owner, file: source.name, mimeType, createdAt: Date.now(), pieces };
          const entries = [made, ...get().entries];
          const tooOld = new Set(entries.filter((entry) => entry.owner === owner).slice(HISTORY_LIMIT));
          tooOld.forEach(discard);
          set({ entries: entries.filter((entry) => !tooOld.has(entry)) });
        } catch (err) {
          console.warn("[stylist] could not keep that try-on in history:", err);
        }
      },

      remove: (id) => {
        const gone = get().entries.find((entry) => entry.id === id);
        if (!gone) return;
        discard(gone);
        set({ entries: get().entries.filter((entry) => entry.id !== id) });
      },
    }),
    {
      name: "atelier.try-on-history",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ entries: state.entries }),
    }
  )
);
