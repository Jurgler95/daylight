import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useId } from 'react';

import { DRAWN_FONT_SCALE, usePost } from './post';
import { WaxSeal } from './WaxSeal';

/** Drawn on this grid, wide to high 1.45 to 1, and scaled to the width asked for. */
const W = 290;
const H = 200;
export const ENVELOPE_RATIO = W / H;
/** How far down the closed flap reaches. */
const FLAP = 0.58;
export const SEAL_SIZE = 64;

/** Width of the envelope on this screen: never higher than 38 percent of it, so a low screen still shows what stands below. */
export function useEnvelopeWidth(): number {
  const { width, height } = useWindowDimensions();
  return Math.min(width - 64, 320, height * 0.38 * ENVELOPE_RATIO);
}

/** Where the seal sits, on the tip of the flap; from the top left corner of an envelope of `width`. */
export function sealPosition(width: number): { left: number; top: number } {
  const tip = (width / ENVELOPE_RATIO) * FLAP;
  return { left: (width - SEAL_SIZE) / 2, top: tip - SEAL_SIZE * 0.62 };
}

const FLAP_PATH = `M10 0 H${W - 10} Q${W} 0 ${W} 9 L${W / 2 + 13} ${H * FLAP - 8} Q${W / 2} ${H * FLAP + 5} ${W / 2 - 13} ${H * FLAP - 8} L0 9 Q0 0 10 0 Z`;
/** The same flap turned up, above the envelope: its tip points away from it. */
const OPEN_FLAP_PATH = `M10 ${H * FLAP} H${W - 10} Q${W} ${H * FLAP} ${W} ${H * FLAP - 9} L${W / 2 + 13} 8 Q${W / 2} -5 ${W / 2 - 13} 8 L0 ${H * FLAP - 9} Q0 ${H * FLAP} 10 ${H * FLAP} Z`;
const NOTCH = H * 0.5;
const POCKET_PATH = `M0 8 Q0 2 6 6 L${W / 2 - 8} ${NOTCH} Q${W / 2} ${NOTCH + 5} ${W / 2 + 8} ${NOTCH} L${W - 6} 6 Q${W} 2 ${W} 8 V${H - 10} Q${W} ${H} ${W - 10} ${H} H10 Q0 ${H} 0 ${H - 10} Z`;
/** The lower flap, folded over the two at the sides. */
const LOWER_PATH = `M4 ${H - 3} L${W / 2 - 14} ${H * 0.55} Q${W / 2} ${H * 0.5} ${W / 2 + 14} ${H * 0.55} L${W - 4} ${H - 3} Q${W - 7} ${H} ${W - 10} ${H} H10 Q7 ${H} 4 ${H - 3} Z`;

function Layer({ width, children }: { width: number; children: React.ReactNode }) {
  return (
    <Svg width={width} height={width / ENVELOPE_RATIO} viewBox={`0 0 ${W} ${H}`} style={StyleSheet.absoluteFill}>
      {children}
    </Svg>
  );
}

/** The inside, behind the letter. */
export function EnvelopeInside({ width }: { width: number }) {
  const post = usePost();
  return (
    <Layer width={width}>
      <Rect width={W} height={H} rx={10} fill={post.envelopeInside} />
      <Path d={`M0 10 Q0 0 10 0 H${W - 10} Q${W} 0 ${W} 10 V26 H0 Z`} fill="#000000" fillOpacity={0.07} />
    </Layer>
  );
}

/** The front the letter slides into, with its notch and folds. */
export function EnvelopePocket({ width }: { width: number }) {
  const post = usePost();
  const id = `pocket${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <Layer width={width}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.14} />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Path d={POCKET_PATH} fill={post.envelope} />
      <Path d={POCKET_PATH} fill="#000000" fillOpacity={0.05} />
      {/* The edge of the lower flap casts a hint of shadow on the sides. */}
      <Path d={LOWER_PATH} fill="#000000" fillOpacity={0.07} transform="translate(0 -2.5)" />
      <Path d={LOWER_PATH} fill={post.envelope} />
      <Path d={LOWER_PATH} fill={`url(#${id})`} />
    </Layer>
  );
}

/** The flap, closed over the pocket. */
export function EnvelopeFlap({ width }: { width: number }) {
  const post = usePost();
  const id = `flap${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <Layer width={width}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0} />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0.2} />
        </LinearGradient>
      </Defs>
      <Path d={FLAP_PATH} fill="#000000" fillOpacity={0.06} transform="translate(0 6)" />
      <Path d={FLAP_PATH} fill="#000000" fillOpacity={0.1} transform="translate(0 2.5)" />
      <Path d={FLAP_PATH} fill={post.envelope} />
      <Path d={FLAP_PATH} fill={`url(#${id})`} />
    </Layer>
  );
}

/** The flap turned up; stands above the envelope, its lower edge on the upper edge of the envelope. */
export function EnvelopeOpenFlap({ width }: { width: number }) {
  const post = usePost();
  return (
    <Layer width={width}>
      <Path d={OPEN_FLAP_PATH} fill={post.envelopeInside} />
    </Layer>
  );
}

/** The day it opens, written low on the pocket. The same date stands as normal text below the envelope. */
export function EnvelopeDate({ width, text }: { width: number; text: string }) {
  const post = usePost();
  return (
    <View style={[styles.date, { bottom: (width / ENVELOPE_RATIO) * 0.09, left: width * 0.16, right: width * 0.16 }]}>
      <Text numberOfLines={2} adjustsFontSizeToFit maxFontSizeMultiplier={DRAWN_FONT_SCALE} style={[styles.dateText, { color: post.onEnvelope }]}>
        {text}
      </Text>
    </View>
  );
}

/** A closed envelope with its seal. A picture: whoever shows it says in words what it is. */
export function Envelope({ width, date }: { width: number; date?: string }) {
  return (
    <View
      style={[styles.envelope, { width, height: width / ENVELOPE_RATIO }]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <EnvelopeInside width={width} />
      <EnvelopePocket width={width} />
      <EnvelopeFlap width={width} />
      {date ? <EnvelopeDate width={width} text={date} /> : null}
      <View style={[styles.seal, sealPosition(width)]}>
        <WaxSeal size={SEAL_SIZE} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // A drawn shadow instead of `elevation`, which Android would show through while something fades.
  envelope: { borderRadius: 10, boxShadow: '0px 14px 28px rgba(0, 0, 0, 0.32)' },
  seal: { position: 'absolute' },
  date: { position: 'absolute', alignItems: 'center' },
  dateText: { fontFamily: 'serif', fontSize: 16, lineHeight: 21, textAlign: 'center' },
});
