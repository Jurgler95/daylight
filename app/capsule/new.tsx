import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Alert, Keyboard, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Animated, { FadeIn, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Crossfade } from '@/components/capsules/Crossfade';
import { faceText, LETTER_TEXT } from '@/components/capsules/FoldedLetter';
import { ItemsField } from '@/components/capsules/ItemsField';
import { LetterBar, LetterGround, RoundButton } from '@/components/capsules/LetterBar';
import { LetterPhotos } from '@/components/capsules/LetterPhotos';
import { SceneView, SkipLayer } from '@/components/capsules/SceneView';
import { SEAL_SCRIPT } from '@/components/capsules/script';
import { SealButton } from '@/components/capsules/SealButton';
import { SealedView, SealingView } from '@/components/capsules/SealedView';
import { SkyBackdrop } from '@/components/capsules/SkyBackdrop';
import { TermPicker } from '@/components/capsules/TermPicker';
import { useScene } from '@/components/capsules/useScene';
import { AppText, Button, Card } from '@/components/ui';
import { getDb } from '@/db';
import { sealCapsule, type ClosedCapsule } from '@/db/repositories/capsules';
import { BODY_MAX_LENGTH, MAX_CAPSULE_PHOTOS, openOnOf, openOnProblem } from '@/lib/capsules/rules';
import { useCapsule } from '@/lib/capsules/useCapsules';
import { useCapsuleDraft } from '@/lib/capsules/useCapsuleDraft';
import { formatDayMonthYear } from '@/lib/dates';
import { useToday } from '@/lib/dates/useToday';
import { useBackupStatus } from '@/lib/export/useBackupStatus';
import { haptics } from '@/lib/haptics';
import { upper } from '@/lib/i18n/language';
import { pickPhotos } from '@/lib/photos/pick';
import { mutate } from '@/lib/store/dataVersion';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { MAX_FONT_SCALE, spacing, useTheme } from '@/lib/theme';

/** From here on the letter says how much room is left. */
const COUNTER_FROM = 9_500;
/** When the parts arrive on the page, after it has faded in. */
const ENTER = { sheet: 100, term: 300, rest: 420 };

/** What keeps a letter from being sealed, said where it is missing. */
type Missing = 'body' | 'term' | 'photo';

/**
 * `/capsule/new`, `?reply=<id>` to answer a letter, `?newYear=1` from the card of the new year: a card to write on, the day it may open, and the
 * seal. Two sentences are a whole letter; everything else is folded away. Leaving never asks, the
 * draft stays. Sealing saves first and only then changes the picture.
 */
