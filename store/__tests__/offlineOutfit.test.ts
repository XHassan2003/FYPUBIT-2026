/**
 * The on-device rule that styles a look when the recommender cannot be reached.
 */

import { Category, Occasion, WardrobeItem } from "@/data/wardrobe";
import { useWardrobe } from "@/store/useWardrobe";

const piece = (category: Category, occasions: Occasion[] = ["casual"], id: string = category): WardrobeItem => ({
  id,
  name: id,
  category,
  color: "#FFFFFF",
  colorName: "white",
  occasions,
});

const random = jest.spyOn(Math, "random");

beforeEach(() => {
  jest.spyOn(console, "warn").mockImplementation(() => {});
  globalThis.fetch = jest.fn(() => Promise.reject(new Error("offline")));
});

/** The ids worn when every random draw returns `draw`. */
async function style(items: WardrobeItem[], draw: number, occasion: Occasion = "casual") {
  random.mockReturnValue(draw);
  useWardrobe.setState({ items });
  const result = await useWardrobe.getState().suggestOutfit(occasion);
  expect(result.styledOffline).toBe(true);
  return result.items.map((item) => item.id);
}

const SEPARATES = [piece("tops"), piece("bottoms"), piece("shoes")];

it("wears a one-piece or a top and bottom, never both", async () => {
  const wardrobe = [...SEPARATES, piece("dresses")];

  expect(await style(wardrobe, 0)).toEqual(["dresses", "shoes"]);
  expect(await style(wardrobe, 0.9)).toEqual(["tops", "bottoms", "shoes"]);
});

it("leaves out a one-piece that does not suit the occasion", async () => {
  const wardrobe = [...SEPARATES, piece("dresses", ["formal"])];

  expect(await style(wardrobe, 0)).toEqual(["tops", "bottoms", "shoes"]);
});

it("wears the one-piece anyway when there is nothing else", async () => {
  expect(await style([piece("dresses", ["formal"]), piece("shoes")], 0.9)).toEqual(["dresses", "shoes"]);
});

it("prefers a suitable one-piece to half an outfit", async () => {
  expect(await style([piece("tops"), piece("dresses")], 0.9)).toEqual(["dresses"]);
});
