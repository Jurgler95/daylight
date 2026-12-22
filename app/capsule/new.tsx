import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Alert, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Animated, { FadeIn, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Crossfade } from '@/components/capsules/Crossfade';
import { Desk } from '@/components/capsules/Desk';
import { DeskIconButton } from '@/components/capsules/DeskIconButton';
import { ItemsField } from '@/components/capsules/ItemsField';
import { LetterSheet } from '@/components/capsules/LetterSheet';
import { PhotoPrints } from '@/components/capsules/PhotoPrints';
import { LETTER_DATE, LETTER_TEXT, usePost } from '@/components/capsules/post';
import { SealButton } from '@/components/capsules/SealButton';
import { SealedView } from '@/components/capsules/SealedView';
import { TermPicker } from '@/components/capsules/TermPicker';
import { AppText } from '@/components/ui';
import { getDb } from '@/db';
import { sealCapsule, type ClosedCapsule } from '@/db/repositories/capsules';
import { BODY_MAX_LENGTH, MAX_CAPSULE_PHOTOS, openOnOf, openOnProblem } from '@/lib/capsules/rules';
import { useCapsule } from '@/lib/capsules/useCapsules';
import { useCapsuleDraft } from '@/lib/capsules/useCapsuleDraft';
import { formatDayMonthYear } from '@/lib/dates';
import { useToday } from '@/lib/dates/useToday';
import { haptics } from '@/lib/haptics';
import { pickPhotos } from '@/lib/photos/pick';
import { mutate } from '@/lib/store/dataVersion';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { MAX_FONT_SCALE, spacing, withAlpha } from '@/lib/theme';

/** From here on the letter says how much room is left. */
const COUNTER_FROM = 9_500;
/** When the parts lie down on the desk, after it has faded in. */
const ENTER = { sheet: 100, term: 300, rest: 420 };

/** What keeps a letter from being sealed, said where it is missing. */
type Missing = 'body' | 'term' | 'photo';

/**
 * `/capsule/new`, or `?reply=<id>` to answer a letter: a sheet of paper, the day it may open, and the
 * seal. Two sentences are a whole letter; everything else is folded away. Leaving never asks, the
 * draft stays. Sealing saves first and only then changes the picture.
 */
