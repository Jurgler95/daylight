import { useId } from 'react';
import Svg, { Circle, ClipPath, Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';

import { HOURS, LOGO_CENTER, RING, SPIRAL } from '@/components/ui/logoPaths';

import { crackPath } from './crack';
import { useSky } from './sky';

interface Props {
  size: number;
  /** Only the part left or right of the crack. */
  half?: 'left' | 'right';
  /** The sun before the spiral is pressed into it, or the spiral alone. */
  part?: 'face' | 'mark';
}

/** The box around the wavy edge in the logo's grid, with a little room for the shadow. */
const BOX = 66;
const FROM = LOGO_CENTER - BOX / 2;
/** Where the crack is cut is told in shares of the box. */
const toBox = `translate(${FROM} ${FROM})`;

/** The seal: a small sun, its edge the wavy ring of the logo, the spiral of the logo pressed into it. Decoration, never spoken. */
export function SunSeal({ size, half, part }: Props) {
  const sky = useSky();
  const id = `seal${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <Svg width={size} height={size} viewBox={`${FROM} ${FROM} ${BOX} ${BOX}`} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Defs>
        {half ? (
          <ClipPath id={id}>
            <Path d={crackPath(BOX, half)} transform={toBox} />
          </ClipPath>
        ) : null}
        <LinearGradient id={`${id}Wax`} x1="25%" y1="0%" x2="75%" y2="100%">
          <Stop offset="0" stopColor={sky.light} />
          <Stop offset="0.52" stopColor={sky.sun} />
          <Stop offset="1" stopColor={sky.sunEdge} />
        </LinearGradient>
      </Defs>
      <G clipPath={half ? `url(#${id})` : undefined}>
        {part === 'mark' ? null : (
          <>
            <Path d={RING.d} fill={sky.shade} fillOpacity={0.16} transform="translate(0 1.8)" />
            <Path d={RING.d} fill={`url(#${id}Wax)`} stroke={sky.sunEdge} strokeWidth={1.3} strokeLinejoin="round" />
            <Circle cx={54} cy={54} r={20.5} fill={sky.sun} stroke={sky.light} strokeWidth={1.2} />
            {HOURS.map(({ cx, cy, r, opacity }, i) => (
              <Circle key={i} cx={cx} cy={cy} r={r} fill={sky.sunMark} fillOpacity={opacity * 0.68} />
            ))}
          </>
        )}
        {part === 'face' ? null : (
          <Path transform="translate(54 54) scale(0.9) translate(-54 -54)" d={SPIRAL.d} stroke={sky.sunMark} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        )}
      </G>
    </Svg>
  );
}
