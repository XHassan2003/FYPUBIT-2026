/**
 * What can be worn together.
 */
import { Category, toggleInOutfit, WardrobeItem } from "@/data/wardrobe";

const piece = (name: string, category: Category): WardrobeItem => ({
  id: name,
  name,
  category,
  color: "#FFFFFF",
  colorName: "white",
  occasions: [],
});

const wearing = (...pieces: WardrobeItem[]) => pieces.reduce(toggleInOutfit, [] as WardrobeItem[]).map((p) => p.name);

const shirt = piece("Shirt", "tops");
const jacket = piece("Jacket", "outerwear");
const kameez = piece("Kameez", "dresses");
const jeans = piece("Jeans", "bottoms");

it("wears a jacket over a shirt, in whichever order they were picked", () => {
  expect(wearing(shirt, jacket, jeans)).toEqual(["Shirt", "Jacket", "Jeans"]);
  expect(wearing(jacket, shirt)).toEqual(["Jacket", "Shirt"]);
});

it("wears a jacket over a one-piece", () => {
  expect(wearing(kameez, jacket)).toEqual(["Kameez", "Jacket"]);
  expect(wearing(jacket, shirt, jeans, kameez)).toEqual(["Jacket", "Kameez"]);
});

it("still allows only one jacket and one top", () => {
  expect(wearing(jacket, piece("Coat", "outerwear"))).toEqual(["Coat"]);
  expect(wearing(shirt, piece("Tee", "tops"))).toEqual(["Tee"]);
});
