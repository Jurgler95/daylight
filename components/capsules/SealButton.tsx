import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { AppText } from '@/components/ui';
import { haptics } from '@/lib/haptics';
import { radius, spacing, useTheme, withAlpha } from '@/lib/theme';
import { useScreenReader } from '@/lib/useScreenReader';

import { useSky } from './sky';
import { SunSeal } from './SunSeal';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** How long to hold. The ring is feedback, not decoration: it runs this long with reduced motion too. */
export const SEAL_HOLD_MS = 1000;
/** A hold that claims to be finished earlier than this never was one. */
export const SEAL_MIN_MS = 950;
const BEAT_MS = 175;
const RETURN_MS = 320;
const RING = 28;
const STROKE = 3;
const CIRCUMFERENCE = 2 * Math.PI * (RING - STROKE);
const SEAL = 40;
/** The window the sun rises in, inside the ring. */
const WINDOW = (RING - STROKE * 2) * 2;
/** How far below it starts: a rim of it already shows. */
const BELOW = WINDOW * 0.74;

interface Props {
  label: string;
  /** Spoken; names the day the letter opens. */
  accessibilityLabel: string;
  /** Something is missing: any press only calls `onBlocked`, which says what. */
  blocked: boolean;
  onBlocked: () => void;
  /** A short tap, which does nothing else. */
  onHint: () => void;
  /** The question asked instead of holding, for whoever cannot hold. */
  ask: { title: string; text: string; confirm: string; cancel: string };
  /** Returns false when nothing was saved, so the button can be held again. */
  onSeal: () => boolean;
}

/**
 * Seals a letter, which cannot be undone: press and hold for a whole second. Every touch starts over
 * at zero, and a hold only counts while the finger is still down. A screen reader, a switch or a
 * keyboard cannot hold, so any activation without a touch asks first. A single tap never seals.
 */
export function SealButton({ label, accessibilityLabel, blocked, onBlocked, onHint, ask, onSeal }: Props) {
  const { colors, gradients } = useTheme();
  const sky = useSky();
  const reduceMotion = useReducedMotion();
  const screenReader = useScreenReader();
  const progress = useSharedValue(0);
  const beat = useRef<ReturnType<typeof setInterval> | null>(null);
  /** When the finger that is down now came down, null while none is. */
  const pressedAt = useRef<number | null>(null);
  /** Counts touches, so the end of an earlier hold is never taken for the end of this one. */
  const attempt = useRef(0);
  /** The press that is about to be reported began with a touch. */
  const touched = useRef(false);
  const done = useRef(false);

  const stopBeat = () => {
    if (beat.current) clearInterval(beat.current);
    beat.current = null;
  };
  useEffect(
    () => () => {
      stopBeat();
      cancelAnimation(progress);
    },
    [progress],
  );

  const goBack = () => {
    cancelAnimation(progress);
    progress.value = withTiming(0, { duration: RETURN_MS, easing: Easing.out(Easing.quad) });
  };

  const seal = () => {
    if (done.current) return;
    done.current = true;
    stopBeat();
    haptics.landmark();
    if (!onSeal()) {
      done.current = false;
      goBack();
    }
  };

  const finish = (which: number) => {
    if (which !== attempt.current || pressedAt.current === null) return;
    if (Date.now() - pressedAt.current < SEAL_MIN_MS) return;
    seal();
  };

  const start = () => {
    touched.current = true;
    // A screen reader's double tap may arrive as a touch; it asks in `press`.
    if (done.current || blocked || screenReader) return;
    const which = ++attempt.current;
    pressedAt.current = Date.now();
    stopBeat();
    haptics.hold();
    beat.current = setInterval(haptics.hold, BEAT_MS);
    cancelAnimation(progress);
    progress.value = 0;
    progress.value = withTiming(1, { duration: SEAL_HOLD_MS, easing: Easing.linear, reduceMotion: ReduceMotion.Never }, (finished) => {
      if (finished) scheduleOnRN(finish, which);
    });
  };

  const release = () => {
    if (pressedAt.current === null) return;
    pressedAt.current = null;
    stopBeat();
    if (!done.current) goBack();
  };

  const press = () => {
    const byTouch = touched.current && !screenReader;
    touched.current = false;
    if (done.current) return;
    if (blocked) return onBlocked();
    if (byTouch) return onHint();
    Alert.alert(ask.title, ask.text, [
      { text: ask.cancel, style: 'cancel' },
      { text: ask.confirm, onPress: seal },
    ]);
  };

  const ring = useAnimatedProps(() => ({ strokeDashoffset: CIRCUMFERENCE * (1 - progress.value) }));
  // With reduced motion the sun does not rise, it is there at once.
  const sun = useAnimatedStyle(() => ({ transform: [{ translateY: reduceMotion ? 0 : BELOW * (1 - progress.value) }] }));

  return (
    <Pressable onPressIn={start} onPressOut={release} onPress={press} accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={styles.button}>
      <LinearGradient colors={gradients.sunny} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={styles.ring}>
        <Svg width={RING * 2} height={RING * 2} style={StyleSheet.absoluteFill}>
          <Circle cx={RING} cy={RING} r={RING - STROKE} stroke={colors.textOnGradient} strokeOpacity={0.35} strokeWidth={STROKE} fill="none" />
          <AnimatedCircle
            cx={RING}
            cy={RING}
            r={RING - STROKE}
            stroke={sky.sun}
            strokeWidth={STROKE}
            fill="none"
            strokeDasharray={CIRCUMFERENCE}
            animatedProps={ring}
            transform={`rotate(-90 ${RING} ${RING})`}
          />
        </Svg>
        {/* An empty sheet has nothing to seal: the window stays without a sun. */}
        <View style={[styles.window, { backgroundColor: withAlpha(colors.textOnGradient, 0.14) }]}>
          {blocked ? null : (
            <Animated.View style={sun}>
              <SunSeal size={SEAL} />
            </Animated.View>
          )}
        </View>
      </View>
      <AppText variant="label" color={colors.textOnGradient} style={styles.label}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    paddingRight: spacing.xl,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  ring: { width: RING * 2, height: RING * 2, alignItems: 'center', justifyContent: 'center' },
  window: { width: WINDOW, height: WINDOW, borderRadius: WINDOW / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  label: { flexShrink: 1, fontSize: 16, lineHeight: 22 },
});
