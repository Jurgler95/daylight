import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { InsightCard } from '@/components/insights/InsightCard';
import { AppText } from '@/components/ui';
import { formatDuration } from '@/lib/health/format';
import type { SleepStages } from '@/lib/insights';
import { radius, spacing, useTheme } from '@/lib/theme';

const STAGES = ['light', 'deep', 'rem', 'awake'] as const;
type Stage = (typeof STAGES)[number];

/**
 * Mean minutes of each stage per night as one stacked bar, with the means of the range before in
 * a line.
 */
export function SleepStagesCard({ stages }: { stages: SleepStages }) {
  const { t } = useTranslation();
  const { colors, tiles } = useTheme();
  const { current, previous } = stages;
  const tint: Record<Stage, string> = { light: tiles[1]!.strong, deep: tiles[4]!.strong, rem: tiles[2]!.strong, awake: tiles[0]!.strong };
  const total = current.light + current.deep + current.rem + current.awake;
  const share = (minutes: number) => (total > 0 ? Math.round((minutes / total) * 100) : 0);

  return (
    <InsightCard title={t('insights.sleep.stages.title')}>
      <View style={[styles.bar, { backgroundColor: colors.surfaceMuted }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {STAGES.map((stage) => (current[stage] > 0 ? <View key={stage} style={{ flex: current[stage], backgroundColor: tint[stage] }} /> : null))}
      </View>
      <View style={styles.legend}>
        {STAGES.map((stage) => (
          <View
            key={stage}
            style={styles.item}
            accessible
            accessibilityLabel={t('insights.sleep.stages.a11y', { stage: t(`insights.sleep.stages.${stage}`), duration: formatDuration(current[stage]), share: share(current[stage]) })}
          >
            <View style={[styles.dot, { backgroundColor: tint[stage] }]} />
            <View>
              <AppText variant="label">{t(`insights.sleep.stages.${stage}`)}</AppText>
              <AppText variant="caption" muted>
                {`${formatDuration(current[stage])} · ${t('insights.sleep.stages.share', { share: share(current[stage]) })}`}
              </AppText>
            </View>
          </View>
        ))}
      </View>
      {previous ? (
        <AppText variant="caption" muted>
          {t('insights.sleep.stages.before', { deep: formatDuration(previous.deep), rem: formatDuration(previous.rem), awake: formatDuration(previous.awake) })}
        </AppText>
      ) : null}

      <AppText variant="caption" muted>
        {t('insights.sleep.stages.nights', { count: current.nights })}
      </AppText>
    </InsightCard>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', height: 16, borderRadius: radius.pill, overflow: 'hidden' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.sm },
  item: { width: '50%', flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 10, height: 10, borderRadius: radius.pill },
});
