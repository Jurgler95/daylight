import { memo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import type { MoodLevel } from '@/db/schema';
import { useTheme, type Theme } from '@/lib/theme';

/**
 * The background of a summary (V5), shared by the overview on screen and every story card: the soft
 * colour of the most common mood at the top, the second most common in the middle, then the page.
 * Without moods it is the glow of every screen. Text on it only ever uses `text` and `textMuted`;
 * `share.test.tsx` checks both against every step of every way it can run, light and dark.
 */
export function groundStops(tones: readonly MoodLevel[], { colors, mood }: Theme): [string, string, string] {
  const [first, second] = tones;
  if (!first) return [colors.glow, colors.glow, colors.background];
  return [mood[first].soft, mood[second ?? first].soft, colors.background];
}

/** Where the three colours sit along the gradient. */
export const GROUND_OFFSETS = [0, 0.6, 1] as const;

/** The gradient as SVG definition, slightly diagonal from the top left; put it into a `Defs`. */
export function GroundGradient({ id, tones }: { id: string; tones: readonly MoodLevel[] }) {
  const stops = groundStops(tones, useTheme());
  return (
    <LinearGradient id={id} x1="0" y1="0" x2="0.35" y2="1">
      {stops.map((color, i) => (
        <Stop key={i} offset={GROUND_OFFSETS[i]} stopColor={color} />
      ))}
    </LinearGradient>
  );
}

/**
 * The gradient filling its parent, behind the content. Drawn once with react-native-svg (no new
 * package) and only redrawn when the moods, the theme or its size change, never while scrolling.
 * It measures its parent and draws in numbers: with "100%" Android kept the size of the first
 * layout, so the gradient ended short of the card's right and bottom edge.
 */
export const MoodGround = memo(function MoodGround({ tones }: { tones: readonly MoodLevel[] }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={({ nativeEvent: { layout } }) => {
        if (layout.width !== size.width || layout.height !== size.height) setSize({ width: layout.width, height: layout.height });
      }}
    >
      {/* "100%" only until the first layout is known, so there is never a frame without colour. */}
      <Svg testID="mood-ground" width={size.width || '100%'} height={size.height || '100%'}>
        <Defs>
          <GroundGradient id="summary-ground" tones={tones} />
        </Defs>
        <Rect x={0} y={0} width={size.width || '100%'} height={size.height || '100%'} fill="url(#summary-ground)" />
      </Svg>
    </View>
  );
});
