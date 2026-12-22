import { useId } from 'react';
import Svg, { ClipPath, Defs, G, Path } from 'react-native-svg';

import { LOGO_CENTER, RING } from '@/components/ui/logoPaths';

import { usePost } from './post';
import { crackPath, WAX_REACH, waxPath } from './wax';

interface Props {
  size?: number;
  /** Only the part left or right of the crack. */
  half?: 'left' | 'right';
  /** Without the ring of the logo: wax that was not pressed yet. */
  blank?: boolean;
}

/** Room below and beside the wax for its own small shadow. */
const PAD = 0.05;
/** The ring of the logo reaches this far from its middle in the logo's grid. */
const RING_REACH = 31;

/** Red sealing wax with the wavy ring of the logo pressed into it. Decoration, never spoken. */
export function WaxSeal({ size = 64, half, blank }: Props) {
  const post = usePost();
  const id = `seal${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const c = size / 2;
  const r = (c * (1 - PAD * 2)) / WAX_REACH;
  const ring = (r * 0.56) / RING_REACH;
  const outline = waxPath(r, c, c);
  return (
    <Svg width={size} height={size} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {half ? (
        <Defs>
          <ClipPath id={id}>
            <Path d={crackPath(size, half)} />
          </ClipPath>
        </Defs>
      ) : null}
      <G clipPath={half ? `url(#${id})` : undefined}>
        <Path d={waxPath(r, c, c + size * 0.035)} fill="#000000" fillOpacity={0.2} />
        <Path d={outline} fill={post.wax} stroke={post.waxRim} strokeWidth={size * 0.022} />
        {/* Light from the lamp on the raised edge, up on the right. */}
        <Path
          d={arc(c, r * 0.86, -78, -8)}
          stroke="#FFFFFF"
          strokeOpacity={0.32}
          strokeWidth={size * 0.035}
          strokeLinecap="round"
          fill="none"
        />
        {blank ? null : (
          <>
            <Path d={circle(c, r * 0.72)} fill={post.waxDisc} stroke={post.waxRim} strokeWidth={size * 0.012} />
            <Path d={arc(c, r * 0.7, 150, 300)} stroke="#000000" strokeOpacity={0.22} strokeWidth={size * 0.025} strokeLinecap="round" fill="none" />
            <G transform={`translate(${c} ${c}) scale(${ring}) translate(${-LOGO_CENTER} ${-LOGO_CENTER})`}>
              <Path d={RING.d} stroke={post.waxMark} strokeWidth={4.2} strokeLinejoin="round" fill="none" />
            </G>
          </>
        )}
      </G>
    </Svg>
  );
}

function circle(c: number, r: number): string {
  return `M${c - r} ${c} a${r} ${r} 0 1 0 ${r * 2} 0 a${r} ${r} 0 1 0 ${-r * 2} 0 Z`;
}

function arc(c: number, r: number, from: number, to: number): string {
  const at = (deg: number) => `${(c + r * Math.cos((deg * Math.PI) / 180)).toFixed(2)} ${(c + r * Math.sin((deg * Math.PI) / 180)).toFixed(2)}`;
  return `M${at(from)} A${r} ${r} 0 0 1 ${at(to)}`;
}
