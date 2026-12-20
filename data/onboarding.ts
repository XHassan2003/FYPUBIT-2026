export interface OnboardingSlide {
  id: string;
  kicker: string;
  title: string;
  /** Second line of the heading, set in italic. */
  titleAccent: string;
  description: string;
  image: number;
  /** Read out in place of the photograph. */
  alt: string;
}

// Copy comes from the Magic Patterns design; the photographs are the
// ones Magic Patterns generated for it (see the README). They are bundled so the first launch
// does not depend on the network.
export const onboardingSlides: OnboardingSlide[] = [
  {
    id: "discover",
    kicker: "The collections",
    title: "Discover",
    titleAccent: "your style.",
    description: "The season’s defining pieces and curated edits, chosen for how you actually dress.",
    image: require("@/assets/images/onboarding/discover.jpg"),
    alt: "A young woman choosing block-print fabric at a market stall in Lahore",
  },
  {
    id: "personal",
    kicker: "Your stylist",
    title: "Fashion made",
    titleAccent: "personal.",
    description: "Recommendations and outfit inspiration shaped around your wardrobe, your colours and your day.",
    image: require("@/assets/images/onboarding/personal.jpg"),
    alt: "A young man taking a mirror selfie in a cream knit and baggy trousers",
  },
  {
    id: "elevate",
    kicker: "Your wardrobe",
    title: "Elevate",
    titleAccent: "your wardrobe.",
    description: "Explore new pairings, try looks on yourself, and find the style that is unmistakably yours.",
    image: require("@/assets/images/onboarding/elevate.jpg"),
    alt: "Friends in shalwar kameez and embroidered kurtas on a rooftop at Eid evening",
  },
];
