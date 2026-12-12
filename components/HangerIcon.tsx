import Svg, { Path } from "react-native-svg";

/** A clothes hanger in the same line style as the tab icons. */
export function HangerIcon({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M9.8 5.6a2.3 2.3 0 1 1 3.4 2c-.8.5-1.2 1-1.2 1.9v.5m0 0-8.4 6.1c-1.1.8-.5 2.5.8 2.5h15.2c1.3 0 1.9-1.7.8-2.5L12 10Z"
        stroke={color}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
