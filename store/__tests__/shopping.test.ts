/** The buying advice: what counts for a piece and what counts against it. */

import { judgePurchase } from "@/data/shopping";
import { Category, WardrobeItem } from "@/data/wardrobe";

const own = (id: string, category: Category, color: string, colorName: string): WardrobeItem => ({
  id,
  name: `${colorName} ${category}`,
  category,
  color,
  colorName,
  occasions: ["casual"],
});

const BLACK_TROUSERS = own("b1", "bottoms", "#15120E", "Black");
const BLACK_JEANS = own("b2", "bottoms", "#1C1B19", "Black");
const WHITE_SNEAKERS = own("s1", "shoes", "#FFFFFF", "White");

const whiteShirt = { category: "tops" as const, color: "#FFFFFF", colorName: "White" };
const good = { isMatch: true, score: 91 };
const poor = { isMatch: false, score: 40 };

it("says buy when the colour suits and it goes with what is owned", () => {
  const result = judgePurchase(whiteShirt, [BLACK_TROUSERS, BLACK_JEANS], good);

  expect(result.verdict).toBe("buy");
  expect(result.goesWith.map((item) => item.id).sort()).toEqual(["b1", "b2"]);
  expect(result.similar).toEqual([]);
});

it("only counts pieces that are worn with it", () => {
  const otherShirt = own("t1", "tops", "#15120E", "Black");

  const result = judgePurchase(whiteShirt, [otherShirt, BLACK_TROUSERS], good);

  expect(result.goesWith).toEqual([BLACK_TROUSERS]);
  expect(result.partners).toBe(1);
});

it("says think twice when one of the same kind and colour is owned", () => {
  const owned = own("t1", "tops", "#FFFFFF", "White");
  const result = judgePurchase(whiteShirt, [owned, BLACK_TROUSERS, WHITE_SNEAKERS], good);

  expect(result.verdict).toBe("think");
  expect(result.similar).toEqual([owned]);
});

it("says skip when two things count against it", () => {
  const owned = own("t1", "tops", "#FFFFFF", "White");

  expect(judgePurchase(whiteShirt, [owned, BLACK_TROUSERS], poor).verdict).toBe("skip");
});

it("does not guess with nothing to go on", () => {
  expect(judgePurchase(whiteShirt, [], null).verdict).toBe("unsure");
});

it("judges on colour alone for an empty wardrobe", () => {
  expect(judgePurchase(whiteShirt, [], good).verdict).toBe("buy");
  expect(judgePurchase(whiteShirt, [], poor).verdict).toBe("think");
});
