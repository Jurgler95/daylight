import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, type View } from 'react-native';
import { cancelAnimation, Easing, ReduceMotion, useAnimatedReaction, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { haptics } from '@/lib/haptics';

import { touchesBetween, type Script } from './script';

/** How long a skipped scene takes to its last picture. */
export const SKIP_MS = 120;
/** After the last picture nothing takes a tap for this long, so the tap that skips presses nothing. */
export const GUARD_MS = 250;

/** Not begun, moving, standing but not yet to be touched, over. */
export type Phase = 'idle' | 'running' | 'settled' | 'over';

export interface Scene {
  script: Script;
  /** The one clock of the scene, 0 to 1. */
  clock: SharedValue<number>;
  phase: Phase;
  /** The whole screen, against which the scene measures where things lie. */
  stage: React.RefObject<View | null>;
  /** Brings the actors on; the clock starts with `run`, once they are in place. */
  begin: () => void;
  run: () => void;
  skip: () => void;
  /** Takes back a `begin` that turned out to be too early. */
  reset: () => void;
}

/** Drives one scene: its clock, what the hand feels, skipping, and the end when the app is left. */
export function useScene(script: Script): Scene {
  const clock = useSharedValue(0);
  /** Set by skipping: what is still to come is not felt any more. */
  const muted = useSharedValue(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const stage = useRef<View>(null);
  const started = useRef(false);
  const { duration } = script;

  const settle = useCallback(() => setPhase((now) => (now === 'running' ? 'settled' : now)), []);

  const run = useCallback(() => {
    if (started.current) return;
    started.current = true;
    for (const touch of touchesBetween(script, -1, 0)) haptics[touch]();
    clock.value = withTiming(1, { duration, easing: Easing.linear, reduceMotion: ReduceMotion.Never }, (finished) => {
      if (finished) scheduleOnRN(settle);
    });
  }, [clock, duration, script, settle]);

  const skip = useCallback(() => {
    if (muted.value) return;
    started.current = true;
    muted.value = true;
    clock.value = withTiming(1, { duration: SKIP_MS, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.Never }, (finished) => {
      if (finished) scheduleOnRN(settle);
    });
  }, [clock, muted, settle]);

  useAnimatedReaction(
    () => clock.value * duration,
    (now, before) => {
      if (before === null || now <= before || muted.value) return;
      for (const touch of touchesBetween(script, before, now)) scheduleOnRN(haptics[touch]);
    },
  );

  useEffect(() => {
    if (phase === 'settled') {
      const timer = setTimeout(() => setPhase('over'), GUARD_MS);
      return () => clearTimeout(timer);
    }
    if (phase !== 'running') return;
    // Whoever comes back finds the last picture, not a scene that starts to move again.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'background') return;
      started.current = true;
      muted.value = true;
      cancelAnimation(clock);
      clock.value = 1;
      settle();
    });
    return () => subscription.remove();
  }, [phase, clock, muted, settle]);

  useEffect(() => () => cancelAnimation(clock), [clock]);

  return { script, clock, phase, stage, begin: () => setPhase('running'), run, skip, reset: () => setPhase('idle') };
}
