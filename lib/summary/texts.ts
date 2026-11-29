import type { TFunction } from 'i18next';

import { formatMonthInText, formatMonthLong, formatRange, type DateString } from '@/lib/dates';
import { verdictShort } from '@/lib/experiments/view';
import { formatMetric } from '@/lib/health/format';
import { formatDecimal, formatPercent } from '@/lib/insights/format';

import type { HealthMetricKey, MonthComparison, MonthSummary, MonthUsual, SummaryExperiment, SummaryStats, SummaryWord, YearChapter, YearSummary } from './build';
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

/** "Im Vergleich zum Vormonat", or without a month before to compare with "Dein üblicher Bereich". */
export function comparisonHeading(t: TFunction, comparison: MonthComparison): string {
  return t(comparison.comparison ? 'summary.comparison.title' : 'summary.usual.section');
}

/**
 * The mean next to the month before, then the days above and below the usual range, with the
 * month before where the means are compared. Each line only when its numbers are there.
 */
export function comparisonLines(t: TFunction, comparison: MonthComparison): TextLine[] {
  const month = formatMonthInText(comparison.previousMonth);
  const lines: TextLine[] = [];
  if (comparison.comparison && comparison.previousMean !== null) {
    lines.push({
      title: t(`summary.comparison.${comparison.comparison}`, { month }),
      detail: t('summary.comparison.detail', { mean: formatDecimal(comparison.mean), month, previous: formatDecimal(comparison.previousMean) }),
    });
  }
  const { usual, previousUsual: previous } = comparison;
  if (usual) {
    const days = t('insights.days', { count: usual.above });
    lines.push({
      title: t('summary.usual.title'),
      detail: previous
        ? t('summary.usual.detailPrevious', { days, below: usual.below, month, previousAbove: previous.above, previousBelow: previous.below })
        : t('summary.usual.detail', { days, below: usual.below }),
    });
  }
  return lines;
}

/** "3 darüber, 1 darunter" or "Alle Tage im üblichen Bereich", as on the month card of "Einblicke". */
export function usualCountsText(t: TFunction, usual: MonthUsual): string {
  return usual.above + usual.below === 0 ? t('insights.months.allUsual') : t('insights.months.counts', { above: usual.above, below: usual.below });
}

/** A month of the year: "20 Tage, im Schnitt Gut", and with a usual range "· 3 darüber, 1 darunter". */
export function chapterDetail(t: TFunction, chapter: YearChapter, mood: string): string {
  const main = t('summary.chapter', { days: t('insights.days', { count: chapter.days }), mood });
  return chapter.usual ? `${main} · ${usualCountsText(t, chapter.usual)}` : main;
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

export type PhaseKind = 'phase' | 'month' | 'above' | 'below';

/** The longest good phase, the month with the highest mean and the months with the most days above and below the usual range. */
export function phaseLines(t: TFunction, summary: YearSummary): (TextLine & { kind: PhaseKind })[] {
  const { bestPhase, bestMonth, mostAbove, mostBelow } = summary;
  const lines: (TextLine & { kind: PhaseKind })[] = [];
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
  const most = (kind: 'above' | 'below', value: { month: DateString; days: number }) => ({
    kind,
    title: t(kind === 'above' ? 'summary.phases.mostAbove' : 'summary.phases.mostBelow'),
    detail: t('summary.phases.usualDetail', { month: formatMonthLong(value.month), days: t('insights.days', { count: value.days }) }),
  });
  if (mostAbove) lines.push(most('above', mostAbove));
  if (mostBelow) lines.push(most('below', mostBelow));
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