export default function WriteCapsuleScreen() {
  const { t } = useTranslation();
  const post = usePost();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const reduceMotion = useReducedMotion();
  const today = useToday();
  const { reply } = useLocalSearchParams<{ reply?: string }>();
  const { draft, resumed, current, update, updatePhotos, finish } = useCapsuleDraft(reply && /^\d+$/.test(reply) ? Number(reply) : null, today);
  const answered = useCapsule(draft.reply_to?.id ?? -1);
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
      return true;
    } catch {
      // Never the reason itself: nothing of the letter may turn up in a message.
      Alert.alert(t('common.error'), t('capsules.write.failed'));
      return false;
    }
  };

  const date = openOn ? formatDayMonthYear(openOn) : null;
  const left = BODY_MAX_LENGTH - draft.body.length;

  const page = (
    <KeyboardAwareScrollView
      bottomOffset={spacing.xxl}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.xxl }]}
    >
      <DeskIconButton icon="close" label={t('common.close')} onPress={close} />

      <Animated.View entering={still ? undefined : FadeInDown.delay(ENTER.sheet).duration(450)}>
        <Animated.View style={shakeStyle}>
          <LetterSheet>
            <View style={styles.head}>
              {draft.reply_to && answered ? (
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[LETTER_DATE, styles.reply, { color: post.inkSoft }]}>
                  {t('capsules.replyTo', { date: formatDayMonthYear(answered.written_on) })}
                </Text>
              ) : null}
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[LETTER_DATE, styles.date, { color: post.inkSoft }]}>
                {formatDayMonthYear(today)}
              </Text>
            </View>
            <TextInput
              ref={bodyRef}
              value={draft.body}
              onChangeText={(body) => {
                update({ body });
                if (body.trim()) setNudged(null);
              }}
              placeholder={t('capsules.write.placeholder')}
              placeholderTextColor={post.inkSoft}
              cursorColor={post.stamp}
              selectionColor={withAlpha(post.stamp, 0.4)}
              accessibilityLabel={t('capsules.write.bodyLabel')}
              accessibilityHint={t('capsules.write.placeholder')}
              maxLength={BODY_MAX_LENGTH}
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              multiline
              scrollEnabled={false}
              style={[LETTER_TEXT, styles.body, { color: post.ink }]}
            />
            {nudged === 'body' && missing === 'body' ? (
              <AppText variant="label" color={post.alert} style={styles.alert}>
                {t('capsules.write.empty')}
              </AppText>
            ) : null}
            {draft.body.length >= COUNTER_FROM ? (
              <AppText variant="caption" color={left === 0 ? post.alert : post.inkSoft} style={styles.counter}>
                {t('capsules.write.left', { count: left })}
              </AppText>
            ) : null}
            {draft.photos.length > 0 ? (
              <View style={styles.prints}>
                <PhotoPrints photos={draft.photos} size={84} onRemove={(name) => updatePhotos((photos) => photos.filter((other) => other !== name))} />
              </View>
            ) : null}
            {draft.photos.length < MAX_CAPSULE_PHOTOS ? (
              <Pressable
                onPress={() => void addPhoto()}
                disabled={picking}
                accessibilityRole="button"
                accessibilityLabel={t('photo.add')}
                accessibilityState={{ disabled: picking }}
                style={({ pressed }) => [styles.addPhoto, { borderTopColor: post.paperLine, opacity: pressed ? 0.6 : 1 }]}
              >
                <Ionicons name="image-outline" size={20} color={post.inkSoft} />
                <AppText variant="label" color={post.ink} style={styles.addPhotoText}>
                  {t('photo.add')}
                </AppText>
              </Pressable>
            ) : null}
          </LetterSheet>
        </Animated.View>
      </Animated.View>

      <Animated.View entering={still ? undefined : FadeIn.delay(ENTER.term).duration(350)} style={styles.term}>
        <TermPicker
          term={draft.term}
          today={today}
          onChange={(term) => {
            update({ term });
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
        <AppText variant="caption" color={post.onDeskSoft} style={styles.explain}>
          {t('capsules.write.explain')}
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
          <AppText variant="label" color={post.brass} style={styles.hint}>
            {missing && nudged === missing ? t(MISSING_TEXT[missing]) : hinted && !missing ? t('capsules.seal.hint') : ' '}
          </AppText>
        </View>
      </Animated.View>
    </KeyboardAwareScrollView>
  );

  return (
    <Desk>
      <Crossfade done={sealed !== null} from={page} to={sealed ? <SealedView capsule={sealed} onDone={close} /> : null} />
    </Desk>
  );
}

const MISSING_TEXT = { body: 'capsules.write.empty', term: 'capsules.write.missingTerm', photo: 'capsules.write.photoBusy' } as const;

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.lg, gap: spacing.xl },
  head: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: spacing.lg, marginBottom: spacing.md },
  reply: { flexGrow: 1, flexShrink: 1, flexBasis: 150 },
  date: { marginLeft: 'auto', textAlign: 'right' },
  // Eight lines of paper, however little is written.
  body: { minHeight: LETTER_TEXT.lineHeight * 8, padding: 0, textAlignVertical: 'top' },
  alert: { marginTop: spacing.sm },
  counter: { marginTop: spacing.sm, textAlign: 'right' },
  prints: { marginTop: spacing.xl, marginBottom: spacing.lg },
  addPhoto: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 48, marginTop: spacing.md, marginBottom: -spacing.md, borderTopWidth: 1 },
  addPhotoText: { flexShrink: 1 },
  term: { paddingHorizontal: spacing.sm },
  rest: { gap: spacing.xl },
  items: { gap: spacing.md },
  explain: { paddingHorizontal: spacing.sm },
  seal: { gap: spacing.md, alignItems: 'center' },
  hint: { textAlign: 'center' },
});