export default function WriteCapsuleScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const reduceMotion = useReducedMotion();
  const today = useToday();
  const { reply, newYear } = useLocalSearchParams<{ reply?: string; newYear?: string }>();
  const { draft, resumed, current, update, updatePhotos, finish } = useCapsuleDraft(reply && /^\d+$/.test(reply) ? Number(reply) : null, today, newYear === '1');
  const answered = useCapsule(draft.reply_to?.id ?? -1);
  // A sealed letter lives for years; nobody can write it again if the phone is lost.
  const { everExported } = useBackupStatus();
  const noBackup = useSettingsStore((s) => !s.settings?.auto_backup_dir) && !everExported;
  const scene = useScene(SEAL_SCRIPT);
  const [sealed, setSealed] = useState<ClosedCapsule | null>(null);
  const [picking, setPicking] = useState(false);
  const [nudged, setNudged] = useState<Missing | null>(null);
  const [hinted, setHinted] = useState(false);
  const bodyRef = useRef<TextInput>(null);
  const shake = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  const openOn = draft.term ? openOnOf(draft.term, today) : null;
  const missing: Missing | null = !draft.body.trim() ? 'body' : openOn === null || openOnProblem(openOn, today) ? 'term' : picking ? 'photo' : null;
  const still = reduceMotion || resumed;

  const close = () => {
    if (!navigation.isFocused()) return;
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  /** Says what is missing, in the place where it is missing. */
  const nudge = () => {
    if (!missing) return;
    haptics.off();
    setNudged(missing);
    AccessibilityInfo.announceForAccessibility(t(MISSING_TEXT[missing]));
    if (missing !== 'body') return;
    if (!reduceMotion) {
      shake.value = withSequence(
        withTiming(-10, { duration: 50 }),
        withTiming(10, { duration: 70 }),
        withTiming(-7, { duration: 70 }),
        withTiming(5, { duration: 60 }),
        withTiming(0, { duration: 50 }),
      );
    }
    bodyRef.current?.focus();
  };

  const addPhoto = async () => {
    setPicking(true);
    try {
      const names = await pickPhotos(MAX_CAPSULE_PHOTOS - current().photos.length);
      if (names.length) updatePhotos((photos) => [...photos, ...names].slice(0, MAX_CAPSULE_PHOTOS));
    } catch {
      Alert.alert(t('photo.failed'));
    } finally {
      setPicking(false);
    }
  };

  /** Saves and only then lets the picture change; false when nothing was saved. */
  const seal = (): boolean => {
    const letter = current();
    if (!letter.term) return false;
    try {
      const capsule = mutate(() => sealCapsule(getDb(), { ...letter, open_on: openOnOf(letter.term!, today) }, today));
      finish();
      // Around the new year sealing settles that year's card straight in the database.
      useSettingsStore.getState().load();
      Keyboard.dismiss();
      setSealed(capsule);
      if (!reduceMotion) scene.begin();
      return true;
    } catch {
      // Never the reason itself: nothing of the letter may turn up in a message.
      Alert.alert(t('common.error'), t('capsules.write.failed'));
      return false;
    }
  };

  const date = openOn ? formatDayMonthYear(openOn) : null;
  const left = BODY_MAX_LENGTH - draft.body.length;

  /** The same above the text on the page and on the folded letter, which take each other's place. */
  const head = (
    <>
      <AppText variant="caption" color={colors.accent}>
        {upper(formatDayMonthYear(today))}
      </AppText>
      {draft.reply_to && answered ? (
        <AppText variant="label" muted>
          {t('capsules.replyTo', { date: formatDayMonthYear(answered.written_on) })}
        </AppText>
      ) : null}
    </>
  );
  /** The letter as it is folded: the top of the sheet. */
  const face = (
    <View style={styles.face}>
      {head}
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[LETTER_TEXT, { color: colors.text }]}>
        {faceText(draft.body)}
      </Text>
    </View>
  );

  const page = (
    <View style={styles.page}>
      <LetterBar title={t('capsules.list.new')} />
      <View style={[styles.close, { top: insets.top + spacing.sm }]}>
        <RoundButton icon="close" label={t('common.close')} onPress={close} />
      </View>
      <KeyboardAwareScrollView
        bottomOffset={spacing.xxl}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xxl }]}
      >
        <Animated.View entering={still ? undefined : FadeInDown.delay(ENTER.sheet).duration(450)}>
          <Animated.View style={shakeStyle}>
            <Card style={styles.sheet}>
              {head}
              <TextInput
                ref={bodyRef}
                value={draft.body}
                onChangeText={(body) => {
                  update({ body });
                  if (body.trim()) setNudged(null);
                }}
                placeholder={t('capsules.write.placeholder')}
                placeholderTextColor={colors.textMuted}
                accessibilityLabel={t('capsules.write.bodyLabel')}
                accessibilityHint={t('capsules.write.placeholder')}
                maxLength={BODY_MAX_LENGTH}
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                multiline
                scrollEnabled={false}
                style={[LETTER_TEXT, styles.body, { color: colors.text }]}
              />
              {nudged === 'body' && missing === 'body' ? (
                <AppText variant="label" color={colors.danger}>
                  {t('capsules.write.empty')}
                </AppText>
              ) : null}
              {draft.body.length >= COUNTER_FROM ? (
                <AppText variant="caption" color={left === 0 ? colors.danger : colors.textMuted} style={styles.counter}>
                  {t('capsules.write.left', { count: left })}
                </AppText>
              ) : null}
              {draft.photos.length > 0 ? (
                <View style={styles.photos}>
                  <LetterPhotos photos={draft.photos} onRemove={(name) => updatePhotos((photos) => photos.filter((other) => other !== name))} />
                </View>
              ) : null}
              {draft.photos.length < MAX_CAPSULE_PHOTOS ? (
                <Button label={t('photo.add')} variant="secondary" disabled={picking} onPress={() => void addPhoto()} />
              ) : null}
            </Card>
          </Animated.View>
        </Animated.View>

        <Animated.View entering={still ? undefined : FadeIn.delay(ENTER.term).duration(350)} style={styles.term}>
          <TermPicker
            term={draft.term}
            today={today}
            onChange={(term) => {
              update({ term, term_chosen: true });
              setNudged(null);
            }}
          />
        </Animated.View>

        <Animated.View entering={still ? undefined : FadeIn.delay(ENTER.rest).duration(350)} style={styles.rest}>
          <View style={styles.items}>
            <ItemsField
              title={t('capsules.predictions')}
              hint={t('capsules.write.predictionsHint')}
              placeholder={t('capsules.write.predictionPlaceholder')}
              lineLabel={(index) => t('capsules.write.predictionLabel', { index })}
              items={draft.predictions}
              onChange={(predictions) => update({ predictions })}
            />
            <ItemsField
              title={t('capsules.questions')}
              hint={t('capsules.write.questionsHint')}
              placeholder={t('capsules.write.questionPlaceholder')}
              lineLabel={(index) => t('capsules.write.questionLabel', { index })}
              items={draft.questions}
              onChange={(questions) => update({ questions })}
            />
          </View>
          <AppText variant="caption" muted style={styles.explain}>
            {t('capsules.write.explain')}
            {noBackup ? ` ${t('capsules.write.noBackup')}` : ''}
          </AppText>
          <View style={styles.seal}>
            <SealButton
              label={t('capsules.seal.hold')}
              accessibilityLabel={date ? t('capsules.seal.a11y', { date }) : t('capsules.seal.a11yNoDate')}
              blocked={missing !== null}
              onBlocked={nudge}
              onHint={() => {
                setHinted(true);
                AccessibilityInfo.announceForAccessibility(t('capsules.seal.hint'));
              }}
              ask={{
                title: t('capsules.seal.askTitle'),
                text: t('capsules.seal.askText', { date }),
                confirm: t('capsules.seal.confirm'),
                cancel: t('common.cancel'),
              }}
              onSeal={seal}
            />
            {/* Always takes its line, so nothing moves under the finger when it appears. */}
            <AppText variant="label" color={missing && nudged === missing ? colors.danger : colors.accent} style={styles.hint}>
              {missing && nudged === missing ? t(MISSING_TEXT[missing]) : hinted && !missing ? t('capsules.seal.hint') : ' '}
            </AppText>
          </View>
        </Animated.View>
      </KeyboardAwareScrollView>
    </View>
  );

  return (
    <View style={styles.page}>
      <LetterGround />
      {reduceMotion ? (
        <Crossfade
          done={sealed !== null}
          from={page}
          to={
            sealed ? (
              <>
                <SkyBackdrop />
                <SealedView capsule={sealed} onDone={close} />
              </>
            ) : null
          }
        />
      ) : (
        <SceneView scene={scene} kind="seal" from={page} to={sealed ? <SealingView capsule={sealed} onDone={close} scene={scene} letter={face} /> : null} />
      )}
      <SkipLayer scene={scene} />
    </View>
  );
}

const MISSING_TEXT = { body: 'capsules.write.empty', term: 'capsules.write.missingTerm', photo: 'capsules.write.photoBusy' } as const;

const styles = StyleSheet.create({
  page: { flex: 1 },
  close: { position: 'absolute', left: spacing.lg },
  content: { padding: spacing.lg, gap: spacing.lg },
  sheet: { padding: spacing.xl, gap: spacing.md },
  face: { gap: spacing.md },
  // Eight lines to write on, however little is written.
  body: { minHeight: LETTER_TEXT.lineHeight * 8, padding: 0, textAlignVertical: 'top' },
  counter: { textAlign: 'right' },
  photos: { marginVertical: spacing.sm },
  term: { paddingHorizontal: spacing.sm, marginTop: spacing.sm },
  rest: { gap: spacing.lg },
  items: { gap: spacing.lg },
  explain: { paddingHorizontal: spacing.sm },
  seal: { gap: spacing.md },
  hint: { textAlign: 'center' },
});
