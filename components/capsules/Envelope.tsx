import { useId, type ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { typography, withAlpha } from '@/lib/theme';

import { useSky } from './sky';
import { Glow } from './SkyBackdrop';
import { SunSeal } from './SunSeal';

/** Drawn on this grid, wide to high 1.45 to 1, and scaled to the width asked for. */
const W = 290;
const H = 200;
export const ENVELOPE_RATIO = W / H;
/** How far down the closed flap reaches. */
export const FLAP = 0.58;
export const SEAL_SIZE = 72;
/** Radius of the corners and width of the blue edges, on the grid. */
const R = 16;
const EDGE = 2;
/** Dates drawn onto the envelope and the postmark grow no further; the same date stands as text nearby. */
export const DRAWN_FONT_SCALE = 1.2;

/** Width of the envelope on this screen: never higher than 38 percent of it, so a low screen still shows what stands below. */
export function useEnvelopeWidth(): number {
  const { width, height } = useWindowDimensions();
  return Math.min(width - 64, 320, height * 0.38 * ENVELOPE_RATIO);
}

/** Where the seal sits, on the tip of the flap; from the top left corner of an envelope of `width`. */
export function sealPosition(width: number): { left: number; top: number } {
  const tip = (width / ENVELOPE_RATIO) * FLAP;
  return { left: (width - SEAL_SIZE) / 2, top: tip - SEAL_SIZE * 0.6 };
}

// Every outline runs along the middle of its edge, half a line inside the box.
const L = EDGE / 2;
const RIGHT = W - L;
const BOTTOM = H - L;
const TIP = H * FLAP;
const FLAP_PATH = `M${R} ${L} H${W - R} Q${RIGHT} ${L} ${RIGHT - 1} ${R * 0.8} L${W / 2 + 14} ${TIP - 9} Q${W / 2} ${TIP + 3} ${W / 2 - 14} ${TIP - 9} L${L + 1} ${R * 0.8} Q${L} ${L} ${R} ${L} Z`;
/**
 * The same flap turned up, above the envelope: its tip points away from it. It stands on the straight
 * part of the upper edge, between the round corners, and is left open there: the edge of the envelope
 * is the fold, a line of its own would double it.
 */
const OPEN_FLAP_PATH = `M${R} ${TIP} L${W / 2 - 14} 9 Q${W / 2} -3 ${W / 2 + 14} 9 L${W - R} ${TIP}`;
const NOTCH = H * 0.5;
const POCKET_PATH = `M${L} ${R * 0.7} L${W / 2 - 10} ${NOTCH} Q${W / 2} ${NOTCH + 6} ${W / 2 + 10} ${NOTCH} L${RIGHT} ${R * 0.7} V${H - R} Q${RIGHT} ${BOTTOM} ${W - R} ${BOTTOM} H${R} Q${L} ${BOTTOM} ${L} ${H - R} Z`;
/** The lower fold over the two at the sides; its edges run to the corners. */
const LOWER_PATH = `M${R * 0.34} ${H - R * 0.36} L${W / 2 - 15} ${H * 0.565} Q${W / 2} ${H * 0.5} ${W / 2 + 15} ${H * 0.565} L${W - R * 0.34} ${H - R * 0.36}`;

/** Lies behind everything the envelope is drawn of: `Animated` parts sit above and below each other in this order. */
function Layer({ width, children }: { width: number; children: ReactNode }) {
  return (
    <Svg width={width} height={width / ENVELOPE_RATIO} viewBox={`0 0 ${W} ${H}`} style={styles.layer}>
      {children}
    </Svg>
  );
}

const useGradientId = (name: string) => `${name}${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

/** The shadow below the envelope, on its own so it can fade with it. */
export function EnvelopeShadow({ width }: { width: number }) {
  const sky = useSky();
  return (
    <View
      style={[styles.layer, { width, height: width / ENVELOPE_RATIO, borderRadius: (R * width) / W, boxShadow: `0px 12px 28px ${withAlpha(sky.shade, 0.26)}` }]}
    />
  );
}

/** The inside, behind the letter. */
export function EnvelopeInside({ width }: { width: number }) {
  const sky = useSky();
  return (
    <Layer width={width}>
      <Rect x={L} y={L} width={W - EDGE} height={H - EDGE} rx={R - L} fill={sky.envelopeInside} stroke={sky.envelopeEdge} strokeWidth={EDGE} />
    </Layer>
  );
}

/** The front the letter slides into, with its notch and folds. */
export function EnvelopePocket({ width }: { width: number }) {
  const sky = useSky();
  const id = useGradientId('pocket');
  return (
    <Layer width={width}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={sky.envelopeFold} />
          <Stop offset="1" stopColor={sky.envelope} />
        </LinearGradient>
      </Defs>
      <Path d={POCKET_PATH} fill={sky.envelope} stroke={sky.envelopeEdge} strokeWidth={EDGE} strokeLinejoin="round" />
      <Path d={LOWER_PATH} fill={`url(#${id})`} stroke={sky.envelopeEdge} strokeWidth={EDGE} strokeLinejoin="round" strokeLinecap="round" />
    </Layer>
  );
}

