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

// Copy and photography come from the Magic Patterns design. The photos are
// bundled so the first launch does not depend on the network.
export const onboardingSlides: OnboardingSlide[] = [
  {
    id: "discover",
    kicker: "The collections",
    title: "Discover",
    titleAccent: "your style.",
    description: "The season’s defining pieces and curated edits, chosen for how you actually dress.",
    image: require("@/assets/images/onboarding/discover.jpg"),
    alt: "A model in a tailored black coat walking through minimalist architecture",
  },
  {
    id: "personal",
    kicker: "Your stylist",
    title: "Fashion made",
    titleAccent: "personal.",
    description: "Recommendations and outfit inspiration shaped around your wardrobe, your colours and your day.",
    image: require("@/assets/images/onboarding/personal.jpg"),
    alt: "A close crop of a cream silk blouse beneath a beige trench coat",
  },
  {
    id: "elevate",
    kicker: "Your wardrobe",
    title: "Elevate",
    titleAccent: "your wardrobe.",
    description: "Explore new pairings, try looks on yourself, and find the style that is unmistakably yours.",
    image: require("@/assets/images/onboarding/elevate.jpg"),
    alt: "A curated wardrobe rail of black, white and camel garments",
  },
];
