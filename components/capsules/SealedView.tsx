import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, StyleSheet, View, type ViewStyle } from 'react-native';
import type { AnimatedStyle } from 'react-native-reanimated';

import { AppText, Button } from '@/components/ui';
import type { ClosedCapsule } from '@/db/repositories/capsules';
import { formatDayMonthYear } from '@/lib/dates';
import { spacing } from '@/lib/theme';

import { Envelope, useEnvelopeWidth } from './Envelope';
import { EnvelopeStage } from './EnvelopeStage';
import { LetterScene, useLetterPose, useWordsStyle } from './LetterScene';
import { useSky } from './sky';
import { usePermissionQuestion } from './usePermissionQuestion';
import type { Scene } from './useScene';

interface Props {
  capsule: ClosedCapsule;
  onDone: () => void;
}

/** Right after sealing: the envelope with its day, whether to be told, and "Fertig". Nothing leaves by itself. */
export function SealedView({ capsule, onDone }: Props) {
  const width = useEnvelopeWidth();
  return <Sealed capsule={capsule} onDone={onDone} settled envelope={<Envelope width={width} date={formatDayMonthYear(capsule.open_on)} />} />;
}

/** The same picture, reached by folding the letter and sealing the envelope before one's eyes. */
export function SealingView({ capsule, onDone, scene, letter }: Props & { scene: Scene; letter: ReactNode }) {
  const width = useEnvelopeWidth();
  const { pose, setPlaces } = useLetterPose(scene, 'seal');
  const wordsStyle = useWordsStyle(pose);
  return (
    <Sealed
      capsule={capsule}
      onDone={onDone}
      settled={scene.phase === 'over'}
      wordsStyle={wordsStyle}
      envelope={
        <LetterScene
          scene={scene}
          kind="seal"
          width={width}
          date={formatDayMonthYear(capsule.open_on)}
          // Taken out as soon as it is sealed: nothing of it stays behind the envelope.
          letter={scene.phase === 'running' ? letter : null}
          pose={pose}
          onPlaces={setPlaces}
        />
      }
    />
  );
}

function Sealed({ capsule, onDone, settled, envelope, wordsStyle }: Props & { settled: boolean; envelope: ReactNode; wordsStyle?: AnimatedStyle<ViewStyle> }) {
  const { t } = useTranslation();
  const sky = useSky();
  const date = formatDayMonthYear(capsule.open_on);
  const announced = useRef(false);
  const button = useRef<View>(null);

  useEffect(() => {
    if (!settled || announced.current) return;
    announced.current = true;
    AccessibilityInfo.announceForAccessibility(t('capsules.seal.announce', { date }));
    if (button.current) AccessibilityInfo.sendAccessibilityEvent(button.current, 'focus');
  }, [settled, t, date]);

  return (
    <EnvelopeStage envelope={envelope} wordsStyle={wordsStyle}>
      <AppText variant="title" color={sky.text} accessibilityRole="header" style={styles.centered}>
        {t('capsules.seal.done')}
      </AppText>
      <AppText color={sky.textSoft} style={styles.centered}>
        {t('capsules.opensOn', { date })}
      </AppText>
      <PermissionQuestion />
      <Button ref={button} label={t('capsules.seal.finish')} onPress={onDone} style={styles.done} />
    </EnvelopeStage>
  );
}

/**
 * Asked on the finished envelope, when the letter is safe already, and in the list for letters that
 * came with a backup (`app/more/capsules.tsx`). "Nein" holds until the next letter.
 */
function PermissionQuestion() {
  const { t } = useTranslation();
  const sky = useSky();
  const { state, yes, no } = usePermissionQuestion();
  if (state === null) return null;

  if (state === 'granted' || state === 'denied') {
    return (
      <AppText color={sky.text} style={[styles.centered, styles.answer]} accessibilityLiveRegion="polite">
        {t(`capsules.ask.${state}`)}
      </AppText>
    );
  }
  return (
    <View style={styles.question}>
      <AppText color={sky.text} style={styles.centered}>
        {t('capsules.ask.question')}
      </AppText>
      <View style={styles.choices}>
        <Button variant="secondary" label={t('capsules.ask.no')} disabled={state === 'asking'} onPress={no} />
        <Button variant="secondary" label={t('capsules.ask.yes')} disabled={state === 'asking'} onPress={yes} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // As wide as there is room: Android drops the last word of a bold line it measured to fit.
  centered: { alignSelf: 'stretch', textAlign: 'center' },
  answer: { marginTop: spacing.lg },
  question: { marginTop: spacing.lg, gap: spacing.md, alignItems: 'center' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.md },
  done: { marginTop: spacing.xl, minWidth: 180 },
});
