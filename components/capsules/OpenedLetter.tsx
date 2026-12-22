import { router } from 'expo-router';
import { useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, AppState, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Animated, { useAnimatedStyle, useSharedValue, type AnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Button, Card } from '@/components/ui';
import { getDb } from '@/db';
import { setAnswer, setOutcome, type CapsulePrediction, type CapsuleQuestion, type OpenedCapsule } from '@/db/repositories/capsules';
import { hasEntryOn } from '@/db/repositories/entries';
import { CAPSULE_OUTCOMES } from '@/db/schema';
import { ANSWER_MAX_LENGTH, openedOn } from '@/lib/capsules/rules';
import { useCapsule } from '@/lib/capsules/useCapsules';
import { formatDayMonthYear, formatShortWithYear, type DateString } from '@/lib/dates';
import { debounce, DRAFT_SAVE_DELAY_MS } from '@/lib/entry/savedDrafts';
import { haptics } from '@/lib/haptics';
import { mutate, useDataVersion, useQuery } from '@/lib/store/dataVersion';
import { useSelectedDayStore } from '@/lib/store/selectedDay';
import { LARGE_FONT_SCALE, MAX_FONT_SCALE, radius, spacing, TOUCH_TARGET, useTheme } from '@/lib/theme';

import { faceText, LETTER_TEXT, useLetterSize } from './FoldedLetter';
import { LetterBar } from './LetterBar';
import { LetterPhotos } from './LetterPhotos';
import { Postmark } from './Postmark';
import { OPEN_SCRIPT, OPEN_STEPS, partStep, progressAt } from './script';
import type { Scene } from './useScene';

/** A date that stays on one line: "Geschrieben am" may break off, "22." may not. */
const unbroken = (date: DateString) => formatDayMonthYear(date).replace(/ /g, '\u00A0');

/** The top of an opened letter: when it was written, which leads to that day, and the postmark. */
export function LetterHead({ capsule, today, stampStyle }: { capsule: OpenedCapsule; today: DateString; stampStyle?: AnimatedStyle<ViewStyle> }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const large = fontScale >= LARGE_FONT_SCALE;
  const answered = useCapsule(capsule.reply_to ?? -1);
  const hasDay = useQuery(() => hasEntryOn(getDb(), capsule.written_on), [capsule.written_on]);
  const written = t('capsules.writtenOn', { date: unbroken(capsule.written_on) });
  const opened = openedOn(capsule);

  const openDay = () => {
    useSelectedDayStore.getState().pick(capsule.written_on < today ? capsule.written_on : null);
    router.navigate('/');
  };

  return (
    <View style={[styles.head, large && styles.headLarge]}>
      <View style={large ? null : styles.headText}>
        {hasDay ? (
          <Link text={written} hint={t('capsules.letter.openDay')} onPress={openDay} />
        ) : (
          <View style={styles.link}>
            <AppText variant="label" color={colors.textMuted}>
              {written}
            </AppText>
          </View>
        )}
        {answered ? (
          <Link
            text={t('capsules.replyTo', { date: unbroken(answered.written_on) })}
            onPress={() => router.push({ pathname: '/capsule/[id]', params: { id: String(answered.id) } })}
          />
        ) : null}
      </View>
      <Animated.View style={[styles.postmark, stampStyle]}>
        <Postmark
          written={formatShortWithYear(capsule.written_on)}
          opened={formatShortWithYear(opened)}
          label={t('capsules.letter.stamp', { written: formatDayMonthYear(capsule.written_on), opened: formatDayMonthYear(opened) })}
        />
      </Animated.View>
    </View>
  );
}

/** What the folded letter shows while it is opened: the same head and text in the same places, not stamped yet. */
export function LetterFace({ capsule, today }: { capsule: OpenedCapsule; today: DateString }) {
  const { colors } = useTheme();
  return (
    <>
      <LetterHead capsule={capsule} today={today} stampStyle={styles.unstamped} />
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[LETTER_TEXT, { color: colors.text }]}>
        {faceText(capsule.body)}
      </Text>
    </>
  );
}

