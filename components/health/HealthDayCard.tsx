import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText, Card } from '@/components/ui';
import type { HealthDay } from '@/db/schema';
import { formatClock, formatDuration, formatSteps } from '@/lib/health/format';
import { upper } from '@/lib/i18n/language';
import type { IconName } from '@/lib/icons';
import { radius, spacing, useTheme } from '@/lib/theme';

interface Props {
  day: HealthDay;
}

interface Tile {
  key: string;
  icon: IconName;
  value: string;
  label: string;
}

/** The day's values from Health Connect on "Heute", one tile each; missing values leave no gap. */
export function HealthDayCard({ day }: Props) {
  const { t } = useTranslation();
  const { colors, tiles: tints } = useTheme();
  const tiles: Tile[] = [];
  if (day.sleep_minutes !== null) tiles.push({ key: 'sleep', icon: 'power-sleep', value: formatDuration(day.sleep_minutes), label: t('health.day.sleep') });
  if (day.steps !== null) tiles.push({ key: 'steps', icon: 'shoe-print', value: formatSteps(day.steps), label: t('health.day.steps') });
  if (day.exercise_minutes !== null && day.exercise_minutes > 0) {
    tiles.push({ key: 'exercise', icon: 'run', value: formatDuration(day.exercise_minutes), label: t('health.day.exercise') });
  }
  if (day.resting_hr !== null) tiles.push({ key: 'hr', icon: 'heart-pulse', value: t('health.day.bpm', { value: day.resting_hr }), label: t('health.day.restingHr') });
  if (tiles.length === 0) return null;
  const sleepLines = [
    day.sleep_start !== null && day.sleep_end !== null ? t('health.day.sleepTimes', { start: formatClock(day.sleep_start), end: formatClock(day.sleep_end) }) : null,
    day.deep_minutes !== null
      ? t('health.day.sleepStages', { deep: formatDuration(day.deep_minutes), rem: formatDuration(day.rem_minutes ?? 0), awake: formatDuration(day.awake_minutes ?? 0) })
      : null,
  ].filter((line): line is string => line !== null);

  return (
    <Card>
      <AppText variant="caption" muted accessibilityRole="header">
        {upper(t('health.day.title'))}
      </AppText>
      <View style={styles.grid}>
        {tiles.map((tile, i) => {
          const tint = tints[(i + 3) % tints.length]!;
          return (
            <View key={tile.key} style={styles.tile} accessible accessibilityLabel={`${tile.label}: ${tile.value}`}>
              <View style={[styles.icon, { backgroundColor: tint.soft }]}>
                <MaterialCommunityIcons name={tile.icon} size={20} color={tint.strong} />
              </View>
              <View style={styles.text}>
                <AppText variant="headline">{tile.value}</AppText>
                <AppText variant="caption" color={colors.textMuted}>
                  {tile.label}
                </AppText>
              </View>
            </View>
          );
        })}
      </View>
      {sleepLines.length > 0 ? (
        <View style={styles.sleep} accessible accessibilityLabel={`${t('health.day.sleep')}: ${sleepLines.join(', ')}`}>
          <MaterialCommunityIcons name="weather-night" size={16} color={colors.textMuted} />
          <AppText variant="caption" muted style={styles.text}>
            {sleepLines.join(' · ')}
          </AppText>
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.md },
  tile: { width: '50%', flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingRight: spacing.sm },
  icon: { width: 36, height: 36, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1 },
  sleep: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
