import { brandFor, hostOf } from "./brands";

/**
 * Reading a product off a shop's page.
 *
 * Shops describe each product in the page itself, as schema.org JSON, for search
 * engines; one that does not at least marks which photographs are the product's.
 * `readPageScript` runs inside the page when the user taps Save and
 * hands that text back; `readProduct` makes sense of it here, where it can be
 * tested. Only the page on screen is ever read, and only when asked.
 */

export interface Product {
  name: string;
  brand: string;
  /** The photograph's address on the shop's own site. */
  image: string;
  /** The page it came from. */
  link: string;
}

/** `request` comes back with the answer, so nothing else the page posts is taken for one. */
export function readPageScript(request: string): string {
  return `(function () {
  var all = function (selector) { return Array.prototype.slice.call(document.querySelectorAll(selector)); };
  var data = {
    request: ${JSON.stringify(request)},
    url: location.href,
    title: document.title,
    ld: all('script[type="application/ld+json"]').map(function (node) { return node.textContent; }),
    type: all('meta[property="og:type"]').map(function (node) { return node.content; })[0],
    name: all('meta[property="og:title"]').map(function (node) { return node.content; })[0],
    images: all('meta[property="og:image"]').map(function (node) { return node.content; }),
    heading: all('.product-name').map(function (node) { return node.textContent; })[0],
    photos: all('img[itemprop="image"]').map(function (node) { return node.getAttribute('data-high-src') || node.src; })
  };
  window.ReactNativeWebView.postMessage(JSON.stringify(data));
})(); true;`;
}

/**
 * A page's address without what varies from visit to visit. Shopify also gives a
 * product one address per collection it is opened from; they are all the same page.
 */
export const pageKey = (url: string) =>
  url
    .split(/[?#]/)[0]
    .replace(/\/$/, "")
    .replace(/\/collections\/[^/]+\/products\//, "/products/");

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : undefined);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : value == null ? [] : [value]);

const strings = (value: unknown) => list(value).filter((entry): entry is string => typeof entry === "string");

const ENTITIES: Record<string, string> = { amp: "&", quot: '"', "#39": "'", "#x27": "'", apos: "'", lt: "<", gt: ">" };
const decode = (value: string) => value.replace(/&(amp|quot|#39|#x27|apos|lt|gt);/g, (_, name: string) => ENTITIES[name]);

/** Some shops shout. A name in capitals is set the way the rest of the wardrobe is. */
function tidy(raw: string): string {
  const name = decode(raw).replace(/\s+/g, " ").slice(0, 80);
  return name === name.toUpperCase()
    ? name.toLowerCase().replace(/(^|[\s(-])([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase())
    : name;
}

/** A photo's full address. Shops write them relative to the page as often as not. */
function absolute(src: string, page: string): string | undefined {
  const url = src.startsWith("//")
    ? `https:${src}`
    : src.startsWith("/")
      ? `https://${hostOf(page)}${src}`
      : src.replace(/^http:/, "https:");
  return url.startsWith("https://") && hostOf(url) ? url : undefined;
}

/** Every product described in a block of schema.org JSON, however it is nested. */
function productsIn(node: unknown): Record<string, unknown>[] {
  if (Array.isArray(node)) return node.flatMap(productsIn);
  if (typeof node !== "object" || node === null) return [];
  const entry = node as Record<string, unknown>;
  if (list(entry["@type"]).some((type) => type === "Product" || type === "ProductGroup")) return [entry];
  return productsIn(entry["@graph"] ?? entry.mainEntity);
}

function imagesOf(product: Record<string, unknown>): string[] {
  const variants = list(product.hasVariant) as Record<string, unknown>[];
  return [...list(product.image), ...variants.flatMap((variant) => list(variant?.image))]
    .map((image) =>
      typeof image === "string"
        ? image
        : text((image as Record<string, unknown>)?.contentUrl) ?? text((image as Record<string, unknown>)?.url)
    )
    .filter((image): image is string => !!image);
}

/**
 * The product on the page, or null when the page is not one product. Undefined
 * when the message is not the answer to `request` at all.
 */
export function readProduct(message: string, request: string): Product | null | undefined {
  let page: Record<string, unknown>;
  try {
    page = JSON.parse(message);
  } catch {
    return undefined;
  }
  if (typeof page !== "object" || page === null || page.request !== request) return undefined;

  const url = text(page.url);
  const brand = brandFor(url);
  if (!url || !brand) return null;

  const described = list(page.ld).flatMap((block) => {
    try {
      return productsIn(JSON.parse(String(block)));
    } catch {
      return [];
    }
  });
  // The same product can be described twice, once with its reviews. Different
  // ones are a listing, or suggestions beside the product this page is about;
  // saving one of them at random helps nobody.
  const isThisPage = (entry: Record<string, unknown>) =>
    pageKey(absolute(text(entry.url) ?? text(entry["@id"]) ?? "", url) ?? "") === pageKey(url);
  const single = described.every((entry) => entry.name === described[0].name);
  const products = single ? described : described.filter(isThisPage);
  if (described.length > 0 && products.length === 0) return null;

  // With no description to go by, the photographs a product page marks as its own.
  const marked = /\/products\//.test(url) ? strings(page.photos) : [];
  if (products.length === 0 && marked.length === 0 && page.type !== "product") return null;

  const image = [...products.flatMap(imagesOf), ...marked, ...strings(page.images)]
    .map((src) => absolute(src, url))
    .find((src) => src !== undefined);
  const name =
    text(products[0]?.name) ?? (marked.length > 0 ? text(page.heading) : undefined) ?? text(page.name) ?? text(page.title);
  if (!image || !name) return null;

  return { name: tidy(name), brand: brand.name, image, link: pageKey(url) };
}
