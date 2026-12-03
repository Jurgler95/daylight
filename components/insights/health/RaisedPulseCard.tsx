import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { InsightCard } from '@/components/insights/InsightCard';
import { AppText } from '@/components/ui';
import { formatShortWithYear } from '@/lib/dates';
import { HR_RAISED_BPM, type RaisedPulse } from '@/lib/insights';
import { spacing } from '@/lib/theme';

import { MoreSection } from './SleepParts';

/**
 * Days whose resting pulse stood out against the weeks before, now and in the range before, and
 * how often a short night came first. The latest of them and the rule behind "Mehr zeigen". How
 * mood went on those days is on "Zusammenhänge".
 */
export function RaisedPulseCard({ pulse }: { pulse: RaisedPulse }) {
  const { t } = useTranslation();
  return (
    <InsightCard title={t('insights.sleep.pulse.title')}>
      <AppText>{t('insights.sleep.pulse.summary', { raised: pulse.raised, count: pulse.days })}</AppText>
      {pulse.previous ? (
        <AppText variant="caption" muted>
          {t('insights.sleep.pulse.before', { raised: pulse.previous.raised, days: pulse.previous.days })}
        </AppText>
      ) : null}
      {pulse.shortNight ? <AppText variant="caption">{t('insights.sleep.pulse.shortNight', pulse.shortNight)}</AppText> : null}
      <AppText variant="caption" muted>
        {t('insights.sleep.pulse.hint')}
      </AppText>

      <MoreSection>
        <AppText variant="caption">{t('insights.sleep.pulse.rule', { bpm: HR_RAISED_BPM })}</AppText>
        {pulse.latest.length > 0 ? (
          <View style={styles.list}>
            <AppText variant="label" muted>
              {t('insights.sleep.pulse.latest')}
            </AppText>
            {pulse.latest.map((day) => {
              const date = formatShortWithYear(day.date);
              const value = t('insights.sleep.pulse.day', { value: day.value, norm: day.norm });
              return (
                <View key={day.date} style={styles.row} accessible accessibilityLabel={`${date}: ${value}`}>
                  <AppText variant="label">{date}</AppText>
                  <AppText variant="label">{value}</AppText>
                </View>
              );
            })}
          </View>
        ) : null}
      </MoreSection>
    </InsightCard>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.xs },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm, minHeight: 28, alignItems: 'center' },
});
