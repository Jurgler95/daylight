import { useId } from 'react';
import Svg, { ClipPath, Defs, G, Path } from 'react-native-svg';

import { LOGO_CENTER, RING, SPIRAL } from '@/components/ui/logoPaths';

import { crackPath } from './crack';
import { useSky } from './sky';

interface Props {
  size?: number;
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
export function SunSeal({ size = 64, half, part }: Props) {
  const sky = useSky();
  const id = `seal${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <Svg width={size} height={size} viewBox={`${FROM} ${FROM} ${BOX} ${BOX}`} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {half ? (
        <Defs>
          <ClipPath id={id}>
            <Path d={crackPath(BOX, half)} transform={toBox} />
          </ClipPath>
        </Defs>
      ) : null}
      <G clipPath={half ? `url(#${id})` : undefined}>
        {part === 'mark' ? null : (
          <>
            <Path d={RING.d} fill={sky.shade} fillOpacity={0.16} transform="translate(0 1.8)" />
            <Path d={RING.d} fill={sky.sun} stroke={sky.sunEdge} strokeWidth={1.8} strokeLinejoin="round" />
          </>
        )}
        {part === 'face' ? null : (
          <Path d={SPIRAL.d} stroke={sky.sunMark} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        )}
      </G>
    </Svg>
  );
}
