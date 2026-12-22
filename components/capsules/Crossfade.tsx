import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

/** How long the picture before gives way to the one after. */
export const CROSSFADE_MS = 200;

/**
 * The quiet way from one state of a letter to the next, writing to sealed and closed to open: `from`
 * fades out while `to` fades in. The same with reduced motion, since nothing moves. `done` from the
 * start shows `to` right away.
 */
export function Crossfade({ done, from, to }: { done: boolean; from: ReactNode; to: ReactNode }) {
  const progress = useSharedValue(done ? 1 : 0);
  const [settled, setSettled] = useState(done);

  useEffect(() => {
    if (!done || settled) return;
    progress.value = withTiming(1, { duration: CROSSFADE_MS, reduceMotion: ReduceMotion.Never }, (finished) => {
      if (finished) scheduleOnRN(setSettled, true);
    });
  }, [done, settled, progress]);

  const before = useAnimatedStyle(() => ({ opacity: 1 - progress.value }));
  const after = useAnimatedStyle(() => ({ opacity: progress.value }));

  return (
    <>
      {settled ? null : (
        <Animated.View
          style={[StyleSheet.absoluteFill, before]}
          pointerEvents={done ? 'none' : 'auto'}
          importantForAccessibility={done ? 'no-hide-descendants' : 'auto'}
          accessibilityElementsHidden={done}
        >
          {from}
        </Animated.View>
      )}
      {done ? <Animated.View style={[StyleSheet.absoluteFill, after]}>{to}</Animated.View> : null}
    </>
  );
}
