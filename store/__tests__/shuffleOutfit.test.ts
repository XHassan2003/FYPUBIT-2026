/**
 * "Surprise me" must never dress someone in a one-piece and separates at once.
 */

import { Category, shuffleOutfit, WardrobeItem } from "@/data/wardrobe";

const piece = (category: Category): WardrobeItem => ({
  id: category,
  name: category,
  category,
  color: "#FFFFFF",
  colorName: "white",
  occasions: [],
});

const WARDROBE = (["tops", "bottoms", "dresses", "shoes", "accessories"] as const).map(piece);

const ids = (items: WardrobeItem[]) => items.map((item) => item.id);

it("picks either a one-piece or a top and bottom", () => {
  expect(ids(shuffleOutfit(WARDROBE, true, () => 0))).toEqual(["dresses", "shoes", "accessories"]);
  expect(ids(shuffleOutfit(WARDROBE, true, () => 0.9))).toEqual(["tops", "bottoms", "shoes", "accessories"]);
});

it("leaves accessories out when they are switched off", () => {
  expect(ids(shuffleOutfit(WARDROBE, false, () => 0.9))).toEqual(["tops", "bottoms", "shoes"]);
});

it("copes with a wardrobe that has only a one-piece", () => {
  expect(ids(shuffleOutfit([piece("dresses")], true, () => 0.9))).toEqual(["dresses"]);
});
