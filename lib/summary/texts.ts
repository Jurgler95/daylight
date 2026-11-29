import type { TFunction } from 'i18next';

import { formatMonthInText, formatMonthLong, formatRange, type DateString } from '@/lib/dates';
import { verdictShort } from '@/lib/experiments/view';
import { formatMetric } from '@/lib/health/format';
import { formatDecimal, formatPercent } from '@/lib/insights/format';

import type { HealthMetricKey, MonthComparison, MonthSummary, SummaryExperiment, SummaryStats, SummaryWord, YearSummary } from './build';
import { isSoFar, type SummaryPeriod } from './period';

/**
 * The words of every section, worked out once for the summary screen and the story cards alike, so
 * both always say the same. Pure; names of activities, notes and titles are left to the caller,
 * since only the screen shows them as they are.
 */

/** A line of a section: a title and the detail below it. */
export interface TextLine {
  title: string;
  detail: string;
}

/** "Dein November", "Dein 2026", "Dein 2026 bisher". */
export function summaryTitle(t: TFunction, period: SummaryPeriod, today: DateString): string {
  if (period.kind === 'month') return t('summary.monthTitle', { month: formatMonthInText(period.from) });
  return t(isSoFar(period, today) ? 'summary.yearTitleSoFar' : 'summary.yearTitle', { year: period.year });
}

/** "Das war dein November", "Das war dein 2026 bis heute". */
export function closingTitle(t: TFunction, period: SummaryPeriod, today: DateString): string {
  if (period.kind === 'month') return t('summary.closing.monthTitle', { month: formatMonthInText(period.from) });
  return t(isSoFar(period, today) ? 'summary.closing.yearTitleSoFar' : 'summary.closing.yearTitle', { year: period.year });
}

export function closingDetail(t: TFunction, stats: SummaryStats): string {
  return t('summary.closing.days', { count: stats.days });
}

/** The figures below the title: days, entries and, if any, photos. */
export function summaryStats(t: TFunction, stats: SummaryStats): { label: string; value: string }[] {
  return [
    { label: t('insights.coverage.days'), value: String(stats.days) },
    { label: t('insights.coverage.entries'), value: String(stats.entries) },
    ...(stats.photos > 0 ? [{ label: t('photo.title'), value: String(stats.photos) }] : []),
  ];
}

export function comparisonLine(t: TFunction, comparison: MonthComparison): TextLine {
  const month = formatMonthInText(comparison.previousMonth);
  return {
    title: t(`summary.comparison.${comparison.comparison}`, { month }),
    detail: t('summary.comparison.detail', { mean: formatDecimal(comparison.mean), month, previous: formatDecimal(comparison.previousMean) }),
  };
}

/** The activity of the month and the one of good days, each with its detail; the name is the caller's. */
export function activityLines(t: TFunction, summary: MonthSummary): { activityId: number; detail: string }[] {
  const { topActivity: top, goodDayActivity: good } = summary;
  return [
    ...(top ? [{ activityId: top.activityId, detail: t('summary.activities.top', { count: top.days }) }] : []),
    ...(good ? [{ activityId: good.activityId, detail: t('summary.activities.good', { good: formatPercent(good.goodShare), other: formatPercent(good.otherShare) }) }] : []),
  ];
}

export function wordDetail(t: TFunction, word: SummaryWord): string {
  return t('summary.word.detail', { count: word.days });
}

/** When an experiment ran and, once over, its verdict in short. */
export function experimentDetail(t: TFunction, experiment: SummaryExperiment): string {
  return [formatRange(experiment.start, experiment.end), verdictShort(t, experiment.verdict)].filter(Boolean).join(', ');
}

/** The longest good phase and the month with the highest mean. */
export function phaseLines(t: TFunction, summary: YearSummary): (TextLine & { kind: 'phase' | 'month' })[] {
  const { bestPhase, bestMonth } = summary;
  const lines: (TextLine & { kind: 'phase' | 'month' })[] = [];
  if (bestPhase) {
    lines.push({
      kind: 'phase',
      // Without "Serie und Erfolge" the phase is named without the streak word.
      title: t(bestPhase.streakWord ? 'summary.phases.streak' : 'summary.phases.phase'),
      detail: t('summary.phases.phaseDetail', { days: t('insights.days', { count: bestPhase.days }), range: formatRange(bestPhase.start, bestPhase.end) }),
    });
  }
  if (bestMonth) {
    lines.push({ kind: 'month', title: t('summary.phases.bestMonth'), detail: t('summary.phases.bestMonthDetail', { month: formatMonthLong(bestMonth.month), mean: formatDecimal(bestMonth.mean) }) });
  }
  return lines;
}

/** Sleep and steps in the year: the mean and the months with the most and the least, without judging. */
export function healthLines(t: TFunction, summary: YearSummary): (TextLine & { metric: HealthMetricKey })[] {
  return (summary.health ?? []).map((health) => ({
    metric: health.metric,
    title: t(`insights.healthStats.metric.${health.metric}`),
    detail: [
      t('summary.health.mean', { value: formatMetric(health.metric, health.mean) }),
      health.most && health.least ? t('summary.health.range', { most: formatMonthInText(health.most.month), least: formatMonthInText(health.least.month) }) : null,
    ]
      .filter(Boolean)
      .join('. '),
  }));
}
