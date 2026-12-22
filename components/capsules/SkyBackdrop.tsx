import { LinearGradient } from 'expo-linear-gradient';
import { useId } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient as SvgGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useTheme } from '@/lib/theme';

import { CLOUD_OPACITY, GLOW_OPACITY, GLOW_STEPS, SKY_STOPS, skyOf } from './sky';

/** Where the clouds hang: left and top as shares of the screen, width in points. */
const CLOUDS = [
  { left: 0.62, top: 0.13, width: 190, opacity: 1 },
  { left: -0.14, top: 0.2, width: 150, opacity: 0.6 },
  { left: -0.2, top: 0.7, width: 230, opacity: 0.85 },
  { left: 0.7, top: 0.82, width: 170, opacity: 0.7 },
] as const;

/** A cloud on a 200 by 80 grid: round tops that fade out below, one outline so nothing overlaps. */
const CLOUD = 'M28 72 a22 22 0 0 1 2 -44 a26 26 0 0 1 28 -8 a36 36 0 0 1 64 -2 a30 30 0 0 1 42 16 a19.5 19.5 0 0 1 8 38 Z';

/** The sky behind an envelope, day or evening with the scheme: a few still clouds, nothing that moves. Decoration. */
export function SkyBackdrop() {
  const { scheme } = useTheme();
  const sky = skyOf(scheme);
  const { width, height } = useWindowDimensions();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <LinearGradient colors={sky.sky} locations={SKY_STOPS} style={StyleSheet.absoluteFill} />
      {CLOUDS.map((cloud) => (
        <Svg
          key={cloud.top}
          width={cloud.width}
          height={cloud.width * 0.4}
          viewBox="0 0 200 80"
          style={{ position: 'absolute', left: cloud.left * width, top: cloud.top * height }}
        >
          <Defs>
            <SvgGradient id="cloud" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0.3" stopColor={sky.cloud} stopOpacity={CLOUD_OPACITY[scheme] * cloud.opacity} />
              <Stop offset="1" stopColor={sky.cloud} stopOpacity={0} />
            </SvgGradient>
          </Defs>
          <Path d={CLOUD} fill="url(#cloud)" />
        </Svg>
      ))}
    </View>
  );
}

/** Round light fading out to all sides, `size` across: the sunshine behind the envelope, or what a breaking seal sets free. */
export function Glow({ size, color, opacity }: { size: number; color?: string; opacity?: number }) {
  const { scheme } = useTheme();
  const id = `glow${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const sky = skyOf(scheme);
  const strength = opacity ?? GLOW_OPACITY[scheme];
  return (
    <Svg width={size} height={size} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" r="50%">
          {GLOW_STEPS.map(([offset, share]) => (
            <Stop key={offset} offset={offset} stopColor={color ?? (offset === 0 ? sky.glow : sky.glowEdge)} stopOpacity={strength * share} />
          ))}
        </RadialGradient>
      </Defs>
      <Rect width={size} height={size} fill={`url(#${id})`} />
    </Svg>
  );
}
