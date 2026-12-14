import { useAuth } from "@clerk/expo";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { File, UploadType } from "expo-file-system";
import { useEffect, useRef } from "react";
import { API_BASE_URL, IMAGE_UPLOAD_TIMEOUT_MS, WARDROBE_SYNC_TIMEOUT_MS } from "@/constants/api";
import { DEFAULT_PROFILE, useWardrobe, WardrobeBlob, WardrobeItem, withoutPlaceholders } from "./useWardrobe";
import { mergeWardrobe, same, withoutNulls } from "./wardrobeMerge";

/**
 * How long a run of store mutations (adding a few items, toggling several
 * favourites) is allowed to settle before it becomes one sync rather than
 * one per change.
 */
const SYNC_DEBOUNCE_MS = 2500;

type PullOutcome =
  | { status: "found"; blob: WardrobeBlob }
  | { status: "not-found" }
  | { status: "unreachable" };

/**
 * Ask the service for this account's synced wardrobe.
 *
 * "not-found" and "unreachable" are kept apart on purpose: only a genuine
 * 404 means "this account has no server record." After a network failure
 * nothing may be pushed, because a push replaces the whole record and this
 * device does not know what is in it.
 */
export async function pullWardrobe(token: string): Promise<PullOutcome> {
  if (!API_BASE_URL) return { status: "unreachable" };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), WARDROBE_SYNC_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_BASE_URL}/wardrobe`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    });

    if (response.status === 404) return { status: "not-found" };
    if (!response.ok) throw new Error(`Wardrobe pull responded ${response.status}`);

    const data = await response.json();
    if (!data || !Array.isArray(data.items) || !Array.isArray(data.outfits) || !data.profile) {
      throw new Error("Wardrobe pull returned an unexpected shape");
    }

    return { status: "found", blob: data as WardrobeBlob };
  } catch (error) {
    console.warn("[stylist] wardrobe pull failed, staying on local storage:", error);
    return { status: "unreachable" };
  } finally {
    clearTimeout(timeout);
  }
}

/** Replace the account's server record with `blob`, in full. */
export async function pushWardrobe(token: string, blob: WardrobeBlob): Promise<boolean> {
  if (!API_BASE_URL) return false;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), WARDROBE_SYNC_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_BASE_URL}/wardrobe`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(blob),
      signal: controller.signal,
    });

    if (!response.ok) throw new Error(`Wardrobe push responded ${response.status}`);
    return true;
  } catch (error) {
    console.warn("[stylist] wardrobe push failed, will retry on the next sync:", error);
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Upload one photo and return where it now lives, or null if that failed.
 *
 * Goes through expo-file-system's `File.upload()` rather than a hand-built
 * `fetch` + `FormData` request. The obvious approach —
 * `form.append("file", { uri, name, type })`, the classic RN file-descriptor
 * shape — throws "Unsupported FormDataPart implementation" on this RN
 * version's networking stack; `File.upload()` is Expo's own, version-safe
 * replacement for exactly this, and does not touch FormData at all.
 */
async function uploadImage(token: string, localUri: string): Promise<string | null> {
  if (!API_BASE_URL) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), IMAGE_UPLOAD_TIMEOUT_MS);

  try {
    const file = new File(localUri);
    const mimeType = file.name.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg";

    const result = await file.upload(`${API_BASE_URL}/wardrobe/images`, {
      httpMethod: "POST",
      uploadType: UploadType.MULTIPART,
      fieldName: "file",
      mimeType,
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    });

    if (result.status < 200 || result.status >= 300) {
      throw new Error(`Image upload responded ${result.status}`);
    }

    const data = JSON.parse(result.body);
    return typeof data?.url === "string" ? data.url : null;
  } catch (error) {
    console.warn("[stylist] photo upload failed, will retry on the next sync:", error);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Upload any garment photo that has never left the device, and rewrite the
 * item to point at the result. Only `file://` values are touched.
 */
export async function backfillImages(
  token: string,
  items: WardrobeItem[]
): Promise<{ items: WardrobeItem[]; changed: boolean }> {
  let changed = false;
  const next: WardrobeItem[] = [];

  // One at a time, deliberately. Unlike the JSON sync, an upload leaves the
  // LAN and competes for the device's real internet uplink — firing several
  // at once (this ran against 6 photos in testing) can starve every one of
  // them past its own timeout instead of a few succeeding cleanly. This is a
  // background backfill, not something blocking a screen, so trading
  // wall-clock time for reliability is the right side of that trade.
  for (const item of items) {
    if (!item.image?.startsWith("file://")) {
      next.push(item);
      continue;
    }

    const url = await uploadImage(token, item.image);
    if (!url) {
      next.push(item);
      continue;
    }

    changed = true;
    next.push({ ...item, image: url });
  }

  return { items: next, changed };
}

function snapshot(): WardrobeBlob {
  const { items, outfits, profile } = useWardrobe.getState();
  return { items, outfits, profile };
}

const stashKey = (userId: string) => `stylist-wardrobe:account:${userId}`;

async function switchAccount(userId: string | null): Promise<void> {
  const { ownerId, syncBase } = useWardrobe.getState();
  if (ownerId === (userId ?? undefined)) return;

  // Put the outgoing account's wardrobe aside first, unsynced changes included.
  if (ownerId) {
    await AsyncStorage.setItem(stashKey(ownerId), JSON.stringify({ ...snapshot(), syncBase }));
  }

  const stored = userId ? await AsyncStorage.getItem(stashKey(userId)) : null;

  if (stored) {
    useWardrobe.setState({ ...JSON.parse(stored), ownerId: userId });
  } else if (!ownerId && userId) {
    // Unclaimed data: a fresh install, or one from before accounts were recorded.
    useWardrobe.setState({ ownerId: userId });
  } else {
    useWardrobe.setState({
      items: [],
      outfits: [],
      profile: DEFAULT_PROFILE,
      syncBase: undefined,
      ownerId: userId ?? undefined,
    });
  }
}

let switching: Promise<void> = Promise.resolve();

/**
 * Make the local wardrobe the one belonging to `userId` (null when signed out),
 * so one account can never see or upload another's.
 */
export function activateAccount(userId: string | null): Promise<void> {
  switching = switching
    .then(() => switchAccount(userId))
    .catch((error) => console.warn("[stylist] could not switch wardrobes:", error));
  return switching;
}

/**
 * One full round: pull, merge, upload photos, push.
 *
 * Every trigger runs all of it, so nothing is ever pushed without first seeing
 * what the server holds. The store can change (or change hands) during any
 * `await`, so the owner is re-checked after each one and results are applied to
 * the state as it is *then*, never to an earlier copy.
 */
export async function syncWardrobe(token: string, userId: string): Promise<void> {
  const stale = () => useWardrobe.getState().ownerId !== userId;
  if (stale()) return;

  const outcome = await pullWardrobe(token);
  if (outcome.status === "unreachable" || stale()) return;

  const server = outcome.status === "found" ? withoutNulls(outcome.blob) : undefined;

  // No record (a new account, or a rebuilt database) means there is nothing to
  // merge with, and local is pushed as it is.
  if (server) {
    const local = snapshot();
    const merged = mergeWardrobe(useWardrobe.getState().syncBase, local, server);
    if (!same(merged, local)) useWardrobe.setState(merged);
  }

  // A record written by an older app still carries the invented profile values.
  const { profile } = useWardrobe.getState();
  const cleared = withoutPlaceholders(profile);
  if (cleared !== profile) useWardrobe.setState({ profile: cleared });

  const { items: before } = useWardrobe.getState();
  const { items: after, changed } = await backfillImages(token, before);
  if (stale()) return;

  if (changed) {
    // Patch photo by photo: items may have been added or removed meanwhile.
    const uploaded = new Map(after.filter((item, i) => item !== before[i]).map((item) => [item.id, item.image]));
    useWardrobe.setState((state) => ({
      items: state.items.map((item) =>
        uploaded.has(item.id) && item.image?.startsWith("file://") ? { ...item, image: uploaded.get(item.id) } : item
      ),
    }));
  }

  const next = snapshot();
  if (server && same(next, server)) {
    useWardrobe.setState({ syncBase: next });
    return;
  }

  if ((await pushWardrobe(token, next)) && !stale()) useWardrobe.setState({ syncBase: next });
}

function hydrated(): Promise<void> {
  if (useWardrobe.persist.hasHydrated()) return Promise.resolve();
  return new Promise((resolve) => {
    const unsubscribe = useWardrobe.persist.onFinishHydration(() => {
      unsubscribe();
      resolve();
    });
  });
}

/**
 * Wires the local wardrobe to the signed-in account. Call once, near the
 * root of the app — see app/_layout.tsx.
 *
 * Offline-first throughout: the app works from AsyncStorage, and a sync that
 * cannot reach the service changes nothing and is retried on the next change
 * or launch.
 */
export function useWardrobeSync(): void {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();

  // Held in a ref so a new function identity from Clerk does not restart the sync.
  const getTokenRef = useRef(getToken);
  useEffect(() => {
    getTokenRef.current = getToken;
  });

  useEffect(() => {
    if (!isLoaded) return;

    const account = isSignedIn && userId ? userId : null;
    let stopped = false;
    let running = false;
    let again = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let unsubscribe: (() => void) | undefined;

    const sync = async (id: string) => {
      // A change that arrives mid-sync is remembered, not dropped.
      if (running) {
        again = true;
        return;
      }
      running = true;
      try {
        do {
          again = false;
          const token = await getTokenRef.current();
          if (!token || stopped) return;
          await syncWardrobe(token, id);
        } while (again && !stopped);
      } catch (error) {
        console.warn("[stylist] wardrobe sync failed:", error);
      } finally {
        running = false;
      }
    };

    (async () => {
      await hydrated();
      await activateAccount(account);
      if (stopped || !account) return;

      // Subscribed before the first sync, so changes made during it are seen.
      unsubscribe = useWardrobe.subscribe((state, previous) => {
        if (
          state.items === previous.items &&
          state.outfits === previous.outfits &&
          state.profile === previous.profile
        ) {
          return;
        }
        clearTimeout(timer);
        timer = setTimeout(() => sync(account), SYNC_DEBOUNCE_MS);
      });

      await sync(account);
    })();

    return () => {
      stopped = true;
      clearTimeout(timer);
      unsubscribe?.();
    };
  }, [isLoaded, isSignedIn, userId]);
}