interface Props {
  capsule: OpenedCapsule;
  today: DateString;
  /** The scene that leads here: the postmark lands and the parts below arrive with its clock. */
  scene?: Scene;
}

/** An opened letter to read, with everything to tick off and answer, and "Antworten" at the end. */
export function OpenedLetter({ capsule, today, scene }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useLetterSize();
  const body = useRef<Text>(null);
  // Without a scene the letter simply lies there, as after its end.
  const still = useSharedValue(1);
  const clock = scene?.clock ?? still;
  const { duration } = OPEN_SCRIPT;
  const stampStyle = useAnimatedStyle(() => {
    const landed = progressAt(clock.value * duration, OPEN_STEPS.stamp);
    return { opacity: Math.min(1, landed * 2), transform: [{ scale: 1.4 - 0.4 * landed }] };
  });
  const arrived = scene?.phase === 'over';
  useEffect(() => {
    if (arrived && body.current) AccessibilityInfo.sendAccessibilityEvent(body.current, 'focus');
  }, [arrived]);

  // One after the other, without a gap for what this letter does not have.
  const order = [capsule.photos.length > 0, capsule.predictions.length > 0, capsule.questions.length > 0];
  const place = (index: number) => order.slice(0, index).filter(Boolean).length;

  return (
    <View style={styles.page}>
      <LetterBar title={t('capsules.list.letter', { date: formatDayMonthYear(capsule.written_on) })} buttons={2} />
      <KeyboardAwareScrollView
        bottomOffset={spacing.xxl}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xxl }]}
      >
        <Card style={[styles.sheet, { minHeight: height }]}>
          <LetterHead capsule={capsule} today={today} stampStyle={stampStyle} />
          <Text ref={body} selectable maxFontSizeMultiplier={MAX_FONT_SCALE} style={[LETTER_TEXT, { color: colors.text }]}>
            {capsule.body}
          </Text>
          {capsule.photos.length > 0 ? (
            <Part clock={clock} index={place(0)} style={styles.photos}>
              <LetterPhotos photos={capsule.photos} />
            </Part>
          ) : null}
        </Card>

        {capsule.predictions.length > 0 ? (
          <Part clock={clock} index={place(1)}>
            <Card style={styles.items}>
              <AppText variant="headline" accessibilityRole="header">
                {t('capsules.predictions')}
              </AppText>
              {capsule.predictions.map((prediction) => (
                <Prediction key={prediction.id} prediction={prediction} />
              ))}
            </Card>
          </Part>
        ) : null}

        {capsule.questions.length > 0 ? (
          <Part clock={clock} index={place(2)}>
            <Card style={styles.items}>
              <AppText variant="headline" accessibilityRole="header">
                {t('capsules.questions')}
              </AppText>
              {capsule.questions.map((question) => (
                <Question key={question.id} question={question} />
              ))}
            </Card>
          </Part>
        ) : null}

        <Part clock={clock} index={place(3)}>
          <Button label={t('capsules.letter.reply')} onPress={() => router.push({ pathname: '/capsule/new', params: { reply: String(capsule.id) } })} />
        </Part>
      </KeyboardAwareScrollView>
    </View>
  );
}

/** Rises in at its turn once the postmark has landed. */
function Part({ clock, index, style, children }: PropsWithChildren<{ clock: SharedValue<number>; index: number; style?: ViewStyle }>) {
  const { duration } = OPEN_SCRIPT;
  const arriving = useAnimatedStyle(() => {
    const progress = progressAt(clock.value * duration, partStep(index));
    return { opacity: progress, transform: [{ translateY: 12 * (1 - progress) }] };
  });
  return <Animated.View style={[style, arriving]}>{children}</Animated.View>;
}

/** A line at the head of the letter that leads somewhere. */
function Link({ text, hint, onPress }: { text: string; hint?: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      accessibilityRole="link"
      accessibilityHint={hint}
      style={({ pressed }) => [styles.link, { opacity: pressed ? 0.6 : 1 }]}
    >
      <AppText variant="label" color={colors.accent}>
        {text}
      </AppText>
    </Pressable>
  );
}

