import { COLOR_QUIZ, COLOR_SEASONS, computeSeason, QuizOption, SeasonId } from "@/data/colorSeasons";
import { matchLook, matchSeason } from "@/data/seasonMatch";
import { SWATCHES } from "@/data/swatches";

/** Every way through the quiz. */
const everyAnswer = COLOR_QUIZ.reduce<QuizOption[][]>(
  (paths, { options }) => paths.flatMap((path) => options.map((option) => [...path, option])),
  [[]]
);
const answered = (path: QuizOption[], question: string) =>
  path[COLOR_QUIZ.findIndex(({ id }) => id === question)].label;

describe("the Colour DNA quiz", () => {
  it("can end on any of the twelve seasons", () => {
    expect(new Set(everyAnswer.map(computeSeason)).size).toBe(12);
  });

  // The first quiz answered "winter" to everyone with black hair and dark eyes.
  it("tells people with brown skin and dark eyes apart", () => {
    const seasons = everyAnswer
      .filter((path) => answered(path, "skin") === "Brown" && answered(path, "eyes") === "Dark brown")
      .map(computeSeason);
    const most = Math.max(...[...new Set(seasons)].map((id) => seasons.filter((other) => other === id).length));

    expect(new Set(seasons).size).toBeGreaterThanOrEqual(6);
    expect(most / seasons.length).toBeLessThan(0.5);
  });

  it("follows the undertone", () => {
    const warm: SeasonId[] = ["light-spring", "spring", "bright-spring", "soft-autumn", "autumn", "deep-autumn"];
    for (const path of everyAnswer) {
      const gold = answered(path, "metal") === "Gold" && answered(path, "white") === "Creamy white";
      if (gold && answered(path, "veins") === "Greenish") expect(warm).toContain(computeSeason(path));
    }
  });
});

describe("the seasons", () => {
  it.each(Object.values(COLOR_SEASONS))("$name suits some of the wardrobe's colours, and none it says to skip", (season) => {
    expect(season.compatibleColorNames.length).toBeGreaterThanOrEqual(8);
    for (const { hex, name } of season.skip) {
      expect(matchSeason({ color: hex, colorName: name }, season)?.isMatch).toBe(false);
    }
  });

  it("leaves no wardrobe colour that suits nobody", () => {
    const suited = new Set(Object.values(COLOR_SEASONS).flatMap((season) => season.compatibleColorNames));
    expect(SWATCHES.filter(({ name }) => !suited.has(name))).toEqual([]);
  });

  it("still knows the four an older version saved", () => {
    for (const id of ["winter", "spring", "summer", "autumn"] as SeasonId[]) expect(COLOR_SEASONS[id].id).toBe(id);
  });
});

// Worked out by score_item_against_season in service/color.py.
const SEASON = {
  palette: ["#D19A1E", "#A8452A", "#6B6E3E", "#1F6B62", "#F0E2C4"],
  compatibleColorNames: ["olive", "mustard"],
};
const FROM_THE_SERVICE: [color: string, colorName: string, score: number, isMatch: boolean, nearest: string][] = [
  ["#D19A1E", "mustard", 100, true, "#D19A1E"],
  ["#C8202F", "red", 71, true, "#A8452A"],
  ["#0F7C80", "teal", 75, true, "#1F6B62"],
  ["#2347B5", "royal blue", 36, false, "#1F6B62"],
  ["#1C1B19", "black", 40, false, "#1F6B62"],
  ["#FFFFFF", "white", 64, false, "#F0E2C4"],
  ["#6B6E4E", "olive", 91, true, "#6B6E3E"],
  ["#E0267D", "hot pink", 44, false, "#A8452A"],
  ["#8E8B86", "grey", 53, false, "#6B6E3E"],
];

describe("matchSeason", () => {
  it.each(FROM_THE_SERVICE)("scores %s (%s) as the service does", (color, colorName, score, isMatch, nearest) => {
    expect(matchSeason({ color, colorName }, SEASON)).toEqual({ score, isMatch, nearest });
  });

  it("says nothing about a colour it cannot read", () => {
    expect(matchSeason({ color: "oops", colorName: "red" }, SEASON)).toBeNull();
  });

  it("averages a look, and has no score for an empty one", () => {
    const look = [
      { color: "#D19A1E", colorName: "mustard" },
      { color: "#2347B5", colorName: "royal blue" },
    ];
    const [mustard, blue] = look.map((piece) => matchSeason(piece, SEASON)!.score);
    expect(matchLook(look, SEASON)).toBe(Math.round((mustard + blue) / 2));
    expect(matchLook([], SEASON)).toBeNull();
  });
});
