import { useTranslation } from 'react-i18next';

import { InsightLine } from '@/components/insights/ActivityLine';
import { InsightCard } from '@/components/insights/InsightCard';
import { levelMood } from '@/lib/catalog/catalog';
import { formatShortWithYear } from '@/lib/dates';
import { formatMetric, formatSteps } from '@/lib/health/format';
import type { RecordDay } from '@/lib/summary/records';

import type { SectionContext } from './sections';

export function RecordsSection({ days, context }: { days: RecordDay[]; context: SectionContext }) {
  const { t } = useTranslation();

  function describe(record: RecordDay['records'][number]): string {
    const { kind, value } = record;
    if (kind === 'return') {
      return t('summary.records.return', { days: t('insights.days', { count: value }) }) + ' · ' + context.names.label(record.ids[0]!);
    }
    const label = t(`summary.records.${kind}`);
    if (record.kind === 'rise') {
      return `${label} · ${levelMood(context.catalog, record.from).label} → ${levelMood(context.catalog, record.to).label}`;
    }
    if ('ids' in record) {
      const names = record.ids.slice(0, 3).map(context.names.label).join(', ');
      return `${label} · ${value} (${names}${value > 3 ? '…' : ''})`;
    }
    if (record.kind === 'moods') return `${label} · ${value}/5`;
    const format = (n: number) => kind === 'sleep' || kind === 'restingHr' ? formatMetric(kind, n) : formatSteps(n);
    return `${label} · ${format(value)} (${t('summary.records.typical', { value: format(record.typical!) })})`;
  }

  return (
    <InsightCard title={t('summary.records.title')}>
      {days.map(({ date, records }) => (
        <InsightLine
          key={date}
          icon={records.length > 1 ? 'star-circle-outline' : 'calendar-outline'}
          title={formatShortWithYear(date)}
          detail={records.map(describe).join('\n')}
          onPress={() => context.openDay(date)}
        />
      ))}
    </InsightCard>
  );
}