/** How a prediction turned out, one of three; a second tap takes it back. */
function Prediction({ prediction }: { prediction: CapsulePrediction }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={styles.item}>
      <AppText>
        {prediction.text}
      </AppText>
      <View style={styles.outcomes} accessibilityRole="radiogroup" accessibilityLabel={prediction.text}>
        {CAPSULE_OUTCOMES.map((outcome) => {
          const selected = prediction.outcome === outcome;
          const label = t(`capsules.outcome.${outcome}`);
          return (
            <Pressable
              key={outcome}
              onPress={() => {
                haptics.on();
                mutate(() => setOutcome(getDb(), prediction.id, selected ? null : outcome));
              }}
              accessibilityRole="radio"
              accessibilityLabel={`${prediction.text}: ${label}`}
              accessibilityState={{ checked: selected, selected }}
              style={({ pressed }) => [styles.outcome, { backgroundColor: selected ? colors.accent : colors.surfaceMuted, opacity: pressed ? 0.7 : 1 }]}
            >
              <AppText variant="label" color={selected ? colors.textOnAccent : colors.text}>
                {label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * Keeps an answer shortly after the last key. The rest of the app hears of it only with `settle`: a new
 * data version reads half the diary again, too much between two words of a long answer.
 */
function createAnswerKeeper(id: number, text: () => string) {
  let unheard = false;
  const saver = debounce(() => {
    try {
      setAnswer(getDb(), id, text());
      unheard = true;
    } catch {
      // The letter was deleted while its answer was waiting to be written.
    }
  }, DRAFT_SAVE_DELAY_MS);
  return {
    changed: saver.schedule,
    settle: () => {
      saver.flush();
      if (!unheard) return;
      unheard = false;
      useDataVersion.getState().bump();
    },
  };
}

/** A question to the later self and its answer, kept while it is written, at the latest when the field, the letter or the app is left. */
function Question({ question }: { question: CapsuleQuestion }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [text, setText] = useState(question.answer ?? '');
  const latest = useRef(text);
  const [keeper] = useState(() => createAnswerKeeper(question.id, () => latest.current));
  useEffect(() => {
    // Android may end the app any time once it is in the background.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') keeper.settle();
    });
    return () => {
      subscription.remove();
      keeper.settle();
    };
  }, [keeper]);

  return (
    <View style={styles.item}>
      <AppText>
        {question.text}
      </AppText>
      <TextInput
        value={text}
        onChangeText={(next) => {
          latest.current = next;
          setText(next);
          keeper.changed();
        }}
        onBlur={keeper.settle}
        placeholder={t('capsules.letter.answerPlaceholder')}
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={t('capsules.letter.answerLabel', { question: question.text })}
        maxLength={ANSWER_MAX_LENGTH}
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        multiline
        scrollEnabled={false}
        style={[styles.answer, { color: colors.text, backgroundColor: colors.surfaceMuted }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.lg },
  sheet: { padding: spacing.xl, gap: 0 },
  head: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.lg },
  // The postmark above the text instead of beside it.
  headLarge: { flexDirection: 'column-reverse', gap: spacing.md },
  headText: { flex: 1 },
  // Out into the margin a little, as a stamp never sits straight.
  postmark: { alignSelf: 'flex-start', marginLeft: 'auto', marginTop: -spacing.sm, marginRight: -spacing.md },
  unstamped: { opacity: 0 },
  link: { minHeight: TOUCH_TARGET, justifyContent: 'center' },
  photos: { marginTop: spacing.xl },
  items: { gap: spacing.lg },
  item: { gap: spacing.md },
  outcomes: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  outcome: { minHeight: TOUCH_TARGET, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.pill, justifyContent: 'center' },
  answer: { fontSize: 16, minHeight: 56, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderRadius: radius.sm, textAlignVertical: 'top' },
});
