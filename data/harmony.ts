/**
 * How well the colours of a look sit together, so the Looks screen can say so
 * for pieces picked by hand, with or without the service.
 *
 * A port of `harmony_score` in service/color.py, which the recommender uses.
 * If you change one, change the other; the tests hold this to the same numbers.
 */

const NEUTRAL_CHROMA = 12;
const CONTRAST_PLATEAU = 40;
const HUE_WEIGHT = 0.65;
const CONTRAST_WEIGHT = 0.35;

export type Lab = [lightness: number, a: number, b: number];

/** CIE Lab (D65), or null if not a hex colour. */
export function toLab(hex: string): Lab | null {
  let value = hex.trim().replace(/^#/, "");
  if (value.length === 3) value = value.replace(/./g, "$&$&");
  if (!/^[0-9a-f]{6}$/i.test(value)) return null;

  const [r, g, b] = [0, 2, 4].map((at) => {
    const c = parseInt(value.slice(at, at + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const pivot = (t: number) => (t > (6 / 29) ** 3 ? Math.cbrt(t) : t / (3 * (6 / 29) ** 2) + 4 / 29);

  const fx = pivot((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047);
  const fy = pivot(0.2126729 * r + 0.7151522 * g + 0.072175 * b);
  const fz = pivot((0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883);

  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** Lightness, chroma and hue angle, or null if not a hex colour. */
function toLch(hex: string) {
  const lab = toLab(hex);
  if (!lab) return null;
  const [lightness, labA, labB] = lab;
  return {
    lightness,
    chroma: Math.hypot(labA, labB),
    hue: ((Math.atan2(labB, labA) * 180) / Math.PI + 360) % 360,
  };
}

/** 0-1: neighbouring or opposite hues work; the range between them does not. */
function hueTerm(a: number, b: number) {
  let apart = Math.abs(a - b) % 360;
  if (apart > 180) apart = 360 - apart;

  if (apart <= 30) return 1;
  if (apart < 60) return 1 - (0.75 * (apart - 30)) / 30;
  if (apart <= 120) return 0.25;
  if (apart < 150) return 0.25 + (0.65 * (apart - 120)) / 30;
  return 0.9;
}

/** Whether dark lettering reads better than light on a colour. */
export const isLight = (hex: string) => (toLab(hex)?.[0] ?? 0) > 55;

/** 0-100 for two colours, or null if either cannot be read. */
export function harmonyScore(hexA: string, hexB: string): number | null {
  const a = toLch(hexA);
  const b = toLch(hexB);
  if (!a || !b) return null;

  // A neutral goes with anything, so only the light/dark separation counts.
  const neutral = a.chroma < NEUTRAL_CHROMA || b.chroma < NEUTRAL_CHROMA;
  const hue = neutral ? 1 : hueTerm(a.hue, b.hue);
  const contrast = Math.min(Math.abs(a.lightness - b.lightness) / CONTRAST_PLATEAU, 1);

  return 100 * (HUE_WEIGHT * hue + CONTRAST_WEIGHT * contrast);
}

/** Every piece against every other. Null when there is no pair to judge. */
export function lookHarmony(colors: string[]): number | null {
  const scores: number[] = [];
  colors.forEach((a, index) => {
    colors.slice(index + 1).forEach((b) => {
      const score = harmonyScore(a, b);
      if (score !== null) scores.push(score);
    });
  });
  return scores.length ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : null;
}

export function harmonyVerdict(score: number) {
  if (score >= 80) return "Strong match";
  if (score >= 65) return "Works well";
  if (score >= 45) return "Bold mix";
  return "Colours clash";
}
