/**
 * The app's colour score must agree with the service's, which is where the
 * numbers below come from (service/color.py, `harmony_score`).
 */

import { harmonyScore, lookHarmony } from "@/data/harmony";

it.each([
  ["#000000", "#FFFFFF", 100],
  ["#15120E", "#15120E", 65],
  ["#B22222", "#228B22", 26.2907],
  ["#C8102E", "#F28C28", 78.6684],
  ["#3F5A46", "#6B4A34", 17.1905],
  ["#f00", "#00f", 34.5758],
])("scores %s with %s as the service does", (a, b, expected) => {
  expect(harmonyScore(a, b)).toBeCloseTo(expected, 3);
});

it("averages every pair of a look, skipping colours it cannot read", () => {
  expect(lookHarmony(["#000000", "#FFFFFF", "#000000"])).toBe(88);
  expect(lookHarmony(["#000000", "navy"])).toBeNull();
  expect(lookHarmony(["#000000"])).toBeNull();
});
