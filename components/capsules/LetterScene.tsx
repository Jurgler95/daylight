import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue, type SharedValue } from 'react-native-reanimated';

import Svg, { Path } from 'react-native-svg';

import { spacing } from '@/lib/theme';

import {
  ENVELOPE_RATIO,
  EnvelopeDate,
  EnvelopeFlap,
  EnvelopeGlow,
  EnvelopeInside,
  EnvelopeOpenFlap,
  EnvelopePocket,
  EnvelopeShadow,
  FLAP,
  FlapShade,
  SEAL_SIZE,
  sealPosition,
} from './Envelope';
import { FoldedLetter, useLetterSize } from './FoldedLetter';
import { Hinge } from './Hinge';
import { useBarHeight } from './LetterBar';
import { openPose, sealPose, WAITING, type Places, type Pose } from './script';
import { useSky } from './sky';
import { Glow } from './SkyBackdrop';
import { SunSeal } from './SunSeal';
import type { Scene } from './useScene';

interface Props {
  scene: Scene;
  /** Which of the two scenes this envelope plays. */
  kind: 'seal' | 'open';
  width: number;
  date: string;
  /** What stands on the letter; null while there is none to show, and again once the scene is over. */
  letter: ReactNode | null;
  pose: SharedValue<Pose>;
  /** Told the places once they are measured. */
  onPlaces: (places: Places) => void;
}

/** How dark the flap gets while it stands upright. */
const FLAP_SHADE = 0.5;
/** The light of the breaking sun, in widths of the envelope. */
const LIGHT_WIDTH = 1.5;

/** The picture of the scene at every moment; outside of it, a closed envelope. */
export function useLetterPose(scene: Scene, kind: 'seal' | 'open') {
  const [places, setPlaces] = useState<Places | null>(null);
  const { clock, script } = scene;
  const { duration } = script;
  const pose = useDerivedValue<Pose>(() => {
    if (!places) return WAITING[kind];
    return kind === 'seal' ? sealPose(clock.value * duration, places) : openPose(clock.value * duration, places);
  }, [places, kind, duration]);
  return { pose, setPlaces };
}

/**
 * The envelope as a stage: every layer is its own view in a fixed order, and only position, turn and
 * opacity change. The letter lies between the inside and the pocket, the flap is drawn twice, turned
 * up behind the letter and closed before the pocket.
 */
