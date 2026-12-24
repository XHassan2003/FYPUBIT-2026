/**
 * How well a colour suits a person's palette, measured on the phone so every
 * piece in the wardrobe can carry its score at once, with or without the service.
 *
 * A port of `score_item_against_season` in service/color.py, which the
 * recommender uses. If you change one, change the other; the tests hold this to
 * the same numbers. The maths is CIEDE2000, the standard measure of how far
 * apart two colours look (Sharma, Wu & Dalal, 2005).
 */

import { Lab, toLab } from "./harmony";
import type { Category } from "./wardrobe";

/** Distance to score, straight lines between: identical, barely different, related, distant, unrelated. */
const ANCHORS: [distance: number, score: number][] = [
  [0, 100],
  [2, 92],
  [10, 70],
  [25, 45],
  [50, 20],
];
const NAME_BONUS = 6;
export const MATCH_THRESHOLD = 70;

const rad = (degrees: number) => (degrees * Math.PI) / 180;
const pow7 = (value: number) => value ** 7;

export function ciede2000([l1, a1, b1]: Lab, [l2, a2, b2]: Lab): number {
  const mean = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2;
  const g = 0.5 * (1 - Math.sqrt(pow7(mean) / (pow7(mean) + pow7(25))));
  const [a1p, a2p] = [(1 + g) * a1, (1 + g) * a2];
  const [c1, c2] = [Math.hypot(a1p, b1), Math.hypot(a2p, b2)];
  const hue = (a: number, b: number) => ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  const [h1, h2] = [hue(a1p, b1), hue(a2p, b2)];
  const grey = c1 * c2 === 0;

  let turn = grey ? 0 : h2 - h1;
  if (turn > 180) turn -= 360;
  else if (turn < -180) turn += 360;

  let h = h1 + h2;
  if (!grey) {
    if (Math.abs(h1 - h2) <= 180) h /= 2;
    else h = h < 360 ? (h + 360) / 2 : (h - 360) / 2;
  }

  const l = (l1 + l2) / 2;
  const c = (c1 + c2) / 2;
  const t =
    1 -
    0.17 * Math.cos(rad(h - 30)) +
    0.24 * Math.cos(rad(2 * h)) +
    0.32 * Math.cos(rad(3 * h + 6)) -
    0.2 * Math.cos(rad(4 * h - 63));
  const rotation =
    -Math.sin(rad(60 * Math.exp(-(((h - 275) / 25) ** 2)))) * 2 * Math.sqrt(pow7(c) / (pow7(c) + pow7(25)));

  const dl = (l2 - l1) / (1 + (0.015 * (l - 50) ** 2) / Math.sqrt(20 + (l - 50) ** 2));
  const dc = (c2 - c1) / (1 + 0.045 * c);
  const dh = (2 * Math.sqrt(c1 * c2) * Math.sin(rad(turn) / 2)) / (1 + 0.015 * c * t);
  return Math.sqrt(dl ** 2 + dc ** 2 + dh ** 2 + rotation * dc * dh);
}

function scoreFor(distance: number): number {
  for (let at = 1; at < ANCHORS.length; at++) {
    const [d1, s1] = ANCHORS[at - 1];
    const [d2, s2] = ANCHORS[at];
    if (distance <= d2) return s1 + ((s2 - s1) * (distance - d1)) / (d2 - d1);
  }
  return ANCHORS[ANCHORS.length - 1][1];
}

/** The palette colour closest to `hex`, and the score that distance earns. */
export function closest(hex: string, palette: string[]): { nearest: string; score: number } | null {
  const lab = toLab(hex);
  if (!lab) return null;

  let best: { nearest: string; distance: number } | null = null;
  for (const nearest of palette) {
    const other = toLab(nearest);
    const distance = other ? ciede2000(lab, other) : Infinity;
    if (!best || distance < best.distance) best = { nearest, distance };
  }
  return best && { nearest: best.nearest, score: scoreFor(best.distance) };
}

export interface SeasonMatch {
  isMatch: boolean;
  score: number;
  /** The palette colour it came closest to. */
  nearest: string;
}

/** Null when the piece's colour cannot be read. */
export function matchSeason(
  piece: { color: string; colorName: string },
  season: { palette: string[]; compatibleColorNames: string[] }
): SeasonMatch | null {
  const found = closest(piece.color, season.palette);
  if (!found) return null;

  const named = season.compatibleColorNames.includes(piece.colorName.toLowerCase());
  const score = named ? Math.max(found.score, Math.min(99, found.score + NAME_BONUS)) : found.score;
  return { isMatch: score >= MATCH_THRESHOLD, score: Math.round(score), nearest: found.nearest };
}

/** How much of a look is in the wearer's colours: the pieces' average, or null with nothing to measure. */
export function matchLook(
  pieces: { color: string; colorName: string }[],
  season: { palette: string[]; compatibleColorNames: string[] }
): number | null {
  const scores = pieces.map((piece) => matchSeason(piece, season)?.score).filter((score) => score !== undefined);
  return scores.length ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : null;
}

/** `worn` decides the advice: a colour only does your face good, or harm, when it is near it. */
export function matchVerdict(score: number, worn: Category): { title: string; tip: string } {
  if (worn === "bottoms" || worn === "shoes") {
    if (score >= 88) return { title: "So you.", tip: "Repeat this colour up top and the whole look clicks." };
    if (score >= MATCH_THRESHOLD) return { title: "Your vibe.", tip: "Close to your palette, so it is an easy yes." };
    if (score >= 50) return { title: "Kinda you.", tip: "Fine down here. Put one of your best colours up top." };
    return { title: "Off your palette.", tip: "No stress, it is far from your face. Go for your colours up top." };
  }
  if (score >= 88) return { title: "So you.", tip: "Wear it near your face and let it do the work." };
  if (score >= MATCH_THRESHOLD) return { title: "Your vibe.", tip: "Close to your palette, so it is an easy yes." };
  if (score >= 50) return { title: "Kinda you.", tip: "Style it with one of your best colours up top." };
  return { title: "Off your palette.", tip: "Love it anyway? Break it up near your face with one of your colours." };
}