/** The flap, closed over the pocket. */
export function EnvelopeFlap({ width }: { width: number }) {
  const sky = useSky();
  const id = useGradientId('flap');
  return (
    <Layer width={width}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={sky.envelopeFold} />
          <Stop offset="1" stopColor={sky.envelope} />
        </LinearGradient>
      </Defs>
      <Path d={FLAP_PATH} fill={sky.shade} fillOpacity={0.05} transform="translate(0 5)" />
      <Path d={FLAP_PATH} fill={sky.shade} fillOpacity={0.07} transform="translate(0 2.5)" />
      <Path d={FLAP_PATH} fill={`url(#${id})`} stroke={sky.envelopeEdge} strokeWidth={EDGE} strokeLinejoin="round" />
    </Layer>
  );
}

/** The flap turned up, seen from inside; its lower edge is the fold, `FLAP` of the height down. */
export function EnvelopeOpenFlap({ width }: { width: number }) {
  const sky = useSky();
  return (
    <Layer width={width}>
      <Path d={OPEN_FLAP_PATH} fill={sky.envelopeInside} stroke={sky.envelopeEdge} strokeWidth={EDGE} strokeLinejoin="round" />
    </Layer>
  );
}

/** Only the shape of the flap in a deeper blue, laid over it while it turns away from the light; the navy of the shadows would turn it grey. */
export function FlapShade({ width, open }: { width: number; open: boolean }) {
  const sky = useSky();
  return (
    <Layer width={width}>
      <Path d={open ? OPEN_FLAP_PATH : FLAP_PATH} fill={sky.envelopeEdge} />
    </Layer>
  );
}

/** The day it opens, written low on the pocket. The same date stands as normal text below the envelope. */
export function EnvelopeDate({ width, text }: { width: number; text: string }) {
  const sky = useSky();
  return (
    <View style={[styles.date, { bottom: (width / ENVELOPE_RATIO) * 0.085, left: width * 0.18, right: width * 0.18 }]}>
      <Text numberOfLines={2} adjustsFontSizeToFit maxFontSizeMultiplier={DRAWN_FONT_SCALE} style={[styles.dateText, { color: sky.onEnvelope }]}>
        {text}
      </Text>
    </View>
  );
}

/** How wide the sunshine is, in widths of the envelope. */
const GLOW_WIDTH = 2.1;

/** The sunshine behind the envelope, its middle on the seal. */
export function EnvelopeGlow({ width }: { width: number }) {
  const size = width * GLOW_WIDTH;
  return (
    <View style={[styles.layer, { left: (width - size) / 2, top: (width / ENVELOPE_RATIO - size) / 2 }]} pointerEvents="none">
      <Glow size={size} />
    </View>
  );
}

/** A closed envelope with its seal in the sunshine. A picture: whoever shows it says in words what it is. */
export function Envelope({ width, date }: { width: number; date: string }) {
  return (
    <View style={{ width, height: width / ENVELOPE_RATIO }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <EnvelopeGlow width={width} />
      <EnvelopeShadow width={width} />
      <EnvelopeInside width={width} />
      <EnvelopePocket width={width} />
      <EnvelopeFlap width={width} />
      <EnvelopeDate width={width} text={date} />
      <View style={[styles.layer, sealPosition(width)]}>
        <SunSeal size={SEAL_SIZE} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', top: 0, left: 0 },
  date: { position: 'absolute', alignItems: 'center' },
  dateText: { ...typography.label, fontSize: 15, lineHeight: 20, textAlign: 'center' },
});
