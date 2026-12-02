import type { TFunction } from 'i18next';

import type { MoodLevel } from '@/db/schema';
import { formatMonthInText, formatMonthLong, formatRange, formatShort, type DateString } from '@/lib/dates';
import { verdictShort } from '@/lib/experiments/view';
import { formatDuration, formatMetric } from '@/lib/health/format';
import { formatDecimal, formatPercent } from '@/lib/insights/format';
import { roundLevel } from '@/lib/mood/dayMood';

import type { HealthMetricKey, PeriodComparison, Summary, SummaryDuration, SummaryExperiment, SummaryStats, UsualDays, YearChapter, YearSummary } from './build';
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

export type FigureKey = 'mean' | 'above' | 'below' | 'days' | 'entries' | 'photos';

/** A figure of the overview; the mean carries the level it rounds to, so screen and card colour it alike. */
export interface SummaryFigure {
  key: FigureKey;
  label: string;
  value: string;
  level?: MoodLevel | null;
}

/**
 * The big figures of the overview: the mean, the days above and below the usual range right next
 * to it (never the mean alone, AGENTS.md), then days, entries and, if any, photos. The mean and
 * the two sides only where there is a mean and a usual range.
 */
export function overviewFigures(t: TFunction, summary: Summary): SummaryFigure[] {
  const { stats, usual } = summary;
  return [
    ...(stats.mean !== null ? [{ key: 'mean' as const, label: t('summary.overview.mean'), value: formatDecimal(stats.mean), level: roundLevel(stats.mean) }] : []),
    ...(usual
      ? [
          { key: 'above' as const, label: t('summary.overview.above'), value: String(usual.above) },
          { key: 'below' as const, label: t('summary.overview.below'), value: String(usual.below) },
        ]
      : []),
    { key: 'days' as const, label: t('insights.coverage.days'), value: String(stats.days) },
    { key: 'entries' as const, label: t('insights.coverage.entries'), value: String(stats.entries) },
    ...(stats.photos > 0 ? [{ key: 'photos' as const, label: t('photo.title'), value: String(stats.photos) }] : []),
  ];
}

/** Figures drawn big on the overview, on screen and on a card; the rest go into one line. */
export const BIG_FIGURES = 4;

/**
 * The overview figures split in two: the first `BIG_FIGURES` drawn big, the rest as one line
 * ("30 Einträge · 7 Fotos"), so the screen and the card show the same.
 */
export function overviewSplit(t: TFunction, summary: Summary): { big: SummaryFigure[]; facts: string | null } {
  const all = overviewFigures(t, summary);
  const rest = all.slice(BIG_FIGURES);
  // In a line the count comes with its own plural ("1 Foto", "30 Einträge"), not with the label of a big figure.
  const fact = (figure: SummaryFigure) =>
    figure.key === 'entries' || figure.key === 'photos'
      ? t(`summary.overview.${figure.key}`, { count: summary.stats[figure.key] })
      : `${figure.value} ${figure.label}`;
  return { big: all.slice(0, BIG_FIGURES), facts: rest.length ? rest.map(fact).join(' · ') : null };
}

/** Two periods whose days with an entry differ by more than this factor compare their days above and below by share. */
export const SHARE_RATIO = 1.25;

function share(part: number, whole: number): number {
  return whole ? part / whole : 0;
}

/** "Oktober" for the month before (as it stands in a sentence), "2025" for the year before. */
function previousName(comparison: PeriodComparison): string {
  return comparison.unit === 'month' ? formatMonthInText(comparison.previous) : comparison.previous.slice(0, 4);
}

/**
 * The period next to the one before: the mean, then the days above and below the usual range of
 * both, so a similar mean never hides a different spread. The second line only with a usual range.
 */
export function comparisonLines(t: TFunction, comparison: PeriodComparison, usual: UsualDays | null): TextLine[] {
  const name = previousName(comparison);
  const monthly = comparison.unit === 'month';
  const lines: TextLine[] = [
    monthly
      ? {
          title: t(`summary.comparison.${comparison.comparison}`, { month: name }),
          detail: t('summary.comparison.detail', { mean: formatDecimal(comparison.mean), month: name, previous: formatDecimal(comparison.previousMean) }),
        }
      : {
          title: t(`summary.comparison.year.${comparison.comparison}`, { year: name }),
          detail: t('summary.comparison.year.detail', { mean: formatDecimal(comparison.mean), year: name, previous: formatDecimal(comparison.previousMean) }),
        },
  ];
  const previous = comparison.previousUsual;
  if (usual && previous) {
    // Periods of clearly different length (a year "bisher" against the whole year before) compare by share, not by count.
    const shares = Math.max(usual.days, previous.days) > Math.min(usual.days, previous.days) * SHARE_RATIO;
    const values = shares
      ? {
          above: formatPercent(share(usual.above, usual.days)),
          below: formatPercent(share(usual.below, usual.days)),
          previousAbove: formatPercent(share(previous.above, previous.days)),
          previousBelow: formatPercent(share(previous.below, previous.days)),
        }
      : { days: t('insights.days', { count: usual.above }), below: usual.below, previousAbove: previous.above, previousBelow: previous.below };
    const key = `summary.usual.${monthly ? 'detailPrevious' : 'detailPreviousYear'}${shares ? 'Share' : ''}`;
    lines.push({ title: t('summary.usual.title'), detail: t(key, { ...values, ...(monthly ? { month: name } : { year: name }) }) });
  }
  return lines;
}

