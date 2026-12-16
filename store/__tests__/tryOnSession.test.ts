/**
 * A try-on holds a photograph of a person, so it must not outlive their session.
 */

jest.mock("expo-image-manipulator", () => ({
  SaveFormat: { JPEG: "jpeg" },
  ImageManipulator: {
    manipulate: () => ({
      resize: () => {},
      renderAsync: async () => ({ saveAsync: async () => ({ base64: "abc" }) }),
    }),
  },
}));

jest.mock("expo-file-system", () => ({
  Paths: { cache: "cache", document: "document" },
  File: jest.fn().mockImplementation(() => ({
    uri: "file://cache/look.png",
    create: () => {},
    write: async () => {},
  })),
}));

import { WardrobeItem } from "@/data/wardrobe";
import { useTryOn } from "@/store/useTryOn";
import { useWardrobe } from "@/store/useWardrobe";

const piece = (id: string, category: WardrobeItem["category"], image: string | undefined = "file://x.jpg") => ({
  id,
  name: id,
  category,
  color: "#FFFFFF",
  colorName: "white",
  occasions: [],
  image,
});

const realGenerate = useWardrobe.getState().generateTryOn;

beforeEach(() => {
  useTryOn.getState().reset();
  useWardrobe.setState({ ownerId: "a", generateTryOn: realGenerate });
});

it("forgets the photo, pieces and result when the account changes", () => {
  useTryOn.setState({ photo: "file://me.jpg", itemIds: ["shirt"], result: "file://look.png", status: "ready" });

  // Signing out.
  useWardrobe.setState({ ownerId: undefined });

  const state = useTryOn.getState();
  expect(state.photo).toBeUndefined();
  expect(state.itemIds).toEqual([]);
  expect(state.result).toBeUndefined();
  expect(state.status).toBe("idle");
});

it("keeps a try-on through ordinary wardrobe changes", () => {
  useTryOn.setState({ photo: "file://me.jpg" });
  useWardrobe.setState({ items: [] });
  expect(useTryOn.getState().photo).toBe("file://me.jpg");
});

it("drops a look that finishes generating after sign-out", async () => {
  useTryOn.setState({ photo: "file://me.jpg" });
  useWardrobe.setState({
    generateTryOn: async () => {
      useWardrobe.setState({ ownerId: undefined });
      return { ok: true, image: "abc", mimeType: "image/png" };
    },
  });

  const uri = await useTryOn.getState().generate([piece("shirt", "tops")]);

  expect(uri).toBeNull();
  expect(useTryOn.getState().result).toBeUndefined();
});

it("starts from the picked pieces, leaving out what try-on cannot wear", () => {
  useTryOn.getState().wear([
    piece("shirt", "tops"),
    piece("jeans", "bottoms"),
    piece("boots", "shoes"),
    piece("unphotographed", "outerwear", ""),
  ]);

  expect(useTryOn.getState().itemIds).toEqual(["shirt", "jeans", "boots"]);
});

it("wears a cap and glasses together, but only one of each", () => {
  const accessory = (id: string, name: string) => ({ ...piece(id, "accessories"), name });
  useTryOn.getState().wear([
    accessory("cap", "Mesh Trucker Cap"),
    accessory("shades", "Aviator Sunglasses"),
    accessory("bag", "Leather Tote"),
    accessory("hat", "Bucket Hat"),
  ]);
  expect(useTryOn.getState().itemIds).toEqual(["shades", "bag", "hat"]);
});

it("swaps a top and bottom for a one-piece, keeping the shoes", () => {
  useTryOn.getState().wear([piece("shirt", "tops"), piece("boots", "shoes"), piece("kameez", "dresses")]);
  expect(useTryOn.getState().itemIds).toEqual(["boots", "kameez"]);

  useTryOn.getState().wear([piece("kameez", "dresses"), piece("jeans", "bottoms"), piece("boots", "shoes")]);
  expect(useTryOn.getState().itemIds).toEqual(["jeans", "boots"]);
});
