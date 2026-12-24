/**
 * Explore: reading a product off a shop's page, and keeping what is only wanted
 * out of the styling.
 */

import { brandFor, BRANDS, entrance, SHOP_TAGS } from "@/data/brands";
import { readPageScript, readProduct } from "@/data/product";
import type { WardrobeItem } from "@/data/wardrobe";
import { useChat } from "@/store/useChat";
import { useWardrobe } from "@/store/useWardrobe";

jest.mock("@/constants/api", () => ({
  ...jest.requireActual("@/constants/api"),
  API_BASE_URL: "http://service.test",
}));

const PAGE = "https://pk.khaadi.com/floral-kurta/ABC_MULTI.html";
const PRODUCT = {
  "@type": "Product",
  name: "Floral Kurta",
  image: ["/on/static/kurta_1.jpg", "/on/static/kurta_2.jpg"],
};

const answer = (page: object) => JSON.stringify({ request: "1", url: PAGE, ld: [], images: [], ...page });
const read = (page: object) => readProduct(answer(page), "1");
const ld = (...blocks: unknown[]) => ({ ld: blocks.map((block) => JSON.stringify(block)) });

describe("brandFor", () => {
  it("knows a brand's own pages, and nothing that only looks like them", () => {
    expect(brandFor(PAGE)?.id).toBe("khaadi");
    expect(brandFor("https://khaadi.com")?.id).toBe("khaadi");
    expect(brandFor("https://notkhaadi.com/")).toBeUndefined();
    expect(brandFor("https://khaadi.com.example.net/")).toBeUndefined();
    expect(brandFor("https://khaadi.com@example.net/")).toBeUndefined();
    expect(brandFor("http://pk.khaadi.com/")).toBeUndefined();
    expect(brandFor(undefined)).toBeUndefined();
  });
});

describe("BRANDS", () => {
  it("only ever opens a shop on its own site", () => {
    for (const brand of BRANDS) {
      for (const { url } of brand.sections) expect(brandFor(url)?.id).toBe(brand.id);
    }
  });

  it("loads every logo from the web rather than carrying a copy", () => {
    expect(BRANDS.every(({ logo }) => logo.startsWith("https://"))).toBe(true);
  });

  it("has a shop for every filter, and opens it at the part that suits", () => {
    for (const tag of SHOP_TAGS) {
      const open = BRANDS.map((brand) => entrance(brand, tag)).filter((section) => section !== undefined);
      expect(open.length).toBeGreaterThan(1);
      expect(open.every((section) => section.tags.includes(tag))).toBe(true);
    }
    expect(entrance(BRANDS.find(({ id }) => id === "khaadi")!, "men")).toBeUndefined();
  });
});