/** "3 darüber, 1 darunter" or "Alle Tage im üblichen Bereich", as on the month card of "Einblicke". */
export function usualCountsText(t: TFunction, usual: UsualDays): string {
  return usual.above + usual.below === 0 ? t('insights.months.allUsual') : t('insights.months.counts', { above: usual.above, below: usual.below });
}

/** A month of the year: "20 Tage, im Schnitt Gut", and with a usual range "· 3 darüber, 1 darunter". */
export function chapterDetail(t: TFunction, chapter: YearChapter, mood: string): string {
  const main = t('summary.chapter', { days: t('insights.days', { count: chapter.days }), mood });
  return chapter.usual ? `${main} · ${usualCountsText(t, chapter.usual)}` : main;
}

/** "Was deinen Monat geprägt hat", "Was dein Jahr geprägt hat". */
export function shapedTitle(t: TFunction, summary: Summary): string {
  return t(summary.kind === 'month' ? 'summary.shaped.month' : 'summary.shaped.year');
}

/**
 * The most common activities, the first "am häufigsten", then the one of good days, each with its
 * detail; the name is the caller's, since a story card hides it without its switch (E14).
 */
export function activityLines(t: TFunction, summary: Summary): { activityId: number; detail: string }[] {
  const good = summary.goodDayActivity;
  return [
    ...summary.topActivities.map((top, i) => ({
      activityId: top.activityId,
      detail: t(i === 0 ? 'summary.activities.top' : 'summary.activities.days', { count: top.days }),
    })),
    ...(good ? [{ activityId: good.activityId, detail: t('summary.activities.good', { good: formatPercent(good.goodShare), other: formatPercent(good.otherShare) }) }] : []),
  ];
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

/** "Wofür du dir Zeit genommen hast". */
export function durationsTitle(t: TFunction): string {
  return t('summary.durations.title');
}

/**
 * One duration scale over the period: the total and its days, the typical and the longest day (a
 * total alone hides whether it came from many short days or a few long ones), and the period before.
 * The name is the caller's, since a story card hides it without its switch (E14).
 */
export function durationDetail(t: TFunction, summary: Summary, duration: SummaryDuration): string {
  const parts = [durationTotalText(t, duration)];
  if (duration.days >= 2) {
    parts.push(
      duration.longest
        ? t('summary.durations.spread', { median: formatDuration(duration.median), longest: formatDuration(duration.longest.minutes), date: formatShort(duration.longest.date) })
        : t('summary.durations.typical', { median: formatDuration(duration.median) }),
    );
  }
  const previous = duration.previous;
  if (previous) {
    const values = { total: formatDuration(previous.total), count: previous.days };
    parts.push(
      summary.kind === 'month'
        ? t('summary.durations.previousMonth', { ...values, month: formatMonthInText(previous.from) })
        : t('summary.durations.previousYear', { ...values, year: previous.from.slice(0, 4) }),
    );
  }
  // A part ending on an abbreviated date ("5. Nov.") already has its full stop.
  return parts.map((part, i) => (i < parts.length - 1 && !part.endsWith('.') ? `${part}.` : part)).join(' ');
}

/** Every duration scale of the summary with its detail; names are the caller's. */
export function durationLines(t: TFunction, summary: Summary): { scaleId: number; detail: string }[] {
  return summary.durations.map((duration) => ({ scaleId: duration.scaleId, detail: durationDetail(t, summary, duration) }));
}

/**
 * The detail of a duration on a story card, where a line holds about 30 characters: the total and
 * its days and nothing else ("6 h 15 min an 4 Tagen"), without a colon, so a card without the
 * names never splits it into a head and a tail of different numbers.
 */
export function durationCardLines(t: TFunction, summary: Summary): { scaleId: number; detail: string }[] {
  return summary.durations.map((duration) => ({ scaleId: duration.scaleId, detail: durationTotalText(t, duration) }));
}

/** "6 h 15 min an 4 Tagen". */
function durationTotalText(t: TFunction, duration: SummaryDuration): string {
  return t('summary.durations.total', { total: formatDuration(duration.total), count: duration.days });
}
