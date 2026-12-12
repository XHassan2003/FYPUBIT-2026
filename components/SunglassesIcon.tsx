import Svg, { Path } from "react-native-svg";

/** Sunglasses in the same line style as the tab icons: fashion for anyone. */
export function SunglassesIcon({ size, color, strokeWidth = 1.6 }: { size: number; color: string; strokeWidth?: number }) {
  const line = { stroke: color, strokeWidth, strokeLinecap: "round", strokeLinejoin: "round" } as const;

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {/* Filled lenses: in outline these read as reading glasses. */}
      <Path d="M2 10h8.5l-.6 3.6a3.4 3.4 0 0 1-3.4 2.9 3.8 3.8 0 0 1-3.8-3.3z" fill={color} {...line} />
      <Path d="M13.5 10H22l-.7 3.2a3.8 3.8 0 0 1-3.8 3.3 3.4 3.4 0 0 1-3.4-2.9z" fill={color} {...line} />
      <Path d="M10.5 10.7c.9-.7 2.1-.7 3 0M2 10l2.5-4M22 10l-2.5-4" {...line} />
    </Svg>
  );
}