describe("readProduct", () => {
  it("takes the name, the first photo's full address and a clean link", () => {
    expect(read({ ...ld(PRODUCT), url: `${PAGE}?source=home#top` })).toEqual({
      name: "Floral Kurta",
      brand: "Khaadi",
      image: "https://pk.khaadi.com/on/static/kurta_1.jpg",
      link: PAGE,
    });
  });

  it("finds a product inside a graph, and its photo written as an object", () => {
    const product = { "@type": ["Product"], name: "Shawl", image: { url: "//cdn.example.com/shawl.jpg" } };
    expect(read(ld({ "@graph": [{ "@type": "WebSite" }, product] }))?.image).toBe("https://cdn.example.com/shawl.jpg");
  });

  it("falls back to the page's sharing tags on a product page", () => {
    const tags = { type: "product", name: "Khussa &amp; Bag", images: ["https://pk.khaadi.com/khussa.jpg"] };
    expect(read(tags)?.name).toBe("Khussa & Bag");
    expect(read({ ...tags, type: "website" })).toBeNull();
  });

  it("refuses a listing, a page with no photo and a page off the brand's site", () => {
    expect(read(ld(PRODUCT, { ...PRODUCT, name: "Another" }))).toBeNull();
    expect(read(ld({ "@type": "Product", name: "No photo" }))).toBeNull();
    expect(read({ ...ld(PRODUCT), url: "https://example.com/kurta" })).toBeNull();
  });

  // J. describes a reviewed product twice, and gives it an address per collection.
  it("takes a product described twice as one, under one address", () => {
    const url = "https://www.junaidjamshed.com/collections/mens-foot-wear/products/brown-sandals";
    const name = "BROWN PESHAWARI SANDALS";
    const found = read({
      url,
      ...ld(
        { "@type": "Product", name, image: "https://cdn.shopify.com/sandals.jpg" },
        { "@type": "ProductGroup", name, hasVariant: [{ "@type": "Product", image: "https://cdn.shopify.com/7.jpg" }] }
      ),
    });
    expect(found).toEqual({
      name: "Brown Peshawari Sandals",
      brand: "J.",
      image: "https://cdn.shopify.com/sandals.jpg",
      link: "https://www.junaidjamshed.com/products/brown-sandals",
    });
  });

  it("picks the page's own product out from the ones suggested beside it", () => {
    const suggested = { ...PRODUCT, name: "Suggested", url: "/other/XYZ.html" };
    expect(read(ld(suggested, { ...PRODUCT, url: PAGE }))?.name).toBe("Floral Kurta");
  });

  // Sapphire describes nothing, but marks the product's photographs.
  it("falls back to marked photos, on a product's page only", () => {
    const page = {
      url: "https://pk.sapphireonline.pk/collections/western-wear/products/WTOP_999.html",
      type: "website",
      name: "WEST Top WTOP Sapphire PK",
      heading: "\n  Off-Shoulder Top ",
      photos: ["https://pk.sapphireonline.pk/top_2.JPG"],
    };
    expect(read(page)).toMatchObject({ name: "Off-Shoulder Top", brand: "Sapphire", image: page.photos[0] });
    expect(read({ ...page, url: "https://pk.sapphireonline.pk/collections/western-wear" })).toBeNull();
  });

  it("survives broken data in the page", () => {
    expect(read({ ld: ["{not json", JSON.stringify(PRODUCT)] })?.name).toBe("Floral Kurta");
  });

  it("ignores anything that is not the answer it asked for", () => {
    expect(readProduct(answer(ld(PRODUCT)), "2")).toBeUndefined();
    expect(readProduct("hello", "1")).toBeUndefined();
  });

  it("asks the page with a script that runs", () => {
    const post = jest.fn();
    const nodes: Record<string, object[]> = {
      'script[type="application/ld+json"]': [{ textContent: JSON.stringify(PRODUCT) }],
    };
    const document = { title: "Shop", querySelectorAll: (selector: string) => nodes[selector] ?? [] };
    new Function("window", "document", "location", readPageScript("7"))(
      { ReactNativeWebView: { postMessage: post } },
      document,
      { href: PAGE }
    );
    expect(readProduct(post.mock.calls[0][0], "7")?.name).toBe("Floral Kurta");
  });
});

describe("a piece that is only wanted", () => {
  const item = (id: string, extra: Partial<WardrobeItem> = {}): WardrobeItem => ({
    id,
    name: id,
    category: "tops",
    color: "#FFFFFF",
    colorName: "white",
    occasions: ["casual"],
    ...extra,
  });

  const bodies = () => (globalThis.fetch as jest.Mock).mock.calls.map(([, init]) => JSON.parse(init.body));

  beforeEach(() => {
    jest.spyOn(console, "warn").mockImplementation(() => {});
    globalThis.fetch = jest.fn(() => Promise.reject(new Error("offline")));
    useWardrobe.setState({ items: [item("mine"), item("shop", { wanted: true, link: PAGE })] });
  });

  it("is left out of suggestions until it is bought", async () => {
    const worn = async () => (await useWardrobe.getState().suggestOutfit("casual", ["mine"])).items.map(({ id }) => id);

    expect(await worn()).toEqual([]);
    useWardrobe.getState().markBought("shop");
    expect(await worn()).toEqual(["shop"]);
    expect(useWardrobe.getState().items[1].link).toBe(PAGE);
  });

  it("is not described to the stylist chat", async () => {
    await useChat.getState().send("What can I wear?");
    expect(bodies().at(-1).wardrobe.map(({ id }: { id: string }) => id)).toEqual(["mine"]);
  });
});
