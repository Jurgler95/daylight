import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { LOGO_CENTER, RING } from '@/components/ui/logoPaths';

import { DRAWN_FONT_SCALE, usePost } from './post';

const D = 92;
const WAVES = 74;
export const POSTMARK_WIDTH = D + WAVES;

/** One wavy line from the circle to the right. */
const wave = (y: number, from: number) => `M${from} ${y} q6 -5 12 0 t12 0 t12 0 t12 0 t12 0 t12 0`;

/**
 * The postmark of an opened letter: the day it was written in the circle, the day it was opened under
 * the waves. Spoken as one sentence by the caller's `label`.
 */
export function Postmark({ written, opened, label }: { written: string; opened: string; label: string }) {
  const post = usePost();
  const text = { color: post.stamp };
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={label} style={styles.root}>
      <Svg width={POSTMARK_WIDTH} height={D} style={StyleSheet.absoluteFill}>
        <Circle cx={D / 2} cy={D / 2} r={D / 2 - 1.5} stroke={post.stamp} strokeWidth={2} fill="none" />
        <Circle cx={D / 2} cy={D / 2} r={D / 2 - 6} stroke={post.stamp} strokeWidth={1} fill="none" />
        <G transform={`translate(${D / 2} 21) scale(0.27) translate(${-LOGO_CENTER} ${-LOGO_CENTER})`}>
          <Path d={RING.d} stroke={post.stamp} strokeWidth={5} fill="none" />
        </G>
        {[20, 30, 40, 50].map((y, i) => (
          <Path key={y} d={wave(y, D - (i === 0 ? 7 : i === 3 ? 1 : 3))} stroke={post.stamp} strokeWidth={1.6} strokeLinecap="round" fill="none" />
        ))}
      </Svg>
      <View style={styles.written}>
        <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={DRAWN_FONT_SCALE} style={[styles.writtenText, text]}>
          {written}
        </Text>
      </View>
      <View style={styles.opened}>
        {/* Fixed in size: Android shrinks a line that hardly misses its room down to a scratch. */}
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} allowFontScaling={false} style={[styles.openedText, text]}>
          {opened}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { width: POSTMARK_WIDTH, height: D, transform: [{ rotate: '-8deg' }] },
  written: { position: 'absolute', left: 13, top: 31, width: D - 26, height: 44, alignItems: 'center', justifyContent: 'center' },
  writtenText: { fontFamily: 'serif', fontSize: 14, lineHeight: 18, fontWeight: '700', textAlign: 'center' },
  opened: { position: 'absolute', left: D, top: 57, width: WAVES + 8, height: 22, justifyContent: 'center' },
  openedText: { fontFamily: 'serif', fontSize: 12, lineHeight: 16, fontWeight: '700' },
});
