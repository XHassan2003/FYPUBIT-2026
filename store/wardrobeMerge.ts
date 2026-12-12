import type { WardrobeBlob } from "./useWardrobe";

/**
 * JSON with sorted keys and no null/undefined fields, so two copies of the same
 * thing compare equal. The service returns `"brand": null` where the app simply
 * has no `brand`.
 */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, inner) => {
    if (inner === null) return undefined;
    if (typeof inner !== "object" || Array.isArray(inner)) return inner;
    return Object.fromEntries(Object.entries(inner).sort(([a], [b]) => a.localeCompare(b)));
  });
}

export const same = (a: unknown, b: unknown) => canonical(a) === canonical(b);

/** Drop the service's explicit nulls before anything reaches the store. */
export const withoutNulls = <T>(value: T): T => JSON.parse(canonical(value)) as T;

function mergeById<T extends { id: string }>(base: T[] | undefined, local: T[], server: T[]): T[] {
  const baseById = new Map((base ?? []).map((entry) => [entry.id, entry]));
  const localById = new Map(local.map((entry) => [entry.id, entry]));
  const serverIds = new Set(server.map((entry) => entry.id));

  const pick = (id: string, remote: T | undefined) => {
    const mine = localById.get(id);
    // No shared history: keep everything, and let the server settle conflicts.
    if (!base) return remote ?? mine;
    // Untouched here since the last sync, so the server's version (including a
    // deletion) is the newer one. Otherwise this device's change wins.
    return same(mine, baseById.get(id)) ? remote : mine;
  };

  // New local entries go first, matching how addItem and saveOutfit prepend.
  return [
    ...local.filter((entry) => !serverIds.has(entry.id)).map((entry) => pick(entry.id, undefined)),
    ...server.map((entry) => pick(entry.id, entry)),
  ].filter((entry): entry is T => entry !== undefined);
}

/**
 * Three-way merge. `base` is the last version this device and the server agreed
 * on; it is what tells "added here" apart from "deleted there".
 */
export function mergeWardrobe(
  base: WardrobeBlob | undefined,
  local: WardrobeBlob,
  server: WardrobeBlob
): WardrobeBlob {
  return {
    items: mergeById(base?.items, local.items, server.items),
    outfits: mergeById(base?.outfits, local.outfits, server.outfits),
    profile: !base || same(local.profile, base.profile) ? server.profile : local.profile,
  };
}
