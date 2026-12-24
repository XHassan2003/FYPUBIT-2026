/**
 * The shops Explore opens.
 *
 * Only addresses live here. The clothes, their photographs and the logo stay on
 * the brand's own website, which is shown as it is: nothing of theirs is copied
 * into the app. A shop is listed once saving a product from it has been checked.
 */

/** What Explore can be narrowed to. */
export const SHOP_TAGS = ["women", "men", "desi", "western", "shoes"] as const;
export type ShopTag = (typeof SHOP_TAGS)[number];

export interface ShopSection {
  label: string;
  url: string;
  tags: ShopTag[];
}

export interface Brand {
  id: string;
  name: string;
  /** Pages on this host, or a subdomain of it, belong to the brand. */
  host: string;
  blurb: string;
  /** The logo's address on the brand's own site. */
  logo: string;
  /** Evens out a logo file that comes with wide margins of its own. */
  logoScale?: number;
  /** Ways into the shop. The first one that suits the filter is where it opens. */
  sections: ShopSection[];
}

export const BRANDS: Brand[] = [
  {
    id: "khaadi",
    name: "Khaadi",
    host: "khaadi.com",
    blurb: "Kurtas, suits and shawls",
    logo: "https://pk.khaadi.com/on/demandware.static/-/Library-Sites-KhaadiSharedLibrary/default/dwc51182a6/images/logo/logo-mobile.svg",
    sections: [
      { label: "New in", url: "https://pk.khaadi.com/new-in/ready-to-wear/", tags: ["women", "desi"] },
      { label: "Kurtas", url: "https://pk.khaadi.com/ready-to-wear/essentials/kurta/", tags: ["women", "desi"] },
      { label: "Western", url: "https://pk.khaadi.com/ready-to-wear/casuals/", tags: ["women", "western"] },
      { label: "Accessories", url: "https://pk.khaadi.com/accessories/", tags: ["women"] },
    ],
  },
  {
    id: "outfitters",
    name: "Outfitters",
    host: "outfitters.com.pk",
    blurb: "Streetwear and denim",
    logo: "https://outfitters.com.pk/cdn/shop/files/resize_otr_logo_jpg.jpg?v=1780894993",
    logoScale: 1.4,
    sections: [
      { label: "Women", url: "https://outfitters.com.pk/collections/women-view-all-collection", tags: ["women", "western"] },
      { label: "Men", url: "https://outfitters.com.pk/collections/men-view-all-collection", tags: ["men", "western"] },
      { label: "Women's denim", url: "https://outfitters.com.pk/collections/women-denim-collection", tags: ["women", "western"] },
      { label: "Men's denim", url: "https://outfitters.com.pk/collections/men-denim-collection", tags: ["men", "western"] },
      { label: "Men's shoes", url: "https://outfitters.com.pk/collections/men-footwear", tags: ["men", "shoes"] },
    ],
  },
  {
    id: "j",
    name: "J.",
    host: "junaidjamshed.com",
    blurb: "Kurtas and kameez",
    logo: "https://www.junaidjamshed.com/cdn/shop/files/logo_black_-_wania_saleem.png?v=1767959250&width=500",
    sections: [
      { label: "Kameez shalwar", url: "https://www.junaidjamshed.com/collections/mens-kameez-shalwar", tags: ["men", "desi"] },
      { label: "Men's kurta", url: "https://www.junaidjamshed.com/collections/mens-kurta", tags: ["men", "desi"] },
      { label: "Waistcoats", url: "https://www.junaidjamshed.com/collections/mens-waist-coat", tags: ["men", "desi"] },
      { label: "Women", url: "https://www.junaidjamshed.com/collections/womens-new-in", tags: ["women", "desi"] },
      { label: "Men's shoes", url: "https://www.junaidjamshed.com/collections/mens-foot-wear", tags: ["men", "shoes"] },
    ],
  },
  {
    id: "sapphire",
    name: "Sapphire",
    host: "sapphireonline.pk",
    blurb: "Festive, everyday and western",
    logo: "https://pk.sapphireonline.pk/on/demandware.static/Sites-Sapphire-Site/-/default/dwa91a27be/images/sapphire-logo.svg",
    sections: [
      { label: "Ready to wear", url: "https://pk.sapphireonline.pk/collections/ready-to-wear", tags: ["women", "desi"] },
      { label: "Western", url: "https://pk.sapphireonline.pk/collections/western-wear", tags: ["women", "western"] },
      { label: "Shoes", url: "https://pk.sapphireonline.pk/collections/womens-shoes", tags: ["women", "shoes"] },
      { label: "Bags", url: "https://pk.sapphireonline.pk/collections/bags", tags: ["women"] },
    ],
  },
  {
    id: "breakout",
    name: "Breakout",
    host: "breakout.com.pk",
    blurb: "Cargos and denim",
    logo: "https://cdn.shopify.com/oxygen-v2/54813/134045/274674/5506207/assets/BreakoutLogoSVG-E4DjMQrp.svg",
    sections: [
      { label: "Men", url: "https://www.breakout.com.pk/collections/men-new-in", tags: ["men", "western"] },
      { label: "Women", url: "https://www.breakout.com.pk/collections/women-new-in", tags: ["women", "western"] },
      { label: "Men's denim", url: "https://www.breakout.com.pk/collections/men-denim", tags: ["men", "western"] },
      { label: "Men's shoes", url: "https://www.breakout.com.pk/collections/men-shoes", tags: ["men", "shoes"] },
      { label: "Accessories", url: "https://www.breakout.com.pk/collections/accessories-men", tags: ["men"] },
    ],
  },
  {
    id: "ndure",
    name: "Ndure",
    host: "ndure.com",
    blurb: "Sneakers to Peshawaris",
    logo: "https://www.ndure.com/cdn/shop/files/logo_2_8576e595-38de-4ceb-a299-52968609c0b7.svg?v=1696359047",
    sections: [
      { label: "Sneakers", url: "https://www.ndure.com/collections/all-sneakers", tags: ["women", "men", "shoes", "western"] },
      { label: "Women", url: "https://www.ndure.com/collections/women-all-shoes", tags: ["women", "shoes"] },
      { label: "Men", url: "https://www.ndure.com/collections/men-all-shoes", tags: ["men", "shoes"] },
      { label: "Peshawaris", url: "https://www.ndure.com/collections/men-sandals-peshawaris", tags: ["men", "shoes", "desi"] },
    ],
  },
  {
    id: "limelight",
    name: "Limelight",
    host: "limelight.pk",
    blurb: "Pret, co-ords and bags",
    logo: "https://www.limelight.pk/cdn/shop/files/LimeLight_New_Logo_Source_File-01_220x_60ba6562-d3a3-4362-83ec-25aeadc96177.svg?v=1735035472",
    sections: [
      { label: "Pret", url: "https://www.limelight.pk/collections/pret", tags: ["women", "desi"] },
      { label: "Western", url: "https://www.limelight.pk/collections/western", tags: ["women", "western"] },
      { label: "Shoes", url: "https://www.limelight.pk/collections/footwear", tags: ["women", "shoes"] },
      { label: "Bags", url: "https://www.limelight.pk/collections/bags", tags: ["women"] },
    ],
  },
  {
    id: "servis",
    name: "Servis",
    host: "servis.pk",
    blurb: "Sneakers, heels and chappals",
    logo: "https://servis.pk/cdn/shop/files/new-servis-0122.png?v=1709385446&width=600",
    sections: [
      { label: "Sneakers", url: "https://servis.pk/collections/new-sneakers", tags: ["shoes", "western"] },
      { label: "Women", url: "https://servis.pk/collections/women", tags: ["women", "shoes"] },
      { label: "Men", url: "https://servis.pk/collections/men", tags: ["men", "shoes"] },
      { label: "Heels", url: "https://servis.pk/collections/heels", tags: ["women", "shoes"] },
      { label: "Peshawaris", url: "https://servis.pk/collections/peshawari", tags: ["men", "shoes", "desi"] },
    ],
  },
];

/** Where a shop opens under a filter, or undefined when it has nothing for it. */
export const entrance = (brand: Brand, tag?: ShopTag) =>
  tag ? brand.sections.find((section) => section.tags.includes(tag)) : brand.sections[0];

/** The host of a web address, or undefined for anything that is not one. */
export function hostOf(url: string): string | undefined {
  return /^https?:\/\/([^/?#:@]+)(?::\d+)?(?:[/?#]|$)/i.exec(url)?.[1].toLowerCase();
}

/** Whose shop a page belongs to. Undefined off the brand's site, or off https. */
export function brandFor(url: string | undefined): Brand | undefined {
  const host = url?.startsWith("https://") ? hostOf(url) : undefined;
  return host ? BRANDS.find((brand) => host === brand.host || host.endsWith(`.${brand.host}`)) : undefined;
}
