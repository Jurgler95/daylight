import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { CapsuleDayCard } from '@/components/capsules/CapsuleDayCard';
import { EntryCard } from '@/components/entry/EntryCard';
import { ExperimentDoneCard } from '@/components/experiments/ExperimentDoneCard';
import { ExperimentStartRow, ExperimentTodayCard, useOffersExperimentStart } from '@/components/experiments/ExperimentTodayCard';
import { HealthDayCard } from '@/components/health/HealthDayCard';
import { MoodPicker } from '@/components/mood/MoodPicker';
import { GoodTomorrowCard } from '@/components/outlook/GoodTomorrowCard';
import { OutlookDayCard } from '@/components/outlook/OutlookDayCard';
import { PlanCards } from '@/components/outlook/PlanCards';
import { BackupCard } from '@/components/today/BackupCard';
import { CapsulePostCard } from '@/components/today/CapsulePostCard';
import { DayStrip, type DayStripHandle } from '@/components/today/DayStrip';
import { FirstWeekCard } from '@/components/today/FirstWeekCard';
import { ImportOfferCard } from '@/components/today/ImportOfferCard';
import { LookbackCard } from '@/components/today/LookbackCard';
import { LowMoodCard } from '@/components/today/LowMoodCard';
import { NewYearCard } from '@/components/today/NewYearCard';
import { ReminderCard } from '@/components/today/ReminderCard';
import { ReviewCard } from '@/components/today/ReviewCard';
import { StreakChip } from '@/components/today/StreakChip';
import { StreakRescueCard } from '@/components/today/StreakRescueCard';
import { StreakRiskCard } from '@/components/today/StreakRiskCard';
import { SummaryCard } from '@/components/today/SummaryCard';
import { TurningDayCard } from '@/components/turning/TurningDayCard';
import { AppText, Button, Card, CardMotion, EmptyState, Screen } from '@/components/ui';
import { getDb } from '@/db';
import { countEntryDays, listEntryDetails } from '@/db/repositories/entries';
import { useCatalog } from '@/lib/catalog/useCatalog';
import { useDayLabel } from '@/lib/calendar/useDayLabel';
import { useCalendarMarkers } from '@/lib/calendar/useDayMarkers';
import { addDaysToDateString, daysBetween, formatLong, type DateString } from '@/lib/dates';
import { useToday } from '@/lib/dates/useToday';
import { useHealthDay } from '@/lib/health/useHealthDays';
import { INSIGHT_MINIMUMS } from '@/lib/insights/readiness';
import { upper } from '@/lib/i18n/language';
import { useDayMarked } from '@/lib/marked/useMarkedDays';
import { useHintOnToday } from '@/lib/outlook/useGoodTomorrow';
import { useOutlook } from '@/lib/outlook/useOutlook';
import { useReviewPrompt } from '@/lib/review/useReviewPrompt';
import { formatEntryValue } from '@/lib/scales/format';
import { useQuery } from '@/lib/store/dataVersion';
import { useSelectedDay } from '@/lib/store/selectedDay';
import { useStreaksEnabled } from '@/lib/streak/enabled';
import { useChipPulse, useStreak } from '@/lib/streak/useStreak';
import { useLowMoodNote } from '@/lib/support/useLowMoodNote';
import { spacing, useTheme } from '@/lib/theme';

