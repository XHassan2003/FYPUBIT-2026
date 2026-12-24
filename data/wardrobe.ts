/**
 * `dresses` covers anything worn as one piece from shoulder to hem — a shalwar
 * kameez, a kurta, a sari, a lehenga, a western dress. It exists because the
 * try-on model needs it: it fits one region per pass, and that region is
 * either the upper body, the lower body, or the whole torso at once. Filing a
 * kameez under `tops` would fit the upper half and leave the wearer's own
 * trousers showing through the bottom of it.
 */
export type Category = "tops" | "bottoms" | "dresses" | "outerwear" | "shoes" | "accessories";
export type Occasion = "work" | "casual" | "date night" | "workout" | "formal";

export interface WardrobeItem {
  id: string;
  name: string;
  brand?: string;
  category: Category;
  color: string; // hex, drives the silhouette fill + swatch dot
  colorName: string;
  occasions: Occasion[];
  image?: string;
  favorite?: boolean;
  /** The product's page, for a piece saved from a brand in Explore. */
  link?: string;
  /** Saved from a brand but not bought: it can be tried on, not styled with. */
  wanted?: boolean;
}

/** Styling, the chat and the shopping check work only from what is really there. */
export const isOwned = (item: WardrobeItem) => !item.wanted;

export const CATEGORIES: Category[] = [
  "tops",
  "bottoms",
  "dresses",
  "outerwear",
  "shoes",
  "accessories",
];
export const OCCASIONS: Occasion[] = ["work", "casual", "date night", "workout", "formal"];

/**
 * The categories virtual try-on can wear: clothes, shoes and an accessory.
 *
 * `BODY_SLOTS` in service/tryon.py is the same list on the other side, and
 * refuses anything missing from it before a generation is paid for. Shoes and
 * accessories need the Nano Banana engine there; the older FASHN engine cannot
 * fit them.
 *
 * Kept here rather than only in the service so the picker never offers a piece
 * the model will refuse.
 */
/** The subset of `Category` that try-on can wear. */
export type TryOnCategory = Category;

export const TRY_ON_CATEGORIES: TryOnCategory[] = CATEGORIES;

/**
 * Whether this piece can be put on a photograph of someone.
 *
 * Two conditions, and both are the model's: it works from an image, so a
 * silhouette tells it nothing, and it only fits the categories above.
 */
export function canTryOn(item: WardrobeItem): boolean {
  // The cast is the narrowing this function performs: `includes` on a
  // TryOnCategory[] will not accept a plain Category, and the answer is the
  // whole point of asking.
  return Boolean(item.image) && TRY_ON_CATEGORIES.includes(item.category as TryOnCategory);
}

/** Which part of the body a garment occupies. */
export type BodySlot = "upper" | "lower" | "whole" | "feet" | "head" | "face" | "extra";

/**
 * The rule for what can be worn together, mirroring `BODY_SLOTS` in
 * service/tryon.py.
 *
 * `tops` and `outerwear` share a slot: one upper-body piece at a time.
 * Accessories are told apart by name (see `bodySlot`), so a cap, glasses and
 * one other accessory can be worn together.
 */
export const BODY_SLOTS: Record<TryOnCategory, BodySlot> = {
  tops: "upper",
  outerwear: "upper",
  bottoms: "lower",
  dresses: "whole",
  shoes: "feet",
  accessories: "extra",
};

// There is no field for where an accessory is worn, so its name says. The same
// two patterns are in service/tryon.py.
const HEADWEAR = /\b(cap|hat|beanie|beret|fedora|turban|topi|snapback)s?\b/i;
const EYEWEAR = /\b(sunglass(es)?|eyeglass(es)?|glasses|spectacles|shades|goggles|aviators?|wayfarers?)\b/i;

/** Undefined for a category try-on has no place for. */
export function bodySlot(item: WardrobeItem): BodySlot | undefined {
  if (item.category === "accessories") {
    if (HEADWEAR.test(item.name)) return "head";
    if (EYEWEAR.test(item.name)) return "face";
  }
  return BODY_SLOTS[item.category as TryOnCategory];
}

/**
 * Add a piece to a selection, and take out whatever it displaces.
 *
 * The whole outfit rule in one place, because the flow and the store both need
 * it and two copies would drift:
 *
 * - tapping a selected piece removes it
 * - a piece replaces anything already filling its part of the body
 * - a one-piece takes the place of a top and a bottom; shoes go with either
 *
 * Returns a new array; never mutates.
 */
export function toggleInOutfit(selected: WardrobeItem[], item: WardrobeItem): WardrobeItem[] {
  if (selected.some((piece) => piece.id === item.id)) {
    return selected.filter((piece) => piece.id !== item.id);
  }

  const slot = bodySlot(item);
  if (slot === undefined) return selected;
  const isSeparate = (other?: BodySlot) => other === "upper" || other === "lower";
  const clashes = (other?: BodySlot) =>
    other === slot || (slot === "whole" && isSeparate(other)) || (other === "whole" && isSeparate(slot));

  return [...selected.filter((piece) => !clashes(bodySlot(piece))), item];
}

/**
 * A look picked at random for "Surprise me": a one-piece or a top and bottom,
 * then shoes, then an accessory if the wearer wants them.
 */
export function shuffleOutfit(
  items: WardrobeItem[],
  includeAccessories: boolean,
  random: () => number = Math.random
): WardrobeItem[] {
  const pool = (category: Category) => items.filter((item) => item.category === category);
  const one = (category: Category) => {
    const choices = pool(category);
    return choices[Math.floor(random() * choices.length)];
  };

  const hasSeparates = pool("tops").length > 0 || pool("bottoms").length > 0;
  const onePiece = pool("dresses").length > 0 && (!hasSeparates || random() < 0.5);

  return [
    ...(onePiece ? [one("dresses")] : [one("tops"), one("bottoms")]),
    one("shoes"),
    includeAccessories ? one("accessories") : undefined,
  ].filter((item): item is WardrobeItem => item !== undefined);
}

// Placeholder colour-pairing rules, not a model. suggestOutfit() leans on this
// until the real recommender plugs in — see README "Where the real AI plugs in".
export const colorPairings: Record<string, string[]> = {
  // `mauve` and `emerald` arrived with the formalwear the seed wardrobe used to
  // carry. Kept even though the seed is gone: a user's own kameez or sari is
  // exactly the kind of piece these two names cover, and a colour missing from
  // this table is not an error — the lookup falls back to an empty list and the
  // offline suggestion simply stops pairing on it.
  mauve: ["cream", "stone", "charcoal", "white", "plum"],
  emerald: ["cream", "gold", "white", "camel", "black"],

  white: ["indigo", "charcoal", "black", "camel", "tan", "olive"],
  black: ["white", "cream", "camel", "stone", "gold", "grey"],
  sage: ["cream", "stone", "black", "tan", "white"],
  cream: ["black", "camel", "plum", "indigo", "brown"],
  stone: ["black", "denim", "sage", "brown", "white"],
  indigo: ["white", "cream", "tan", "camel"],
  charcoal: ["white", "cream", "gold", "black"],
  olive: ["white", "stone", "tan", "brown"],
  camel: ["white", "black", "denim", "cream"],
  denim: ["white", "stone", "tan", "camel"],
  tan: ["indigo", "white", "olive", "denim"],
  gold: ["black", "charcoal", "plum"],
  brown: ["cream", "olive", "stone"],
  plum: ["cream", "black", "gold", "mauve"],
  grey: ["black", "white", "sage"],
};