export function LetterScene({ scene, kind, width, date, letter, pose, onPlaces }: Props) {
  const box = useRef<View>(null);
  const sky = useSky();
  const screen = useWindowDimensions();
  const barHeight = useBarHeight();
  const size = useLetterSize();
  const height = width / ENVELOPE_RATIO;
  const flapHeight = height * FLAP;
  const { stage, run } = scene;
  const staged = scene.phase === 'running' && letter !== null;

  // Measured before the first frame is drawn, so the letter never shows in the wrong place.
  useLayoutEffect(() => {
    if (!staged) return;
    const own = box.current?.getBoundingClientRect?.();
    const all = stage.current?.getBoundingClientRect?.();
    const middle = own && all ? own.top + own.height / 2 - all.top : screen.height / 2;
    const fit = (width - 24) / size.width;
    const folded = (size.height * fit) / 3;
    onPlaces({
      outside: (kind === 'seal' ? screen.height / 2 : barHeight + spacing.lg + size.height / 2) - middle,
      above: -(height + folded) / 2 - 6,
      inside: -height * 0.12,
      fit,
    });
    // Two frames for everything to be drawn once, then the clock starts.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(run);
    });
    return () => cancelAnimationFrame(frame);
    // Once, when the letter comes on; the screen does not turn within two seconds.
  }, [staged]); // eslint-disable-line react-hooks/exhaustive-deps

  const body = useAnimatedStyle(() => ({
    opacity: pose.value.envelopeOpacity,
    transform: [{ translateY: pose.value.envelopeY }, { scale: pose.value.envelopeScale }],
  }));
  const glow = useAnimatedStyle(() => ({ opacity: pose.value.glow, transform: [{ scale: 0.8 + 0.2 * pose.value.glow }] }));
  const sheet = useAnimatedStyle(() => ({
    opacity: pose.value.letterOpacity,
    transform: [{ translateY: pose.value.letterY }, { scale: pose.value.letterScale }],
  }));
  const flap = useDerivedValue(() => 1 - pose.value.flap);
  const shade = useAnimatedStyle(() => ({ opacity: FLAP_SHADE * Math.sin(pose.value.flap * Math.PI) }));
  const seal = useAnimatedStyle(() => ({ opacity: pose.value.sealOpacity, transform: [{ scale: pose.value.sealScale }] }));
  const mark = useAnimatedStyle(() => ({ opacity: pose.value.mark }));
  const left = useAnimatedStyle(() => half(pose.value, -1));
  const right = useAnimatedStyle(() => half(pose.value, 1));
  const light = useAnimatedStyle(() => ({ opacity: pose.value.lightOpacity, transform: [{ scale: 0.15 + 0.85 * pose.value.light }] }));
  const rays = useAnimatedStyle(() => {
    // Follow the existing clock so skipping the scene also skips the flash.
    const t = kind === 'open' ? pose.value.light : pose.value.words;
    return { opacity: 0.9 * Math.sin(Math.PI * t), transform: [{ scale: 0.72 + 0.36 * t }] };
  });
  const day = useAnimatedStyle(() => ({ opacity: pose.value.date }));

  const at = sealPosition(width);
  const lightSize = width * LIGHT_WIDTH;
  const middleOfSeal = { x: at.left + SEAL_SIZE / 2, y: at.top + SEAL_SIZE / 2 };
  /** The flap lies in the upper part of its picture; the hinge cuts the rest off, which is empty. */
  const side = (picture: ReactNode, open: boolean) => (
    <>
      {picture}
      <Animated.View style={[styles.layer, shade]}>
        <FlapShade width={width} open={open} />
      </Animated.View>
    </>
  );

  return (
    <View ref={box} collapsable={false} style={{ width, height }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Animated.View style={[StyleSheet.absoluteFill, glow]}>
        <EnvelopeGlow width={width} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, body]}>
        <EnvelopeShadow width={width} />
        <Hinge height={flapHeight} at={0} from="above" turn={flap} front={side(<EnvelopeOpenFlap width={width} />, true)} />
        <EnvelopeInside width={width} />
      </Animated.View>

      {letter ? (
        <Animated.View style={[styles.layer, { left: (width - size.width) / 2, top: (height - size.height) / 2 }, sheet]}>
          <FoldedLetter pose={pose}>{letter}</FoldedLetter>
        </Animated.View>
      ) : null}

      <Animated.View style={[StyleSheet.absoluteFill, body]}>
        <EnvelopePocket width={width} />
        <Animated.View style={[StyleSheet.absoluteFill, day]}>
          <EnvelopeDate width={width} text={date} />
        </Animated.View>
        <Hinge height={flapHeight} at={0} from="above" turn={flap} back={side(<EnvelopeFlap width={width} />, false)} />
        {kind === 'open' ? (
          <Animated.View style={[styles.layer, { left: middleOfSeal.x - lightSize / 2, top: middleOfSeal.y - lightSize / 2 }, light]}>
            <Glow size={lightSize} color={sky.light} opacity={1} />
          </Animated.View>
        ) : null}
        <Animated.View style={[styles.layer, { left: middleOfSeal.x - 68, top: middleOfSeal.y - 68 }, rays]} pointerEvents="none">
          <Svg width={136} height={136}>
            {Array.from({ length: 12 }, (_, i) => (
              <Path
                key={i}
                d={i % 3 === 0 ? 'M68 19 V5' : 'M68 19 V12'}
                transform={`rotate(${i * 30} 68 68)`}
                stroke={sky.sunEdge}
                strokeWidth={2.6}
                strokeLinecap="round"
              />
            ))}
          </Svg>
        </Animated.View>
        <Animated.View style={[styles.layer, at, seal]}>
          <SunSeal size={SEAL_SIZE} part="face" />
          <Animated.View style={[styles.layer, mark]}>
            <SunSeal size={SEAL_SIZE} part="mark" />
          </Animated.View>
        </Animated.View>
        {kind === 'open' ? (
          <>
            <Animated.View style={[styles.layer, at, left]}>
              <SunSeal size={SEAL_SIZE} half="left" />
            </Animated.View>
            <Animated.View style={[styles.layer, at, right]}>
              <SunSeal size={SEAL_SIZE} half="right" />
            </Animated.View>
          </>
        ) : null}
      </Animated.View>
    </View>
  );
}

/** One half of the broken sun, tipping to its side while it falls. */
function half({ halves, halvesOpacity }: Pose, side: -1 | 1): Pick<ViewStyle, 'opacity' | 'transform'> {
  'worklet';
  return {
    opacity: halvesOpacity,
    transform: [{ translateX: side * 9 * halves }, { translateY: 24 * halves }, { rotate: `${(side < 0 ? -14 : 12) * halves}deg` }],
  };
}

/** The words below the envelope, coming and going with the scene. */
export function useWordsStyle(pose: SharedValue<Pose>) {
  return useAnimatedStyle(() => ({ opacity: pose.value.words }));
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', top: 0, left: 0 },
});