export default function TodayScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const now = useToday();
  const [date, setDate] = useSelectedDay(now);
  const strip = useRef<DayStripHandle>(null);
  const catalog = useCatalog();
  const markers = useCalendarMarkers(now);
  const { enabled: outlookEnabled, outlook } = useOutlook(now);
  const allScales = useMemo(() => [...catalog.scaleById.values()], [catalog]);
  const { hint, morning, markShown } = useHintOnToday(now, allScales, outlook);
  const lowMood = useLowMoodNote(now);
  const dayLabel = useDayLabel(now);
  // The newest entry of the day on top.
  const entries = useQuery(() => listEntryDetails(getDb(), date, date).reverse(), [date]);
  const health = useHealthDay(date);
  // "Tag markieren" from the entry editor: a quiet line under the day's title.
  const marked = useDayMarked(date);
  // In the first week "Heute" offers no turning point and no self-experiment, only what the next days bring.
  const entryDays = useQuery(() => countEntryDays(getDb()), []);
  const firstWeek = entryDays < INSIGHT_MINIMUMS.diaryDays;
  const streak = useStreak(now);
  const streaksOn = useStreaksEnabled();
  const review = useReviewPrompt();
  const offerExperiment = useOffersExperimentStart(now);

  const offset = daysBetween(now, date);
  // The hint counts as given once it was on screen, today or on tomorrow's page, and not while an
  // entry or another screen lies on top of "Heute". In the morning it is yesterday's, counted then.
  const focused = useIsFocused();
  const hintOnScreen = focused && hint !== null && !morning && (offset === 0 || offset === 1);
  useEffect(() => {
    if (hintOnScreen) markShown();
  }, [hintOnScreen, markShown]);
  const isFuture = offset > 0;
  // Like the cards below, the streak belongs to today only, and only while it is switched on.
  const streakToday = offset === 0 && streaksOn;
  const streakChip = streakToday ? streak.chip : null;
  const chipPulse = useChipPulse(streakChip !== null);
  const outlookDay = outlookEnabled && outlook?.status === 'ready' ? outlook.days.find((day) => day.date === date) : undefined;
  const title =
    offset === 0
      ? t('tabs.today')
      : offset === -1
        ? t('today.yesterday')
        : offset === 1
          ? t('today.tomorrow')
          : offset > 0
            ? t('today.relFuture', { count: offset })
            : t('today.relPast', { count: -offset });

  // A day picked in the calendar (or today coming back at midnight) is scrolled into view;
  // a day tapped in the strip already is, and jumping under the finger would be jarring. The first
  // render is placed by the strip's initial index.
  const tapped = useRef<DateString | null>(date);
  useEffect(() => {
    if (tapped.current !== date) strip.current?.scrollToDate(date);
    tapped.current = null;
  }, [date]);

  const newEntry = (mood?: number) => router.push({ pathname: '/entry/new', params: mood === undefined ? { date } : { date, mood: String(mood) } });
  const fillIn = (day: DateString) => router.push({ pathname: '/entry/new', params: { date: day } });

  const pinned = (
    <>
      <View style={styles.strip}>
        <DayStrip
          ref={strip}
          today={now}
          selected={date}
          markers={markers}
          label={(day) => dayLabel(day, markers.get(day))}
          promising={hint?.date ?? null}
          onSelect={(day) => {
            tapped.current = day;
            setDate(day);
          }}
        />
      </View>
      <View style={styles.header}>
        {/* Keyed on the day, so the heading rolls in fresh whenever another day is picked. */}
        <Animated.View key={date} entering={FadeInDown.duration(140)} style={styles.headerText}>
          <AppText variant="caption" color={colors.accent} style={styles.eyebrow}>
            {upper(formatLong(date))}
          </AppText>
          <AppText variant="title" accessibilityRole="header">
            {title}
          </AppText>
          {marked && !isFuture ? (
            <View style={styles.marked}>
              <MaterialCommunityIcons name="bookmark" size={14} color={colors.marked} />
              <AppText variant="caption" muted>
                {t('today.markedDay')}
              </AppText>
            </View>
          ) : null}
        </Animated.View>
        {offset !== 0 ? <Button label={t('calendar.today')} variant="secondary" onPress={() => setDate(now)} /> : null}
        {streakChip ? (
          <StreakChip view={streakChip} pulse={chipPulse} onPress={() => router.navigate({ pathname: '/achievements', params: { focus: 'days' } })} />
        ) : null}
      </View>
    </>
  );

  // The picker is there until the day has an entry; after that a plain button adds another one.
  const picker = (
    <Card tone="accent">
      <AppText variant="headline">{t('today.ask')}</AppText>
      <MoodPicker moods={catalog.moods} onPick={newEntry} size={52} />
    </Card>
  );

  return (
    <Screen sticky={pinned}>
      <CardMotion value>
        {isFuture ? (
          <>
            {offset === 1 && hint && !morning ? <GoodTomorrowCard hint={hint} catalog={catalog} /> : null}
            <CapsuleDayCard date={date} today={now} />
            {outlookDay ? <OutlookDayCard day={outlookDay} catalog={catalog} /> : <EmptyState icon="sparkles-outline" label={t('today.future')} />}
            <PlanCards date={date} catalog={catalog} />
          </>
        ) : (
          <>
            {streakToday && streak.state.status === 'atRisk' ? (
              <StreakRiskCard days={streak.state.days} onFillIn={() => fillIn(addDaysToDateString(now, -1))} />
            ) : null}
            {streakToday && streak.rescue ? (
              <StreakRescueCard
                missing={streak.state.missing}
                restoredDays={streak.state.restoredDays ?? 0}
                onFillIn={fillIn}
                onDismiss={streak.dismissRescue}
              />
            ) : null}
            {offset === 0 && hint && morning ? <GoodTomorrowCard hint={hint} catalog={catalog} morning /> : null}
            {/* Above the entries: on a day with many of them the next one needs no scrolling. */}
            {entries.length === 0 ? picker : <Button label={t('today.another')} variant="secondary" onPress={() => newEntry()} />}
            {entries.map((entry) => (
              <EntryCard
                key={entry.id}
                entry={entry}
                catalog={catalog}
                scaleLabel={(scale, value) =>
                  scale.kind === 'rating' ? t('entry.scaleLine', { name: scale.name, value, max: scale.max }) : `${scale.name} ${formatEntryValue(scale, value)}`
                }
                editLabel={t('today.editHint')}
                photoLabel={t('photo.open')}
                onEdit={() => router.push({ pathname: '/entry/[id]', params: { id: String(entry.id) } })}
              />
            ))}
            {/* Post and a finished self-experiment before every other card, right below what the day itself is about. */}
            {offset === 0 ? <CapsulePostCard today={now} /> : null}
            {offset === 0 ? <ExperimentDoneCard today={now} /> : null}
            {offset === 0 && entries.length === 0 ? <ImportOfferCard /> : null}
            <CapsuleDayCard date={date} today={now} />
            {health ? <HealthDayCard day={health} /> : null}
            {offset === 0 && review.show ? <ReviewCard onRate={review.rate} onDismiss={review.dismiss} /> : null}
            {offset === 0 ? <ReminderCard /> : null}
            {offset === 0 ? <ExperimentTodayCard today={now} /> : null}
            {offset === 0 && hint && !morning ? <GoodTomorrowCard hint={hint} catalog={catalog} /> : null}
            {entries.length > 0 ? (
              <TurningDayCard date={date} offerMark={!firstWeek} extra={offset === 0 && offerExperiment && !firstWeek ? <ExperimentStartRow /> : null} />
            ) : null}
            {offset === 0 && entries.length > 0 && firstWeek ? <FirstWeekCard days={entryDays} /> : null}
            {offset === 0 ? <LookbackCard date={date} catalog={catalog} onOpenDay={setDate} /> : null}
            {offset === 0 ? <SummaryCard today={now} /> : null}
            {offset === 0 ? <NewYearCard today={now} /> : null}
            {offset === 0 && lowMood.show ? <LowMoodCard onDismiss={lowMood.dismiss} /> : null}
            {offset === 0 ? <BackupCard /> : null}
          </>
        )}
      </CardMotion>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // Full bleed, so days scroll off both edges of the screen instead of the card gutter.
  strip: { marginHorizontal: -spacing.lg },
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md, marginBottom: spacing.sm },
  headerText: { flex: 1, gap: spacing.xs },
  eyebrow: { letterSpacing: 1 },
  marked: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
