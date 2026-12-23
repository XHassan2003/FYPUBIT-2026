/**
 * "Should I buy this?" — judging a piece in a shop against the wardrobe.
 *
 * Nothing here asks a model. Gemini only reads the photograph (what it is, and
 * what colour); the advice comes from three things that can be checked:
 *
 * - colour: the season match the service measures with CIEDE2000
 * - versatility: how many owned pieces it sits well with (data/harmony.ts)
 * - repetition: whether one of the same kind and colour is already owned
 */

import { harmonyScore } from "./harmony";
import { Category, WardrobeItem } from "./wardrobe";

/** The "Works well" line in harmonyVerdict. */
const GOES_WITH = 65;
/** This many partners and it earns its place. */
const VERSATILE = 2;

/** What each kind of piece is worn together with. */
const PARTNERS: Record<Category, Category[]> = {
  tops: ["bottoms", "shoes", "outerwear"],
  bottoms: ["tops", "outerwear", "shoes"],
  dresses: ["shoes", "outerwear", "accessories"],
  outerwear: ["tops", "bottoms", "dresses", "shoes"],
  shoes: ["tops", "bottoms", "dresses"],
  accessories: ["tops", "bottoms", "dresses", "outerwear"],
};

export type Verdict = "buy" | "think" | "skip" | "unsure";

export interface Reason {
  tone: "good" | "bad" | "note";
  text: string;
}

export interface Judgement {
  verdict: Verdict;
  reasons: Reason[];
  /** Owned pieces it can be worn with, best colour pairing first. */
  goesWith: WardrobeItem[];
  /** How many owned pieces are of a kind it is worn with. */
  partners: number;
  /** Owned pieces of the same kind and colour. */
  similar: WardrobeItem[];
}

export interface SeasonFit {
  isMatch: boolean;
  score: number;
}

export function judgePurchase(
  piece: Pick<WardrobeItem, "category" | "color" | "colorName">,
  wardrobe: WardrobeItem[],
  /** Null when it was not measured: no colour quiz yet, or no service. */
  fit: SeasonFit | null
): Judgement {
  const partners = wardrobe.filter((item) => PARTNERS[piece.category].includes(item.category));
  const goesWith = partners
    .map((item) => ({ item, score: harmonyScore(piece.color, item.color) ?? 0 }))
    .filter(({ score }) => score >= GOES_WITH)
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item);
  const similar = wardrobe.filter(
    (item) => item.category === piece.category && item.colorName.toLowerCase() === piece.colorName.toLowerCase()
  );

  const reasons: Reason[] = [];
  if (fit) {
    reasons.push(
      fit.isMatch
        ? { tone: "good", text: `The colour suits your season (${fit.score}% match).` }
        : { tone: "bad", text: `The colour is not one of your best (${fit.score}% match).` }
    );
  }

  if (partners.length === 0) {
    reasons.push({ tone: "note", text: "Your wardrobe has nothing to pair it with yet." });
  } else if (goesWith.length === 0) {
    reasons.push({ tone: "bad", text: "Its colour does not sit well with anything you would wear it with." });
  } else {
    reasons.push({
      tone: goesWith.length >= VERSATILE ? "good" : "note",
      text: `It goes with ${goesWith.length} of the ${partners.length} pieces you could wear it with.`,
    });
  }

  if (similar.length > 0) {
    const what = similar.length === 1 ? `one like it: ${similar[0].name}` : `${similar.length} like it`;
    reasons.push({ tone: "bad", text: `You already own ${what}.` });
  }

  const concerns = reasons.filter((reason) => reason.tone === "bad").length;
  let verdict: Verdict;
  if (!fit && partners.length === 0 && similar.length === 0) verdict = "unsure";
  else if (concerns >= 2) verdict = "skip";
  else if (concerns === 1) verdict = "think";
  else verdict = fit?.isMatch || goesWith.length >= VERSATILE ? "buy" : "think";

  return { verdict, reasons, goesWith, partners: partners.length, similar };
}
