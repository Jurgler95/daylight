import { useTranslation } from 'react-i18next';
import Svg, { Circle, G, Path, Text as SvgText, TSpan } from 'react-native-svg';

import { useTheme } from '@/lib/theme';

import { HOURS, LOGO_CENTER, LOGO_COLORS, RING, SPIRAL, SUN } from './logoPaths';

/** Half the visible part of the adaptive icon grid: the round launcher icon ends here. */
const RADIUS = 36;

/** Ring, hour dots, spiral and sun of the logo in the 108 grid, in the given colours. */
export function LogoShapes({ mark, sun }: { mark: string; sun: string }) {
  return (
    <G>
      <Path d={RING.d} stroke={mark} strokeWidth={RING.width} strokeLinejoin="round" fill="none" />
      {HOURS.map((hour, i) => (
        <Circle key={i} cx={hour.cx} cy={hour.cy} r={hour.r} fill={mark} opacity={hour.opacity} />
      ))}
      <Path d={SPIRAL.d} stroke={mark} strokeWidth={SPIRAL.width} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Circle cx={SUN.cx} cy={SUN.cy} r={SUN.r} fill={sun} />
    </G>
  );
}

/**
 * The app logo as the round launcher shows it: petrol disc, cream ring and spiral, amber sun.
 * Decorative next to the app name, so it is hidden from assistive technology.
 */
export function Logo({ size = 72 }: { size?: number }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`${LOGO_CENTER - RADIUS} ${LOGO_CENTER - RADIUS} ${RADIUS * 2} ${RADIUS * 2}`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Circle cx={LOGO_CENTER} cy={LOGO_CENTER} r={RADIUS} fill={LOGO_COLORS.background} />
      <LogoShapes mark={LOGO_COLORS.mark} sun={LOGO_COLORS.sun} />
    </Svg>
  );
}

/**
 * Logo and app name, with a smaller line below saying where to get the app, for inside an `Svg`
 * that is shared as a picture (year in pixels, story cards), so whoever sees it can find Daylight
 * ("Daylight" alone finds many other apps). `gap` is the room between logo and text, `lift` how far
 * the middle between both baselines sits below the logo's middle.
 */
export function LogoFooter({ x, y, size, fontSize, gap, lift }: { x: number; y: number; size: number; fontSize: number; gap: number; lift: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const textX = x + size + gap;
  const line = fontSize * 1.15;
  const first = y + size / 2 + lift - line / 2;
  return (
    <>
      <G transform={`translate(${x} ${y}) scale(${size / (RADIUS * 2)}) translate(${RADIUS - LOGO_CENTER} ${RADIUS - LOGO_CENTER})`}>
        <Circle cx={LOGO_CENTER} cy={LOGO_CENTER} r={RADIUS} fill={LOGO_COLORS.background} />
        <LogoShapes mark={LOGO_COLORS.mark} sun={LOGO_COLORS.sun} />
      </G>
      <SvgText x={textX} y={first} fontSize={fontSize} fill={colors.textMuted}>
        <TSpan fontWeight="bold" fill={colors.text}>
          Daylight
        </TSpan>
        {` · ${t('insights.pixels.footer')}`}
        <TSpan x={textX} dy={line} fontSize={fontSize * 0.8}>
          {t('insights.pixels.footerStores')}
        </TSpan>
      </SvgText>
    </>
  );
}
