import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { InsightCard } from '@/components/insights/InsightCard';
import { AppText } from '@/components/ui';
import { formatClock, formatDuration } from '@/lib/health/format';
import type { SleepTiming, TimingMeans } from '@/lib/insights';
import { spacing } from '@/lib/theme';

import { MoreSection } from './SleepParts';

/**
 * When the main sleep began and ended: on average, during the week and at the weekend, and on
 * average in the range before. How close the bedtimes stayed together and the rules behind
 * "Mehr zeigen".
 */
export function SleepTimesCard({ timing }: { timing: SleepTiming }) {
  const { t } = useTranslation();
  const rows: { key: string; means: TimingMeans }[] = [{ key: 'all', means: timing.all }];
  if (timing.workdays) rows.push({ key: 'workdays', means: timing.workdays });
  if (timing.weekend) rows.push({ key: 'weekend', means: timing.weekend });

  return (
    <InsightCard title={t('insights.sleep.times.title')}>
      {rows.map(({ key, means }) => {
        const label = t(`insights.sleep.times.${key}`);
        const start = formatClock(means.bedtime);
        const end = formatClock(means.wake);
        return (
          <View key={key} style={styles.row} accessible accessibilityLabel={t('insights.sleep.times.a11y', { label, bedtime: start, wake: end })}>
            <AppText variant="label" style={styles.name}>
              {label}
            </AppText>
            <AppText variant="label">{t('insights.sleep.times.row', { bedtime: start, wake: end })}</AppText>
          </View>
        );
      })}
      {timing.previous ? (
        <AppText variant="caption" muted>
          {t('insights.sleep.times.before', { bedtime: formatClock(timing.previous.bedtime), wake: formatClock(timing.previous.wake) })}
        </AppText>
      ) : null}

      <MoreSection>
        <AppText variant="caption">{t('insights.sleep.times.spread', { duration: formatDuration(timing.spread) })}</AppText>
        <AppText variant="caption" muted>
          {t('insights.sleep.times.hint')}
        </AppText>
      </MoreSection>
    </InsightCard>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, minHeight: 28 },
  name: { flex: 1 },
});
