// Colour DNA: the twelve-season system colour analysts use, and the quiz that
// places someone in it.
//
// Rules rather than a model. A person is three measurements (cool to warm, light
// to deep, soft to bright), each season is a point on the same three scales, and
// the nearest one wins. The earlier four-question quiz scored hair and eye
// colour, and black hair with dark eyes always came out as winter whatever else
// was answered, which is most people in Pakistan.

import { closest, MATCH_THRESHOLD } from "./seasonMatch";
import { SWATCHES } from "./swatches";

// The four plain names are the ones the first version saved, so an account that
// already has a season keeps it.
export type SeasonId =
  | "bright-winter" | "winter" | "deep-winter"
  | "deep-autumn" | "autumn" | "soft-autumn"
  | "soft-summer" | "summer" | "light-summer"
  | "light-spring" | "spring" | "bright-spring";

/** Each from -1 to 1: cool to warm, light to deep, soft to bright. */
export interface Traits {
  warmth: number;
  depth: number;
  clarity: number;
}

export interface NamedColor {
  hex: string;
  name: string;
}

export interface ColorSeason {
  id: SeasonId;
  /** The name an analyst would use. */
  name: string;
  /** The name you would post. */
  vibe: string;
  tagline: string;
  about: string;
  traits: Traits;
  /** The statement colours, strongest first. */
  pops: NamedColor[];
  neutrals: NamedColor[];
  /** Colours that work against this type. */
  skip: NamedColor[];
  metal: string;
  /** The three colours of its glow, the ground first. */
  aura: [string, string, string];
  /** Every colour above that suits, which is what garments are measured against. */
  palette: string[];
  /** The wardrobe's own colours that fall inside the palette. */
  compatibleColorNames: string[];
}

type Authored = Omit<ColorSeason, "id" | "palette" | "compatibleColorNames">;

/** "#hex Name" pairs, to keep the tables below readable. */
const c = (...entries: string[]): NamedColor[] =>
  entries.map((entry) => ({ hex: entry.slice(0, 7), name: entry.slice(8) }));

