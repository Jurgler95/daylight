import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useTheme } from '@/lib/theme';

import { useSky } from './sky';

const W = 40;
const H = 34;

/**
 * The envelope in small, for lists and cards: closed with a dot of sun, or open with the letter
 * looking out. Both share one box, so rows line up. Decoration; the text next to it says the state.
 */
export function MiniEnvelope({ open = false, width = W }: { open?: boolean; width?: number }) {
  const { colors } = useTheme();
  const sky = useSky();
  const line = { stroke: colors.accent, strokeWidth: 1.4, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
  return (
    <Svg width={width} height={(width * H) / W} viewBox={`0 0 ${W} ${H}`} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {open ? (
        <>
          <Path d="M2 14.5 L18 2.6 Q20 1.2 22 2.6 L38 14.5 V20 H2 Z" fill={colors.accentSoft} {...line} />
          <Rect x={6.5} y={7} width={27} height={22} rx={2.5} fill={colors.surface} {...line} />
          <Path d="M11 12 H25 M11 16 H29" stroke={colors.textMuted} strokeWidth={1.4} strokeLinecap="round" />
          <Path d="M1.5 15.4 L18.4 24.4 Q20 25.2 21.6 24.4 L38.5 15.4 V29 Q38.5 33 34.5 33 H5.5 Q1.5 33 1.5 29 Z" fill={colors.accentSoft} {...line} />
        </>
      ) : (
        <>
          <Rect x={1.5} y={4.5} width={37} height={27} rx={5} fill={colors.accentSoft} {...line} />
          <Path d="M3 6.5 L17.8 18.2 Q20 19.9 22.2 18.2 L37 6.5" fill="none" {...line} />
          <Circle cx={20} cy={18.5} r={5.2} fill={sky.sun} stroke={sky.sunEdge} strokeWidth={1.2} />
        </>
      )}
    </Svg>
  );
}
