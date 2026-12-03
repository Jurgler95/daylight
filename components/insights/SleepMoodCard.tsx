import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText, Segmented } from '@/components/ui';
import { formatClock, formatDuration } from '@/lib/health/format';
import { HR_RAISED_BPM, type HealthBand, type SleepInsights } from '@/lib/insights';
import { spacing } from '@/lib/theme';

import { MoodBandRow } from './HealthCard';
import { InsightCard } from './InsightCard';

/** Band keys of `sleepInsights`, as the labels name them. */
const TIME_LABELS = { below: 'earlier', usual: 'usual', above: 'later' } as const;
const AMOUNT_LABELS = { below: 'less', usual: 'usual', above: 'more' } as const;

type MoodPick = 'bedtime' | 'deep' | 'rem' | 'awake' | 'pulse';

interface Section {
  key: string;
  /** The usual band under the section's heading, if it sorts by one. */
  usual: string | null;
  rows: { band: HealthBand; label: string }[];
}

/**
 * Mean mood by last night's bedtime, deep sleep, REM and awake time against the usual band, and by
 * a raised resting pulse on the same day and the day before. One of them at a time, picked above.
 */
export function SleepMoodCard({ sleep }: { sleep: SleepInsights }) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<MoodPick | null>(null);

  const groups = new Map<MoodPick, Section[]>();
  for (const section of sleep.mood) {
    if (section.detail === 'wake') continue;
    const isTime = section.detail === 'bedtime';
    const format = isTime ? formatClock : formatDuration;
    const names = isTime ? TIME_LABELS : AMOUNT_LABELS;
    const rows = section.bands.map((band) => ({ band, label: t(`insights.sleep.mood.bands.${names[band.key as keyof typeof names]}`) }));
    if (!rows.some((row) => row.band.days > 0)) continue;
    groups.set(section.detail, [
      { key: section.detail, usual: t('insights.sleep.mood.usual', { low: format(section.band.low), high: format(section.band.high) }), rows },
    ]);
  }
  if (sleep.pulse) {
    const { mood } = sleep.pulse;
    const pulse: Section[] = [
      { key: 'pulse', usual: null, rows: [{ band: mood.raised, label: t('insights.sleep.mood.bands.raised') }, { band: mood.other, label: t('insights.sleep.mood.bands.notRaised') }] },
      { key: 'pulseNext', usual: null, rows: [{ band: mood.afterRaised, label: t('insights.sleep.mood.bands.raised') }, { band: mood.afterOther, label: t('insights.sleep.mood.bands.notRaised') }] },
    ].filter((section) => section.rows.some((row) => row.band.days > 0));
    if (pulse.length > 0) groups.set('pulse', pulse);
  }
  const options = [...groups.keys()];
  if (options.length === 0) return null;
  const value = picked && groups.has(picked) ? picked : options[0]!;

  return (
    <InsightCard
      title={t('insights.sleep.mood.title')}
      controls={
        options.length > 1 ? (
          <Segmented options={options.map((option) => ({ value: option, label: t(`insights.sleep.mood.pick.${option}`) }))} value={value} onChange={setPicked} />
        ) : null
      }
    >
      {groups.get(value)!.map((section) => (
        <View key={section.key} style={styles.section}>
          <AppText variant="label" muted>
            {t(`insights.sleep.mood.${section.key}`)}
          </AppText>
          {section.usual ? (
            <AppText variant="caption" muted>
              {section.usual}
            </AppText>
          ) : null}
          {section.rows.map((row) => (
            <MoodBandRow key={row.band.key} band={row.band} label={row.label} />
          ))}
        </View>
      ))}
      <AppText variant="caption" muted>
        {value === 'pulse' ? t('insights.sleep.mood.hintPulse', { bpm: HR_RAISED_BPM }) : t('insights.sleep.mood.hint')}
      </AppText>
    </InsightCard>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.xs },
});
