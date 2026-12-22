import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { AppText, PressableScale } from '@/components/ui';
import type { Capsule } from '@/db/repositories/capsules';
import { formatDayMonthYear } from '@/lib/dates';

import { Envelope, useEnvelopeWidth } from './Envelope';
import { EnvelopeStage } from './EnvelopeStage';
import { LetterScene, useLetterPose, useWordsStyle } from './LetterScene';
import { useSky } from './sky';
import type { Scene } from './useScene';

const BREATH_MS = 2400;
const BREATH = 1.015;

/** On its way: a picture, not a button. It gives a little under the finger and says nothing more. */
export function SealedLetter({ capsule }: { capsule: Capsule }) {
  const { t } = useTranslation();
  const sky = useSky();
  const width = useEnvelopeWidth();
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const give = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const written = formatDayMonthYear(capsule.written_on);
  const opens = formatDayMonthYear(capsule.open_on);

  return (
    <EnvelopeStage
      envelope={
        <Animated.View
          accessible
          accessibilityRole="image"
          accessibilityLabel={t('capsules.letter.sealedA11y', { written, date: opens })}
          onTouchStart={() => {
            if (!reduceMotion) scale.value = withSequence(withTiming(0.98, { duration: 90 }), withTiming(1, { duration: 160 }));
          }}
          style={give}
        >
          <Envelope width={width} date={opens} />
        </Animated.View>
      }
    >
      <AppText variant="headline" color={sky.text} style={styles.centered}>
        {t('capsules.opensOn', { date: opens })}
      </AppText>
      <AppText color={sky.textSoft} style={styles.centered}>
        {t('capsules.writtenOn', { date: written })}
      </AppText>
    </EnvelopeStage>
  );
}

function DueWords({ capsule }: { capsule: Capsule }) {
  const { t } = useTranslation();
  const sky = useSky();
  return (
    <>
      <AppText variant="headline" color={sky.text} style={styles.centered}>
        {t('capsules.letter.from', { date: formatDayMonthYear(capsule.written_on) })}
      </AppText>
      <AppText color={sky.textSoft} style={styles.centered}>
        {t('capsules.letter.tap')}
      </AppText>
    </>
  );
}

function useOpenButton(capsule: Capsule, onOpen: () => void) {
  const { t } = useTranslation();
  return {
    onPress: onOpen,
    accessibilityRole: 'button',
    accessibilityLabel: t('capsules.letter.dueA11y', { date: formatDayMonthYear(capsule.written_on) }),
    // Named, so the screen reader says "double tap to open" in its own words.
    accessibilityActions: [{ name: 'activate', label: t('capsules.letter.openAction') }],
    onAccessibilityAction: onOpen,
  } as const;
}

/** Its day has come: a button. The quiet version, for reduced motion. */
export function DueLetter({ capsule, onOpen }: { capsule: Capsule; onOpen: () => void }) {
  const width = useEnvelopeWidth();
  const button = useOpenButton(capsule, onOpen);
  return (
    <EnvelopeStage
      envelope={
        <PressableScale {...button}>
          <Envelope width={width} date={formatDayMonthYear(capsule.open_on)} />
        </PressableScale>
      }
    >
      <DueWords capsule={capsule} />
    </EnvelopeStage>
  );
}

/** The same envelope, breathing until it is touched, then the stage on which it opens. */
export function OpeningLetter({ capsule, onOpen, scene, letter }: { capsule: Capsule; onOpen: () => void; scene: Scene; letter: ReactNode | null }) {
  const width = useEnvelopeWidth();
  const button = useOpenButton(capsule, onOpen);
  const { pose, setPlaces } = useLetterPose(scene, 'open');
  const wordsStyle = useWordsStyle(pose);
  const breath = useSharedValue(1);
  const breathing = useAnimatedStyle(() => ({ transform: [{ scale: breath.value }] }));
  const idle = scene.phase === 'idle';

  useEffect(() => {
    if (idle) breath.value = withRepeat(withTiming(BREATH, { duration: BREATH_MS, easing: Easing.inOut(Easing.sin) }), -1, true);
    else breath.value = withTiming(1, { duration: 140, easing: Easing.out(Easing.quad) });
    return () => cancelAnimation(breath);
  }, [idle, breath]);

  return (
    <EnvelopeStage
      wordsStyle={wordsStyle}
      envelope={
        <Pressable {...button}>
          <Animated.View style={breathing}>
            <LetterScene scene={scene} kind="open" width={width} date={formatDayMonthYear(capsule.open_on)} letter={letter} pose={pose} onPlaces={setPlaces} />
          </Animated.View>
        </Pressable>
      }
    >
      <DueWords capsule={capsule} />
    </EnvelopeStage>
  );
}

const styles = StyleSheet.create({
  // As wide as there is room: Android drops the last word of a bold line it measured to fit.
  centered: { alignSelf: 'stretch', textAlign: 'center' },
});