const AUTHORED: Record<SeasonId, Authored> = {
  "bright-winter": {
    name: "Bright Winter",
    vibe: "Neon Noir",
    tagline: "High contrast, zero chill",
    about: "Loud colour looks natural on you. The bolder the shade, the more awake your face looks.",
    traits: { warmth: -0.3, depth: 0.4, clarity: 1 },
    pops: c("#E0126F Rani pink", "#1F3FC4 Electric blue", "#D4102A Cherry red", "#008060 Zamurd", "#5B2A9E Ultraviolet", "#00869A Firozi", "#F7E04B Lemon ice"),
    neutrals: c("#FFFFFF Optic white", "#111112 Jet black", "#1B2550 Midnight navy"),
    skip: c("#B08968 Camel", "#6B6E4E Olive", "#D8D2C4 Stone"),
    metal: "Silver",
    aura: ["#1B0E3F", "#E0126F", "#1F5BFF"],
  },
  winter: {
    name: "True Winter",
    vibe: "Ice Cold",
    tagline: "Cool, crisp, unbothered",
    about: "Your skin loves blue-based shades. Clean, icy and sharp beats anything golden.",
    traits: { warmth: -1, depth: 0.4, clarity: 0.4 },
    pops: c("#2347B5 Royal blue", "#D42A80 Rani pink", "#0B7560 Pine", "#B5123E Anaar", "#5C2E8A Violet", "#C9DCEF Ice blue"),
    neutrals: c("#FFFFFF Snow white", "#17181C Kajal black", "#3A3D42 Surmai grey", "#1D2A55 Navy"),
    skip: c("#E0752D Orange", "#D19A1E Mustard", "#A9784F Tan"),
    metal: "Silver",
    aura: ["#0F1B4C", "#4E7BFF", "#C9DCEF"],
  },
  "deep-winter": {
    name: "Deep Winter",
    vibe: "Midnight Drama",
    tagline: "Dark, rich, main event",
    about: "Deep jewel tones were made for you. Dark colours never swallow you, they frame you.",
    traits: { warmth: -0.4, depth: 1, clarity: 0.2 },
    pops: c("#6B1030 Maroon", "#0E4A38 Bottle green", "#5A1F4A Jamun", "#B0122E Lal", "#43246E Deep violet", "#0B5E66 Peacock"),
    neutrals: c("#15151A Kajal black", "#F7F7F8 Clean white", "#1A2344 Midnight navy", "#3B3B40 Surmai grey"),
    skip: c("#F5B895 Peach", "#B08968 Camel", "#8A9A80 Sage"),
    metal: "Silver",
    aura: ["#14101F", "#7A123C", "#2B2E86"],
  },
  "deep-autumn": {
    name: "Deep Autumn",
    vibe: "Dark Academia",
    tagline: "Rich, warm, a little mysterious",
    about: "Think old libraries and dark chocolate. Deep, warm shades make your skin look lit from inside.",
    traits: { warmth: 0.4, depth: 1, clarity: -0.2 },
    pops: c("#5E1B22 Oxblood", "#9C3F1F Rust", "#1F4236 Forest", "#B87A1E Old gold", "#5C5F3A Mehndi", "#0F6468 Deep teal", "#4B1F3C Aubergine"),
    neutrals: c("#3B2418 Espresso", "#7A4A2B Cognac", "#EFE3CC Malai"),
    skip: c("#F4B6C8 Baby pink", "#8FC1E8 Sky blue", "#C4C6C8 Silver grey"),
    metal: "Antique gold",
    aura: ["#22130C", "#9C3F1F", "#C98A22"],
  },
  autumn: {
    name: "True Autumn",
    vibe: "Karak Chai",
    tagline: "Warm, spiced, instantly cosy",
    about: "Golden, earthy colours melt into your skin tone. You are the reason mustard exists.",
    traits: { warmth: 1, depth: 0.4, clarity: -0.4 },
    pops: c("#D19A1E Haldi", "#A8452A Terracotta", "#D9652B Burnt orange", "#6B6E3E Mehndi", "#8C2F25 Brick", "#1F6B62 Deep firozi"),
    neutrals: c("#A9703F Karak", "#5F3F28 Walnut", "#B98A5E Camel", "#F0E2C4 Malai"),
    skip: c("#E0267D Hot pink", "#C4C6C8 Silver grey", "#2347B5 Royal blue"),
    metal: "Gold",
    aura: ["#6E2A12", "#E0882A", "#F0C46A"],
  },
  "soft-autumn": {
    name: "Soft Autumn",
    vibe: "Golden Haze",
    tagline: "Muted, warm, looks expensive",
    about: "Sun-faded shades are your thing. Nothing shouts, everything glows.",
    traits: { warmth: 0.4, depth: 0, clarity: -1 },
    pops: c("#C98F7A Dusty clay", "#8C8A5E Moss", "#C9A24B Soft gold", "#7F8F78 Elaichi", "#B0808A Dusty rose", "#5F7F7C Faded teal"),
    neutrals: c("#C4A07A Latte", "#E9DCC4 Oat", "#7D5A45 Cocoa", "#A08A6C Khaki"),
    skip: c("#1C1B19 Black", "#E0267D Hot pink", "#2347B5 Royal blue"),
    metal: "Brushed gold",
    aura: ["#B98A63", "#E9C98F", "#C98F7A"],
  },
  "soft-summer": {
    name: "Soft Summer",
    vibe: "Quiet Luxury",
    tagline: "Cool, blended, never trying hard",
    about: "Smoky, greyed colours suit you best. You make understated look intentional.",
    traits: { warmth: -0.4, depth: 0, clarity: -1 },
    pops: c("#A8798C Mauve", "#5B6B82 Faded denim", "#8A9A8A Sage", "#B7A9C2 Dusty lilac", "#7A5566 Smoky plum", "#C9A6A8 Rosewood"),
    neutrals: c("#8F8C8A Dove grey", "#D9D4CF Stone", "#4F5D66 Slate"),
    skip: c("#E0752D Orange", "#F4CF4B Yellow", "#1C1B19 Black"),
    metal: "Rose gold",
    aura: ["#7D7690", "#C9A6B4", "#A9BCC4"],
  },
  summer: {
    name: "True Summer",
    vibe: "Cloud Nine",
    tagline: "Cool, calm, dreamy",
    about: "Soft blues and rosy pinks look like they were mixed for you. Keep it cool, keep it light.",
    traits: { warmth: -1, depth: -0.4, clarity: -0.4 },
    pops: c("#8FB4DA Aasmani", "#E3A6BC Gulabi", "#BBA8DA Lilac", "#A05C82 Berry", "#5E7FA8 Powder denim", "#8CC4BE Sea glass"),
    neutrals: c("#F5F6F7 Soft white", "#93989E Cloud grey", "#3F5178 Dusk navy"),
    skip: c("#E0752D Orange", "#D19A1E Mustard", "#A8452A Rust"),
    metal: "Silver",
    aura: ["#7FA3D6", "#E3B4CF", "#CFE0F5"],
  },
  "light-summer": {
    name: "Light Summer",
    vibe: "Soft Launch",
    tagline: "Airy, pastel, lowkey perfect",
    about: "Pale, cool colours light you up. Anything heavy wears you instead.",
    traits: { warmth: -0.4, depth: -1, clarity: -0.2 },
    pops: c("#F6C0D0 Baby pink", "#C8B6E6 Lavender", "#A2CDED Aasmani", "#B2E0D0 Pista", "#E79AB0 Gulabi", "#8FA9D0 Periwinkle"),
    neutrals: c("#FAF9F6 Cloud white", "#D5D8DD Dove", "#A6B7A8 Pale sage"),
    skip: c("#1C1B19 Black", "#A8452A Rust", "#6B4A32 Brown"),
    metal: "Silver",
    aura: ["#CDBCE8", "#F9CBDA", "#B9DDF4"],
  },
  "light-spring": {
    name: "Light Spring",
    vibe: "Peach Soda",
    tagline: "Fresh, sweet, a bit fizzy",
    about: "Light, warm pastels bring your face to life. You look like the first warm day of the year.",
    traits: { warmth: 0.4, depth: -1, clarity: 0.2 },
    pops: c("#F8BC99 Peach", "#F77F6B Coral", "#FADB74 Butter", "#B2E0C2 Pista", "#9AD0E0 Pool blue", "#F7B9BE Gulabi", "#C7DC9A Lime cream"),
    neutrals: c("#FBF1DE Malai", "#E3C79E Honey", "#FFFDF8 Warm white"),
    skip: c("#1C1B19 Black", "#6E1A2D Maroon", "#1D2A4D Navy"),
    metal: "Light gold",
    aura: ["#FBC4A2", "#FFE39A", "#FF9E8A"],
  },
  spring: {
    name: "True Spring",
    vibe: "Golden Hour",
    tagline: "Sunny, warm, always glowing",
    about: "Clear, sunny shades are your filter. If it looks like sunset, buy it.",
    traits: { warmth: 1, depth: -0.4, clarity: 0.4 },
    pops: c("#F2A03D Aam", "#F0705E Coral", "#F6CE52 Sunflower", "#4FA65A Parrot", "#E2552F Tangerine", "#2FA79B Firozi", "#F8B48A Peach"),
    neutrals: c("#FAEFD9 Malai", "#C98F4E Honey", "#FFFDF6 Warm white"),
    skip: c("#1C1B19 Black", "#6B2545 Plum", "#8E8B86 Grey"),
    metal: "Gold",
    aura: ["#F28A3D", "#FFD466", "#FF7E6B"],
  },
  "bright-spring": {
    name: "Bright Spring",
    vibe: "Main Character",
    tagline: "Bright, warm, impossible to miss",
    about: "You can carry the colour everyone else is scared of. Go saturated or go home.",
    traits: { warmth: 0.3, depth: -0.2, clarity: 1 },
    pops: c("#EE2F6E Hot pink", "#F5511E Poppy", "#FFD02E Sunshine", "#12A05C Parrot", "#0B8FC4 Cerulean", "#E01F34 Lal", "#2B4FCC Cobalt", "#7A3FB8 Jamni"),
    neutrals: c("#FFFDF6 Warm white", "#1F2A55 Ink navy"),
    skip: c("#8A9A80 Sage", "#6B6E4E Olive", "#A8728A Mauve"),
    metal: "Shiny gold",
    aura: ["#FF3D77", "#FFB52E", "#2FC9C0"],
  },
};

