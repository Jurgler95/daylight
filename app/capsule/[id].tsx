import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Alert, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DueLetter, OpeningLetter, SealedLetter } from '@/components/capsules/ClosedLetter';
import { Crossfade } from '@/components/capsules/Crossfade';
import { LetterGround, RoundButton } from '@/components/capsules/LetterBar';
import { LetterFace, OpenedLetter } from '@/components/capsules/OpenedLetter';
import { SceneView, SkipLayer } from '@/components/capsules/SceneView';
import { OPEN_SCRIPT } from '@/components/capsules/script';
import { SkyBackdrop } from '@/components/capsules/SkyBackdrop';
import { useScene } from '@/components/capsules/useScene';
import { AppText } from '@/components/ui';
import { getDb } from '@/db';
import { deleteCapsule, openCapsule, type Capsule } from '@/db/repositories/capsules';
import { capsuleState } from '@/lib/capsules/rules';
import { useCapsule } from '@/lib/capsules/useCapsules';
import { formatDayMonthYear } from '@/lib/dates';
import { useToday } from '@/lib/dates/useToday';
import { keptPhotoNames } from '@/lib/export/undoFile';
import { haptics } from '@/lib/haptics';
import { filePhotoStore } from '@/lib/photos/fileStore';
import { sweepPhotos } from '@/lib/photos/store';
import { mutate } from '@/lib/store/dataVersion';
import { spacing } from '@/lib/theme';

/**
 * `/capsule/<id>`, from the list, the calendar or the notification: a sealed letter shows only its
 * envelope and dates, one that is there opens on a tap with its scene, an opened one lies open right away.
 */
export default function CapsuleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // A notification may name another letter while one is open: that one starts from its own beginning.
  return <Letter key={id} id={Number(id)} />;
}

function Letter({ id }: { id: number }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const today = useToday();
  const reduceMotion = useReducedMotion();
  const capsule = useCapsule(id);
  const scene = useScene(OPEN_SCRIPT);
  const { phase } = scene;
  // The page fades out over an empty page, not over "Diesen Brief gibt es nicht mehr".
  const [deleted, setDeleted] = useState(false);

  // A cold start from the notification has "Heute" below (`unstable_settings`), but better safe.
  const close = () => {
    if (!navigation.isFocused()) return;
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const writtenOn = capsule ? formatDayMonthYear(capsule.written_on) : '';
  const announce = () => AccessibilityInfo.announceForAccessibility(t('capsules.letter.isOpen', { date: writtenOn }));

  /** Saved first; when that fails the envelope stays closed. */
  const open = () => {
    if (phase !== 'idle') return;
    // Together with the new state of the letter, or it would lie open before the scene began.
    if (!reduceMotion) scene.begin();
    try {
      mutate(() => openCapsule(getDb(), id, today));
    } catch {
      scene.reset();
      Alert.alert(t('common.error'), t('capsules.letter.openFailed'));
      return;
    }
    if (!reduceMotion) return;
    haptics.confirm();
    announce();
  };
  useEffect(() => {
    if (phase === 'settled') announce();
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const remove = () => {
    if (!capsule) return;
    Alert.alert(t('capsules.delete.title'), t(capsule.opened_at === null ? 'capsules.delete.unread' : 'capsules.delete.read'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('capsules.delete.confirm'),
        style: 'destructive',
        onPress: () => {
          setDeleted(true);
          try {
            mutate(() => deleteCapsule(getDb(), capsule.id));
          } catch {
            setDeleted(false);
            Alert.alert(t('common.error'), t('capsules.delete.failed'));
            return;
          }
          close();
          try {
            sweepPhotos(getDb(), filePhotoStore, keptPhotoNames());
          } catch {
            // Leftover files go at the next start.
          }
        },
      },
    ]);
  };

  const picture = (letter: Capsule) => {
    const opened = letter.opened_at !== null ? letter : null;
    if (opened === null && capsuleState(letter, today) !== 'due') {
      return (
        <>
          <SkyBackdrop />
          <SealedLetter capsule={letter} />
        </>
      );
    }
    if (reduceMotion) {
      return (
        <Crossfade
          done={opened !== null}
          from={
            <>
              <SkyBackdrop />
              <DueLetter capsule={letter} onOpen={open} />
            </>
          }
          to={opened ? <OpenedLetter capsule={opened} today={today} /> : null}
        />
      );
    }
    // Opened before: it lies there right away.
    if (opened && phase === 'idle') return <OpenedLetter capsule={opened} today={today} />;
    return (
      <SceneView
        scene={scene}
        kind="open"
        from={<OpeningLetter capsule={letter} onOpen={open} scene={scene} letter={opened ? <LetterFace capsule={opened} today={today} /> : null} />}
        to={opened ? <OpenedLetter capsule={opened} today={today} scene={scene} /> : null}
      />
    );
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
        picture(capsule)
      )}
      <View style={[styles.bar, { top: insets.top + spacing.sm }]} pointerEvents="box-none">
        <RoundButton icon="close" label={t('common.close')} onPress={close} />
        {capsule && !deleted ? <RoundButton icon="trash-outline" label={t('capsules.delete.label')} onPress={remove} /> : null}
      </View>
      <SkipLayer scene={scene} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  bar: { position: 'absolute', left: spacing.lg, right: spacing.lg, flexDirection: 'row', justifyContent: 'space-between' },
  gone: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  centered: { alignSelf: 'stretch', textAlign: 'center' },
});
