// The colour vocabulary the wardrobe speaks.
//
// Lives here rather than inside the Add Piece screen because three things need
// it: the form's picker, the photo-analysis request, which sends the list to
// the service so Gemini's free-form hex can be snapped to one of these, and the
// colour seasons, which work out which of these suit each type.
//
// A colour missing here is a garment recorded as something it is not: with only
// the ten neutrals this started with, a red kurta was saved as tan.

export interface Swatch {
  hex: string;
  name: string;
}

export const SWATCHES: Swatch[] = [
  { hex: "#FFFFFF", name: "white" },
  { hex: "#F1E9DA", name: "cream" },
  { hex: "#D8D2C4", name: "stone" },
  { hex: "#C4C6C8", name: "silver" },
  { hex: "#8E8B86", name: "grey" },
  { hex: "#3A3A3A", name: "charcoal" },
  { hex: "#1C1B19", name: "black" },

  { hex: "#6B4A32", name: "brown" },
  { hex: "#A9784F", name: "tan" },
  { hex: "#B08968", name: "camel" },
  { hex: "#B98B3E", name: "gold" },
  { hex: "#D19A1E", name: "mustard" },
  { hex: "#F4CF4B", name: "yellow" },
  { hex: "#E0752D", name: "orange" },
  { hex: "#A8452A", name: "rust" },

  { hex: "#F5B895", name: "peach" },
  { hex: "#F0705E", name: "coral" },
  { hex: "#C8202F", name: "red" },
  { hex: "#6E1A2D", name: "maroon" },
  { hex: "#F4B6C8", name: "baby pink" },
  { hex: "#E0267D", name: "hot pink" },
  { hex: "#A8728A", name: "mauve" },
  { hex: "#6B2545", name: "plum" },
  { hex: "#6A3D9A", name: "purple" },
  { hex: "#BFA6DB", name: "lilac" },

  { hex: "#8FC1E8", name: "sky blue" },
  { hex: "#2347B5", name: "royal blue" },
  { hex: "#4A5A78", name: "denim" },
  { hex: "#3B4A6B", name: "indigo" },
  { hex: "#1D2A4D", name: "navy" },

  { hex: "#0F7C80", name: "teal" },
  { hex: "#A8DCC5", name: "mint" },
  { hex: "#8A9A80", name: "sage" },
  { hex: "#6B6E4E", name: "olive" },
  { hex: "#3E9B4F", name: "green" },
  { hex: "#0E7A55", name: "emerald" },
  { hex: "#123F2E", name: "bottle green" },
];