export const COLOR_SEASONS = Object.fromEntries(
  (Object.keys(AUTHORED) as SeasonId[]).map((id) => {
    const authored = AUTHORED[id];
    const palette = [...authored.pops, ...authored.neutrals].map(({ hex }) => hex);
    const compatibleColorNames = SWATCHES.filter(
      ({ hex }) => (closest(hex, palette)?.score ?? 0) >= MATCH_THRESHOLD
    ).map(({ name }) => name);
    return [id, { id, ...authored, palette, compatibleColorNames }];
  })
) as Record<SeasonId, ColorSeason>;

export interface QuizOption {
  label: string;
  hint?: string;
  reads: Partial<Traits>;
  /** Shown behind the face. Two or more make a metal. */
  drape?: string[];
}

export interface QuizQuestion {
  id: string;
  question: string;
  hint: string;
  /** `skin` is a row of tones, `drape` holds colours up to the face, `list` is plain. */
  kind: "skin" | "drape" | "list";
  options: QuizOption[];
}

export const COLOR_QUIZ: QuizQuestion[] = [
  {
    id: "skin",
    kind: "skin",
    question: "Which one is closest to you?",
    hint: "Check your jawline in daylight, no filter.",
    options: [
      { label: "Fair", drape: ["#F0D3BC"], reads: { depth: -1 } },
      { label: "Light", drape: ["#E3B995"], reads: { depth: -0.6 } },
      { label: "Wheatish", drape: ["#CD9B70"], reads: { depth: -0.1 } },
      { label: "Tan", drape: ["#B27A50"], reads: { depth: 0.3 } },
      { label: "Brown", drape: ["#8C5A38"], reads: { depth: 0.7 } },
      { label: "Deep", drape: ["#583523"], reads: { depth: 1 } },
    ],
  },
  {
    id: "veins",
    kind: "list",
    question: "Flip your wrist. What colour are the veins?",
    hint: "Daylight again. This one is about undertone, not how dark you are.",
    options: [
      { label: "Greenish", hint: "Warm undertone", reads: { warmth: 1 } },
      { label: "Blue or purple", hint: "Cool undertone", reads: { warmth: -1 } },
      { label: "Bit of both", hint: "Neutral, best of both worlds", reads: { warmth: 0 } },
    ],
  },
  {
    id: "metal",
    kind: "drape",
    question: "Gold or silver?",
    hint: "Which one makes your skin glow?",
    options: [
      { label: "Gold", drape: ["#F6DE9A", "#C9973A", "#F3D584"], reads: { warmth: 1 } },
      { label: "Silver", drape: ["#F4F5F7", "#A9AEB5", "#E6E8EB"], reads: { warmth: -1 } },
    ],
  },
  {
    id: "white",
    kind: "drape",
    question: "Bright white or creamy white?",
    hint: "One looks fresh on you. The other looks a bit tired.",
    options: [
      { label: "Bright white", drape: ["#FFFFFF"], reads: { warmth: -0.8, clarity: 0.4 } },
      { label: "Creamy white", drape: ["#F3E4C6"], reads: { warmth: 0.8, clarity: -0.4 } },
    ],
  },
  {
    id: "volume",
    kind: "drape",
    question: "Loud or lowkey?",
    hint: "Do people see you first, or the colour?",
    options: [
      { label: "Loud", drape: ["#E0126F"], reads: { clarity: 1 } },
      { label: "Lowkey", drape: ["#B98A97"], reads: { clarity: -1 } },
    ],
  },
  {
    id: "depth",
    kind: "drape",
    question: "Dark side or soft side?",
    hint: "Which one makes your features pop?",
    options: [
      { label: "Dark", drape: ["#123F2E"], reads: { depth: 1 } },
      { label: "Soft", drape: ["#B2E0D0"], reads: { depth: -1 } },
    ],
  },
  {
    id: "eyes",
    kind: "list",
    question: "Last one. Your eyes in the sun?",
    hint: "Stand near a window and really look.",
    options: [
      { label: "Almost black", reads: { depth: 0.6, clarity: 0.3 } },
      { label: "Dark brown", reads: { depth: 0.3 } },
      { label: "Light brown or honey", reads: { warmth: 0.6, depth: -0.2 } },
      { label: "Green, hazel or grey", reads: { depth: -0.4, clarity: 0.4 } },
    ],
  },
];

/** The average of the answers that speak to each scale. */
export function readTraits(answers: QuizOption[]): Traits {
  const average = (trait: keyof Traits) => {
    const reads = answers.map((answer) => answer.reads[trait]).filter((value) => value !== undefined);
    return reads.length ? reads.reduce((sum, value) => sum + value, 0) / reads.length : 0;
  };
  return { warmth: average("warmth"), depth: average("depth"), clarity: average("clarity") };
}

export function computeSeason(answers: QuizOption[]): SeasonId {
  const you = readTraits(answers);
  const apart = ({ traits }: ColorSeason) =>
    Math.hypot(traits.warmth - you.warmth, traits.depth - you.depth, traits.clarity - you.clarity);
  return Object.values(COLOR_SEASONS).reduce((best, season) => (apart(season) < apart(best) ? season : best)).id;
}
