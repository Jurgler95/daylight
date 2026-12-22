import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { usePost } from './post';

const W = 40;
const H = 34;

/**
 * The envelope in small, for lists and cards: closed with a dot of wax, or open with the letter
 * looking out. Both share one box, so rows line up. Decoration; the text next to it says the state.
 */
export function MiniEnvelope({ open = false, width = W }: { open?: boolean; width?: number }) {
  const post = usePost();
  return (
    <Svg width={width} height={(width * H) / W} viewBox={`0 0 ${W} ${H}`} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {open ? (
        <>
          <Path d="M2 14.5 L18.6 2.2 Q20 1.2 21.4 2.2 L38 14.5 V20 H2 Z" fill={post.envelopeInside} />
          <Rect x={6} y={6.5} width={28} height={22} rx={1.5} fill={post.paper} stroke={post.paperLine} strokeWidth={0.8} />
          <Path d="M10 11.5 H26 M10 15 H30" stroke={post.inkSoft} strokeWidth={1.1} strokeLinecap="round" />
          <Path d="M1 15.6 Q1 14 2.4 14.9 L18.6 24.6 Q20 25.4 21.4 24.6 L37.6 14.9 Q39 14 39 15.6 V30 Q39 33 36 33 H4 Q1 33 1 30 Z" fill={post.envelope} stroke={post.paperLine} strokeWidth={0.6} />
        </>
      ) : (
        <>
          <Rect x={1} y={5} width={38} height={26} rx={3} fill={post.envelope} stroke={post.envelopeInside} strokeWidth={0.8} />
          <Path d="M2.6 30 L16.5 18.6 M37.4 30 L23.5 18.6" stroke={post.envelopeInside} strokeWidth={1} strokeLinecap="round" />
          <Path d="M2.4 6 L18.4 19.4 Q20 20.7 21.6 19.4 L37.6 6" fill={post.envelope} stroke={post.envelopeInside} strokeWidth={1.2} strokeLinejoin="round" />
          <Circle cx={20} cy={19} r={5} fill={post.wax} stroke={post.waxRim} strokeWidth={0.8} />
          <Circle cx={20} cy={19} r={2.4} fill="none" stroke={post.waxMark} strokeWidth={0.9} />
        </>
      )}
    </Svg>
  );
}
