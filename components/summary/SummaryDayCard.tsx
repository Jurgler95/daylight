import { Ionicons } from '@expo/vector-icons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { MoodBadge } from '@/components/mood/MoodBadge';
import { openPhoto } from '@/components/photo/openPhoto';
import { Photo } from '@/components/photo/Photo';
import { AppText, Card, PressableScale } from '@/components/ui';
import type { Activity } from '@/db/schema';
import { levelMood, type Catalog } from '@/lib/catalog/catalog';
import { formatLong } from '@/lib/dates';
import { haptics } from '@/lib/haptics';
import type { IconName } from '@/lib/icons';
import type { SummaryDay } from '@/lib/summary';
import { TOUCH_TARGET, radius, spacing, useTheme } from '@/lib/theme';

import { ShareSlot } from './share';

/** Activities shown on a day before "+N". */
const SHOWN_ACTIVITIES = 6;
/** The photo in the timeline is a thumbnail; expo-image decodes it at this size, never in full. */
const THUMB = 96;

const orderCache = new WeakMap<Catalog, Map<number, number>>();

/** The day's activities in display order (group, then order inside it), not in the order they were ticked. */
function sortedActivities(catalog: Catalog, ids: readonly number[]): Activity[] {
  let order = orderCache.get(catalog);
  if (!order) {
    order = new Map(catalog.activities.map((activity, index) => [activity.id, index]));
    orderCache.set(catalog, order);
  }
  const known = order;
  return ids
    .map((id) => catalog.activityById.get(id))
    .filter((activity): activity is Activity => activity !== undefined)
    .sort((a, b) => (known.get(a.id) ?? 0) - (known.get(b.id) ?? 0));
}

interface Props {
  day: SummaryDay;
  catalog: Catalog;
  onOpen: (day: SummaryDay) => void;
  /** The menu of the day, with "Nicht in Zusammenfassungen zeigen". */
  onMenu: (day: SummaryDay) => void;
}

/**
 * One day of the timeline: date, mood, activities, the start of the note and a small first photo.
 * Tapping opens the day; the menu takes it out of every summary (E6). Neutral words only (E5).
 */
export const SummaryDayCard = memo(function SummaryDayCard({ day, catalog, onOpen, onMenu }: Props) {
  const { t } = useTranslation();
  const { colors, mood: moodColors } = useTheme();
  const mood = levelMood(catalog, day.level);
  const activities = sortedActivities(catalog, day.activityIds);
  const shown = activities.slice(0, SHOWN_ACTIVITIES);
  const date = formatLong(day.date);
  const note = day.note ? (day.noteCut ? `${day.note} …` : day.note) : null;
  const marks = [
    day.position === 'below' && day.recovered ? t('summary.day.recovered') : null,
    day.turningPoint ? t('summary.day.turning', { title: day.turningPoint.title }) : null,
    ...day.experimentsStarted.map((experiment) => t('summary.day.experimentStarted', { title: experiment.title })),
    ...day.experimentsEnded.map((experiment) => t('summary.day.experimentEnded', { title: experiment.title })),
  ].filter((mark): mark is string => mark !== null);
  const spoken = [date, mood.label, ...marks, activities.map((activity) => activity.name).join(', '), note].filter(Boolean).join('. ');

  return (
    <Card>
      <View style={styles.head}>
        <PressableScale
          pressedScale={0.98}
          onPress={() => {
            haptics.tap();
            onOpen(day);
          }}
          accessibilityRole="button"
          accessibilityLabel={spoken}
          accessibilityHint={t('lookback.hint')}
          style={styles.open}
        >
          <MoodBadge level={day.level} icon={mood.icon} size={44} />
          <View style={styles.flex}>
            <AppText variant="caption" muted>
              {date}
            </AppText>
            <AppText variant="headline" color={moodColors[day.level].strong}>
              {mood.label}
            </AppText>
          </View>
        </PressableScale>
        <ShareSlot target={{ kind: 'day', day }} />
        <Pressable
          onPress={() => onMenu(day)}
          accessibilityRole="button"
          accessibilityLabel={t('summary.day.menu', { date })}
          hitSlop={4}
          style={({ pressed }) => [styles.menu, { opacity: pressed ? 0.6 : 1 }]}
        >
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.textMuted} />
        </Pressable>
      </View>
      {marks.map((mark) => (
        <AppText key={mark} variant="caption" color={colors.accent}>
          {mark}
        </AppText>
      ))}
      {shown.length > 0 ? (
        <View style={styles.pills} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {shown.map((activity) => (
            <View key={activity.id} style={[styles.pill, { backgroundColor: colors.surfaceMuted }]}>
              <MaterialCommunityIcons name={activity.icon as IconName} size={16} color={colors.text} />
              <AppText variant="caption">{activity.name}</AppText>
            </View>
          ))}
          {activities.length > shown.length ? (
            <View style={[styles.pill, { backgroundColor: colors.surfaceMuted }]}>
              <AppText variant="caption">{t('summary.day.more', { more: activities.length - shown.length })}</AppText>
            </View>
          ) : null}
        </View>
      ) : null}
      {note || day.photo ? (
        <View style={styles.body}>
          {note ? (
            <AppText style={styles.flex} importantForAccessibility="no">
              {note}
            </AppText>
          ) : (
            <View style={styles.flex} />
          )}
          {day.photo ? (
            <Pressable onPress={() => openPhoto(day.photo!.file)} accessibilityRole="imagebutton" accessibilityLabel={t('photo.open')}>
              <Photo name={day.photo.file} style={[styles.photo, { backgroundColor: colors.surfaceMuted }]} />
              {day.photoCount > 1 ? (
                <View style={[styles.count, { backgroundColor: colors.surface }]}>
                  <AppText variant="caption">{t('summary.day.more', { more: day.photoCount - 1 })}</AppText>
                </View>
              ) : null}
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  open: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: TOUCH_TARGET, borderRadius: radius.sm },
  menu: { width: TOUCH_TARGET, height: TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  pill: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.pill },
  body: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  photo: { width: THUMB, height: THUMB, borderRadius: radius.sm },
  count: { position: 'absolute', right: 4, bottom: 4, borderRadius: radius.pill, paddingHorizontal: spacing.xs },
});
