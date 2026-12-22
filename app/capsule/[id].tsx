import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Alert, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Crossfade } from '@/components/capsules/Crossfade';
import { Envelope, useEnvelopeWidth } from '@/components/capsules/Envelope';
import { EnvelopeStage } from '@/components/capsules/EnvelopeStage';
import { LetterGround, RoundButton } from '@/components/capsules/LetterBar';
import { OpenedLetter } from '@/components/capsules/OpenedLetter';
import { useSky } from '@/components/capsules/sky';
import { SkyBackdrop } from '@/components/capsules/SkyBackdrop';
import { AppText, PressableScale } from '@/components/ui';
import { getDb } from '@/db';
import { deleteCapsule, openCapsule, type ClosedCapsule } from '@/db/repositories/capsules';
import { capsuleReminderKey, capsuleState } from '@/lib/capsules/rules';
import { useCapsule } from '@/lib/capsules/useCapsules';
import { formatDayMonthYear } from '@/lib/dates';
import { useToday } from '@/lib/dates/useToday';
import { keptPhotoNames } from '@/lib/export/undoFile';
import { haptics } from '@/lib/haptics';
import { dismissReminders } from '@/lib/notifications';
import { filePhotoStore } from '@/lib/photos/fileStore';
import { sweepPhotos } from '@/lib/photos/store';
import { mutate } from '@/lib/store/dataVersion';
import { spacing } from '@/lib/theme';

/**
 * `/capsule/<id>`, from the list, the calendar or the notification: a sealed letter shows only its
 * envelope and dates, one that is there opens on a tap, an opened one lies open right away.
 */
export default function CapsuleScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const today = useToday();
  const { id } = useLocalSearchParams<{ id: string }>();
  const capsule = useCapsule(Number(id));
  // The page fades out over an empty page, not over "Diesen Brief gibt es nicht mehr".
  const [deleted, setDeleted] = useState(false);

  // A cold start from the notification has "Heute" below (`unstable_settings`), but better safe.
  const close = () => {
    if (!navigation.isFocused()) return;
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  /** Saved first; when that fails the envelope stays closed. */
  const open = (letter: ClosedCapsule) => {
    try {
      mutate(() => openCapsule(getDb(), letter.id, today));
    } catch {
      Alert.alert(t('common.error'), t('capsules.letter.openFailed'));
      return;
    }
    haptics.confirm();
    AccessibilityInfo.announceForAccessibility(t('capsules.letter.isOpen', { date: formatDayMonthYear(letter.written_on) }));
  };

  const remove = () => {
    if (!capsule) return;
    const key = capsuleReminderKey(capsule.id);
    Alert.alert(t('capsules.delete.title'), t(capsule.opened_at === null ? 'capsules.delete.unread' : 'capsules.delete.read'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('capsules.delete.confirm'),
        style: 'destructive',
        onPress: () => {
          setDeleted(true);
          mutate(() => deleteCapsule(getDb(), capsule.id));
          // The database no longer knows it, so nothing else takes its notification away.
          void dismissReminders([key]);
          sweepPhotos(getDb(), filePhotoStore, keptPhotoNames());
          close();
        },
      },
    ]);
  };

  return (
    <View style={styles.page}>
      <LetterGround />
      {deleted ? null : !capsule ? (
        <View style={styles.gone}>
          <AppText variant="headline" style={styles.centered}>
            {t('capsules.letter.gone')}
          </AppText>
        </View>
      ) : (
        <Crossfade
          done={capsule.opened_at !== null}
          from={
            capsule.opened_at === null ? (
              <>
                <SkyBackdrop />
                <ClosedLetter capsule={capsule} due={capsuleState(capsule, today) === 'due'} onOpen={() => open(capsule)} />
              </>
            ) : null
          }
          to={capsule.opened_at !== null ? <OpenedLetter capsule={capsule} today={today} /> : null}
        />
      )}
      <View style={[styles.bar, { top: insets.top + spacing.sm }]} pointerEvents="box-none">
        <RoundButton icon="close" label={t('common.close')} onPress={close} />
        {capsule && !deleted ? <RoundButton icon="trash-outline" label={t('capsules.delete.label')} onPress={remove} /> : null}
      </View>
    </View>
  );
}

/** The envelope: a picture while it is sealed, a button once its day has come. */
function ClosedLetter({ capsule, due, onOpen }: { capsule: ClosedCapsule; due: boolean; onOpen: () => void }) {
  const { t } = useTranslation();
  const sky = useSky();
  const width = useEnvelopeWidth();
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const give = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const written = formatDayMonthYear(capsule.written_on);
  const opens = formatDayMonthYear(capsule.open_on);
  const envelope = <Envelope width={width} date={opens} />;

  if (due) {
    return (
      <EnvelopeStage
        envelope={
          <PressableScale
            onPress={onOpen}
            accessibilityRole="button"
            accessibilityLabel={t('capsules.letter.dueA11y', { date: written })}
            // Named, so the screen reader says "double tap to open" in its own words.
            accessibilityActions={[{ name: 'activate', label: t('capsules.letter.openAction') }]}
            onAccessibilityAction={onOpen}
          >
            {envelope}
          </PressableScale>
        }
      >
        <AppText variant="headline" color={sky.text} style={styles.centered}>
          {t('capsules.letter.from', { date: written })}
        </AppText>
        <AppText color={sky.textSoft} style={styles.centered}>
          {t('capsules.letter.tap')}
        </AppText>
      </EnvelopeStage>
    );
  }

  return (
    <EnvelopeStage
      envelope={
        // Not a button: it gives a little under the finger and says nothing more.
        <Animated.View
          accessible
          accessibilityRole="image"
          accessibilityLabel={t('capsules.letter.sealedA11y', { written, date: opens })}
          onTouchStart={() => {
            if (!reduceMotion) scale.value = withSequence(withTiming(0.98, { duration: 90 }), withTiming(1, { duration: 160 }));
          }}
          style={give}
        >
          {envelope}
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

const styles = StyleSheet.create({
  page: { flex: 1 },
  bar: { position: 'absolute', left: spacing.lg, right: spacing.lg, flexDirection: 'row', justifyContent: 'space-between' },
  gone: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  // As wide as there is room: Android drops the last word of a bold line it measured to fit.
  centered: { alignSelf: 'stretch', textAlign: 'center' },
});
