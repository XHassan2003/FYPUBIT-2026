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
import { useTryOnHistory } from "@/store/useTryOnHistory";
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
const realCheck = useWardrobe.getState().checkTryOnAllowance;

beforeEach(() => {
  useTryOn.getState().reset();
  useWardrobe.setState({ ownerId: "a", generateTryOn: realGenerate, checkTryOnAllowance: realCheck });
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

const answers = (retryAfter: number) => ({ checkTryOnAllowance: async () => ({ limit: 5, retryAfter }) });

it("notes when the try-ons are used up, and forgets once one is free", async () => {
  useWardrobe.setState(answers(86400));
  await useTryOn.getState().checkAllowance();

  const { usedUp } = useTryOn.getState();
  expect(usedUp?.limit).toBe(5);
  expect(usedUp!.until - Date.now()).toBeGreaterThan(86_390_000);

  useWardrobe.setState(answers(0));
  await useTryOn.getState().checkAllowance();
  expect(useTryOn.getState().usedUp).toBeUndefined();
});

it("keeps what it knew when the service cannot be asked", async () => {
  useWardrobe.setState(answers(3600));
  await useTryOn.getState().checkAllowance();

  useWardrobe.setState({ checkTryOnAllowance: async () => null });
  await useTryOn.getState().checkAllowance();

  expect(useTryOn.getState().usedUp?.limit).toBe(5);
});

it("does not carry one account's wait over to the next", async () => {
  useWardrobe.setState({
    checkTryOnAllowance: async () => {
      useWardrobe.setState({ ownerId: undefined });
      return { limit: 5, retryAfter: 3600 };
    },
  });
  await useTryOn.getState().checkAllowance();
  expect(useTryOn.getState().usedUp).toBeUndefined();

  useTryOn.setState({ usedUp: { limit: 5, until: Date.now() + 1000 } });
  useWardrobe.setState({ ownerId: "b" });
  useWardrobe.setState({ ownerId: undefined });
  expect(useTryOn.getState().usedUp).toBeUndefined();
});

it("puts every result in the account's history, saved or not", async () => {
  const add = jest.fn(async () => {});
  useTryOnHistory.setState({ add });
  useWardrobe.setState({ generateTryOn: async () => ({ ok: true, image: "abc", mimeType: "image/png" }) });

  useTryOn.setState({ photo: "file://me.jpg" });
  await useTryOn.getState().generate([piece("shirt", "tops")]);

  expect(add).toHaveBeenCalledWith({ owner: "a", uri: "file://cache/look.png", mimeType: "image/png", pieces: ["shirt"] });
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
