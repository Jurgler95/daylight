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
    const names = (ids: readonly number[]) => ids.slice(0, 3).map(context.names.label).join(', ') + (ids.length > 3 ? '…' : '');
    if (record.kind === 'return') return `${t('summary.records.return', { count: value })} · ${names(record.ids)}`;
    const label = t(`summary.records.${kind}`);
    if (record.kind === 'rise') {
      return `${label} · ${levelMood(context.catalog, record.from).label} → ${levelMood(context.catalog, record.to).label}`;
    }
    // Both ways: the day touched both ends, in whatever order.
    if (record.kind === 'moods') {
      return `${label} · ${levelMood(context.catalog, record.from).label} ↔ ${levelMood(context.catalog, record.to).label}`;
    }
    if ('ids' in record) {
      return `${label} · ${value} (${names(record.ids)})`;
    }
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
