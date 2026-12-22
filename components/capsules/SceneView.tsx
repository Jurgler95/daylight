import { usePreventRemove } from 'expo-router/react-navigation';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { OPEN_STEPS, progressAt, SEAL_STEPS } from './script';
import { SkyBackdrop } from './SkyBackdrop';
import type { Scene } from './useScene';

interface Props {
  scene: Scene;
  kind: 'seal' | 'open';
  /** The picture before; it goes once the scene stands still. */
  from: ReactNode;
  /** The picture after, there from the moment the scene begins, so nothing has to be built while it runs. */
  to: ReactNode;
}

/**
 * One state of a letter turning into the next, with a scene in between and the sky behind the
 * envelope: it comes up over the page when a letter is sealed, and clears away for the page when one
 * is opened. While the scene runs, going back leads to the last picture instead of away from it.
 */
export function SceneView({ scene, kind, from, to }: Props) {
  const { clock, phase, script, stage, skip } = scene;
  const { duration } = script;
  const sealing = kind === 'seal';
  const begun = phase !== 'idle';
  const moving = phase === 'idle' || phase === 'running';
  const busy = phase === 'running' || phase === 'settled';
  usePreventRemove(phase === 'running', skip);

  const before = useAnimatedStyle(() => ({ opacity: sealing ? 1 - progressAt(clock.value * duration, SEAL_STEPS.page) : 1 }));
  const sky = useAnimatedStyle(() => ({
    opacity: sealing ? progressAt(clock.value * duration, SEAL_STEPS.sky) : 1 - progressAt(clock.value * duration, OPEN_STEPS.sky),
  }));
  const after = useAnimatedStyle(() => ({ opacity: sealing ? 1 : progressAt(clock.value * duration, OPEN_STEPS.page) }));

  return (
    <View
      ref={stage}
      collapsable={false}
      style={StyleSheet.absoluteFill}
      pointerEvents={busy ? 'none' : 'auto'}
      importantForAccessibility={busy ? 'no-hide-descendants' : 'auto'}
      accessibilityElementsHidden={busy}
    >
      {sealing && moving ? <Animated.View style={[StyleSheet.absoluteFill, before]}>{from}</Animated.View> : null}
      {(sealing ? begun : moving) ? (
        <Animated.View style={[StyleSheet.absoluteFill, sky]}>
          <SkyBackdrop />
        </Animated.View>
      ) : null}
      {!sealing && moving ? from : null}
      {begun ? <Animated.View style={[StyleSheet.absoluteFill, after]}>{to}</Animated.View> : null}
    </View>
  );
}

/**
 * Lies over everything while a scene runs, the buttons at the top included, and takes the tap that
 * skips it. It stays a moment longer than the scene, so that tap presses nothing on the last picture.
 */
export function SkipLayer({ scene }: { scene: Scene }) {
  if (scene.phase !== 'running' && scene.phase !== 'settled') return null;
  return (
    <Pressable
      testID="skip-scene"
      style={StyleSheet.absoluteFill}
      onPressIn={scene.phase === 'running' ? scene.skip : undefined}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    />
  );
}
