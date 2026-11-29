import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, EmptyState, ListRow, Screen } from '@/components/ui';
import { formatMonthYear, formatShortWithYear, type DateString } from '@/lib/dates';
import { useToday } from '@/lib/dates/useToday';
import { upper } from '@/lib/i18n/language';
import { useQuery } from '@/lib/store/dataVersion';
import { readEntryDays } from '@/lib/streak/celebrate';
import { countEntryDays, isSoFar, MIN_MONTH_DAYS, type SummaryPeriod } from '@/lib/summary';
import { readSummaryHiddenDays, showInSummaries } from '@/lib/summary/stored';
import { useSummaryList } from '@/lib/summary/useSummary';
import { spacing } from '@/lib/theme';

/**
 * Every summary that can be opened, years on top, then months, newest first (E1). Counted from the
 * cached entry days only, no model (E13). Below, the days taken out of the summaries, to bring back.
 */
export default function SummariesScreen() {
  const { t } = useTranslation();
  const today = useToday();
  const periods = useSummaryList(today);
  const counts = useQuery(() => countEntryDays(readEntryDays(), today), [today]);
  const hidden = useQuery(() => [...readSummaryHiddenDays()].sort().reverse() as DateString[], []);
  const years = periods.filter((period) => period.kind === 'year');
  const months = periods.filter((period) => period.kind === 'month');

  const row = (period: SummaryPeriod) => (
    <ListRow
      key={period.key}
      icon={period.kind === 'year' ? 'albums-outline' : 'calendar-outline'}
      label={period.kind === 'year' ? (isSoFar(period, today) ? t('summary.list.yearSoFar', { year: period.year }) : String(period.year)) : formatMonthYear(period.from)}
      value={t('insights.days', { count: counts.get(period.key) ?? 0 })}
      onPress={() => router.push({ pathname: '/summary/[key]', params: { key: period.key } })}
    />
  );

  return (
    <Screen back backLabel={t('common.back')} title={t('settings.summaries')}>
      {periods.length === 0 ? <EmptyState icon="albums-outline" label={t('summary.list.empty', { days: MIN_MONTH_DAYS })} /> : null}
      {years.length > 0 ? (
        <Card>
          <AppText variant="caption" muted>
            {upper(t('summary.list.years'))}
          </AppText>
          {years.map(row)}
        </Card>
      ) : null}
      {months.length > 0 ? (
        <Card>
          <AppText variant="caption" muted>
            {upper(t('summary.list.months'))}
          </AppText>
          {months.map(row)}
        </Card>
      ) : null}
      {hidden.length > 0 ? (
        <Card tone="muted">
          <AppText variant="caption" muted>
            {upper(t('summary.list.hidden'))}
          </AppText>
          <AppText variant="caption" muted>
            {t('summary.list.hiddenHint')}
          </AppText>
          {hidden.map((date) => (
            <View key={date} style={styles.hidden}>
              <AppText style={styles.flex}>{formatShortWithYear(date)}</AppText>
              <Button
                label={t('summary.list.show')}
                accessibilityLabel={t('summary.list.showLabel', { date: formatShortWithYear(date) })}
                variant="ghost"
                onPress={() => showInSummaries(date)}
              />
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hidden: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
