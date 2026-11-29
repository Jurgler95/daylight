import type { TFunction } from 'i18next';

import { MOOD_LEVELS, type MoodLevel } from '@/db/schema';
import { activityLabel, levelMood, type Catalog } from '@/lib/catalog/catalog';
import { formatLong, formatMonthInText, formatMonthLong, formatMonthShort, formatRange, formatShortWithYear, type DateString } from '@/lib/dates';
import { verdictShort } from '@/lib/experiments/view';
import { formatMetric } from '@/lib/health/format';
import { formatDecimal, formatPercent } from '@/lib/insights';
import type { PixelMonth } from '@/lib/insights/pixels';
import { isSoFar, type BlockSection, type Summary, type SummaryDay } from '@/lib/summary';

import type { ShareTarget } from './index';

/**
 * What a story card shows (E4, E11), worked out from the summary when the preview opens. Pure, so
 * the privacy rule is tested here: note text, words from notes, titles of turning points and
 * experiments, names of activities and photos only ever reach a card when its switch is on. The summary holds them for
 * the screen; nothing of them is copied into the card without `reveal`.
 */

type Translate = TFunction;

/** A photo scaled down for a card (long edge `SHARE_PHOTO_EDGE`), as JPEG in Base64. */
export interface CardPhoto {
  base64: string;
  width: number;
  height: number;
}

/** The switches of the preview, all off for every card that opens. */
export interface Reveal {
  /** "Notiz zeigen": the note of a day, the words of the notes, titles of turning points and experiments. */
  text: boolean;
  /** "Foto zeigen". */
  photo: boolean;
  /** "Aktivitäten zeigen" (E14): the names of activities, the user's own ones included. */
  activities: boolean;
}

export const HIDDEN: Reveal = { text: false, photo: false, activities: false };

/** Which switch a card offers and under which label. */
export type TextKind = 'note' | 'words' | 'titles';

export interface CardPrivacy {
  /** Null when the card holds no private text. */
  text: TextKind | null;
  /** Files of the photos the card would show; empty without any. */
  photos: string[];
  /** Whether the card would name activities. */
  activities: boolean;
}

export interface CardLine {
  title: string;
  detail: string | null;
}

export interface LegendItem {
  level: MoodLevel;
  label: string;
  days: string;
}

interface CardBase {
  /** "ZUSAMMENFASSUNG" above the title. */
  eyebrow: string;
  /** "Dein November", "Dein 2026 bisher". */
  title: string;
}

/** The colours of the period: one square per day of a month, or the year in pixels. */
export type CardColours = { kind: 'band'; levels: (MoodLevel | null)[] } | { kind: 'pixels'; months: PixelMonth[] };

export type StoryCardModel = CardBase &
  (
    | { kind: 'title'; stats: { label: string; value: string }[]; colours: CardColours }
    | { kind: 'band'; heading: string; levels: (MoodLevel | null)[]; legend: LegendItem[] }
    | { kind: 'pixels'; heading: string; months: PixelMonth[]; monthLabels: string[]; legend: LegendItem[] }
    | {
        kind: 'day';
        date: string;
        level: MoodLevel;
        mood: string;
        /** Names of the activities, null while they are hidden; `hiddenActivities` says how many placeholders stand in. */
        activities: string[] | null;
        hiddenActivities: number;
        note: string | null;
        photo: CardPhoto | null;
      }
    | {
        kind: 'section';
        heading: string;
        lines: CardLine[];
        /** Words from the notes, null while they are hidden; `hiddenWords` says how many placeholders stand in. */
        words: string[] | null;
        hiddenWords: number;
        /** Photos shown; `hiddenPhotos` says how many placeholders stand in while they are hidden. */
        photos: CardPhoto[];
        hiddenPhotos: number;
      }
    | { kind: 'closing'; heading: string; detail: string; colours: CardColours }
  );

export interface CardContext {
  t: Translate;
  catalog: Catalog;
  today: DateString;
}

/** Photos on the card of the photo section. */
export const CARD_GRID_PHOTOS = 4;
/** Activities named on the card of a day before the rest is left out. */
export const CARD_ACTIVITIES = 8;

/** Which switches the card of a target needs: a switch only shows when there is something behind it. */
export function cardPrivacy(target: ShareTarget, summary: Summary): CardPrivacy {
  const none: CardPrivacy = { text: null, photos: [], activities: false };
  if (target.kind === 'day') {
    return { text: target.day.note ? 'note' : null, photos: target.day.photo ? [target.day.photo.file] : [], activities: target.day.activityIds.length > 0 };
  }
  if (target.kind === 'closing') return none;
  switch (target.section) {
    case 'word':
    case 'words':
      return { ...none, text: 'words' };
    case 'milestones':
      return { ...none, text: summary.turningPoints.length + summary.experiments.length > 0 ? 'titles' : null };
    case 'photos':
      return { ...none, photos: summary.kind === 'month' ? gridPhotos(summary.photos.map((photo) => photo.file)) : [] };
    case 'activities':
      return { ...none, activities: summary.kind === 'month' && (summary.topActivity !== null || summary.goodDayActivity !== null) };
    default:
      return none;
  }
}

/** Up to four photos spread over the month, not just its first days. */
function gridPhotos(files: readonly string[]): string[] {
  if (files.length <= CARD_GRID_PHOTOS) return [...files];
  return Array.from({ length: CARD_GRID_PHOTOS }, (_, i) => files[Math.floor((i * files.length) / CARD_GRID_PHOTOS)]!);
}

function periodTitle(t: Translate, summary: Summary, today: DateString): string {
  const { period } = summary;
  if (period.kind === 'month') return t('summary.monthTitle', { month: formatMonthInText(period.from) });
  return t(isSoFar(period, today) ? 'summary.yearTitleSoFar' : 'summary.yearTitle', { year: period.year });
}

function colours(summary: Summary): CardColours {
  return summary.kind === 'month' ? { kind: 'band', levels: summary.band.map((day) => day.level) } : { kind: 'pixels', months: summary.pixels };
}

function legend(levels: readonly (MoodLevel | null)[], context: CardContext): LegendItem[] {
  return [...MOOD_LEVELS].reverse().flatMap((level) => {
    const n = levels.filter((l) => l === level).length;
    return n ? [{ level, label: levelMood(context.catalog, level).label, days: context.t('insights.days', { count: n }) }] : [];
  });
}

/**
 * The card for a target. `photos` holds what the preview has loaded; it only reaches the card with
 * the photo switch on, and text only with the text switch on.
 */
export function storyCard(
  target: ShareTarget,
  summary: Summary,
  context: CardContext,
  reveal: Reveal = HIDDEN,
  photos: ReadonlyMap<string, CardPhoto> = new Map(),
): StoryCardModel {
  const { t, today } = context;
  const base: CardBase = { eyebrow: t('summary.eyebrow'), title: periodTitle(t, summary, today) };
  const photo = (file: string) => (reveal.photo ? (photos.get(file) ?? null) : null);

  if (target.kind === 'day') return dayCard(base, target.day, context, reveal, photo);
  if (target.kind === 'closing') return closingCard(base, summary, context);
  return sectionCard(base, target.section, summary, context, reveal, photo);
}

function closingCard(base: CardBase, summary: Summary, { t, today }: CardContext): StoryCardModel {
  const { period } = summary;
  const heading =
    period.kind === 'month'
      ? t('summary.closing.monthTitle', { month: formatMonthInText(period.from) })
      : t(isSoFar(period, today) ? 'summary.closing.yearTitleSoFar' : 'summary.closing.yearTitle', { year: period.year });
  return { ...base, kind: 'closing', heading, detail: t('summary.closing.days', { count: summary.stats.days }), colours: colours(summary) };
}

function dayCard(base: CardBase, day: SummaryDay, context: CardContext, reveal: Reveal, photo: (file: string) => CardPhoto | null): StoryCardModel {
  const { catalog } = context;
  const order = new Map(catalog.activities.map((activity, index) => [activity.id, index]));
  const ids = [...new Set(day.activityIds)]
    .filter((id) => catalog.activityById.has(id))
    .sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))
    .slice(0, CARD_ACTIVITIES);
  return {
    ...base,
    kind: 'day',
    date: formatLong(day.date),
    level: day.level,
    mood: levelMood(catalog, day.level).label,
    // Activity names only with "Aktivitäten zeigen" (E14); grey placeholders of the same count stand in.
    activities: reveal.activities ? ids.map((id) => activityLabel(catalog, id)) : null,
    hiddenActivities: reveal.activities ? 0 : ids.length,
    // Turning points and experiments on the day are left out: their titles are the user's own words.
    note: reveal.text && day.note ? (day.noteCut ? `${day.note} …` : day.note) : null,
    photo: day.photo ? photo(day.photo.file) : null,
  };
}

function section(base: CardBase, heading: string, lines: CardLine[], extra: Partial<Pick<Extract<StoryCardModel, { kind: 'section' }>, 'words' | 'hiddenWords' | 'photos' | 'hiddenPhotos'>> = {}): StoryCardModel {
  return { ...base, kind: 'section', heading, lines, words: null, hiddenWords: 0, photos: [], hiddenPhotos: 0, ...extra };
}

function sectionCard(
  base: CardBase,
  name: BlockSection,
  summary: Summary,
  context: CardContext,
  reveal: Reveal,
  photo: (file: string) => CardPhoto | null,
): StoryCardModel {
  const { t, catalog } = context;
  if (name === 'title' || name === 'links') {
    // "links" has no button of its own; should one ever come, it gets the title card.
    const { stats } = summary;
    return {
      ...base,
      kind: 'title',
      stats: [
        { label: t('insights.coverage.days'), value: String(stats.days) },
        { label: t('insights.coverage.entries'), value: String(stats.entries) },
        ...(stats.photos > 0 ? [{ label: t('photo.title'), value: String(stats.photos) }] : []),
      ],
      colours: colours(summary),
    };
  }
  if (summary.kind === 'month') {
    switch (name) {
      case 'band': {
        const levels = summary.band.map((day) => day.level);
        return { ...base, kind: 'band', heading: t('summary.band.title'), levels, legend: legend(levels, context) };
      }
      case 'comparison': {
        const comparison = summary.comparison;
        if (!comparison) break;
        const month = formatMonthInText(comparison.previousMonth);
        return section(base, t('summary.comparison.title'), [
          {
            title: t(`summary.comparison.${comparison.comparison}`, { month }),
            detail: t('summary.comparison.detail', { mean: formatDecimal(comparison.mean), month, previous: formatDecimal(comparison.previousMean) }),
          },
        ]);
      }
      case 'activities': {
        const lines: CardLine[] = [];
        // Without "Aktivitäten zeigen" (E14) a neutral word stands for the name.
        const name = (id: number) => (reveal.activities ? activityLabel(catalog, id) : t('summary.share.activity'));
        if (summary.topActivity) {
          lines.push({ title: name(summary.topActivity.activityId), detail: t('summary.activities.top', { count: summary.topActivity.days }) });
        }
        if (summary.goodDayActivity) {
          const good = summary.goodDayActivity;
          lines.push({
            title: name(good.activityId),
            detail: t('summary.activities.good', { good: formatPercent(good.goodShare), other: formatPercent(good.otherShare) }),
          });
        }
        return section(base, t('summary.activities.title'), lines);
      }
      case 'word': {
        const word = summary.word;
        if (!word) break;
        return section(base, t('summary.word.title'), [{ title: '', detail: t('summary.word.detail', { count: word.days }) }], {
          words: reveal.text ? [word.word] : null,
          hiddenWords: reveal.text ? 0 : 1,
        });
      }
      case 'photos': {
        const files = cardPrivacy({ kind: 'section', section: 'photos' }, summary).photos;
        const shown = files.map(photo).filter((p): p is CardPhoto => p !== null);
        return section(base, t('summary.photos.title'), [], { photos: shown, hiddenPhotos: shown.length > 0 ? 0 : files.length });
      }
    }
  } else {
    switch (name) {
      case 'pixels': {
        const levels = summary.pixels.flatMap((month) => month.levels);
        return {
          ...base,
          kind: 'pixels',
          heading: t('insights.pixels.title'),
          months: summary.pixels,
          monthLabels: summary.pixels.map((month) => formatMonthShort(month.month)),
          legend: legend(levels, context),
        };
      }
      case 'phases': {
        const lines: CardLine[] = [];
        const { bestPhase, bestMonth } = summary;
        if (bestPhase) {
          lines.push({
            // Without "Serie und Erfolge" the phase is named without the streak word.
            title: t(bestPhase.streakWord ? 'summary.phases.streak' : 'summary.phases.phase'),
            detail: t('summary.phases.phaseDetail', { days: t('insights.days', { count: bestPhase.days }), range: formatRange(bestPhase.start, bestPhase.end) }),
          });
        }
        if (bestMonth) {
          lines.push({ title: t('summary.phases.bestMonth'), detail: t('summary.phases.bestMonthDetail', { month: formatMonthLong(bestMonth.month), mean: formatDecimal(bestMonth.mean) }) });
        }
        return section(base, t('summary.phases.title'), lines);
      }
      case 'words':
        return section(base, t('summary.words.title'), [], {
          words: reveal.text ? summary.words.map((word) => word.word) : null,
          hiddenWords: reveal.text ? 0 : summary.words.length,
        });
      case 'health':
        return section(
          base,
          t('summary.health.title'),
          (summary.health ?? []).map((health) => ({
            title: t(`insights.healthStats.metric.${health.metric}`),
            detail: [
              t('summary.health.mean', { value: formatMetric(health.metric, health.mean) }),
              health.most && health.least ? t('summary.health.range', { most: formatMonthInText(health.most.month), least: formatMonthInText(health.least.month) }) : null,
            ]
              .filter(Boolean)
              .join('. '),
          })),
        );
    }
  }
  if (name === 'milestones') {
    const lines: CardLine[] = [
      ...summary.turningPoints.map((point) => ({ title: reveal.text ? point.title : t('summary.share.turningPoint'), detail: formatShortWithYear(point.date) })),
      ...summary.experiments.map((experiment) => ({
        title: reveal.text ? experiment.title : t('summary.share.experiment'),
        detail: [formatRange(experiment.start, experiment.end), verdictShort(t, experiment.verdict)].filter(Boolean).join(', '),
      })),
    ];
    return section(base, t('summary.milestones.title'), lines);
  }
  // A section that does not fit the summary (never offered): the title card.
  return sectionCard(base, 'title', summary, context, reveal, photo);
}

/**
 * Breaks a text into lines of about `maxChars` characters at spaces, at most `maxLines`; a cut
 * text ends with "…". Words longer than a line are split.
 */
export function wrapText(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  let cut = false;
  for (let word of words) {
    while (word.length > maxChars) {
      if (line) {
        lines.push(line);
        line = '';
      }
      lines.push(word.slice(0, maxChars));
      word = word.slice(maxChars);
    }
    if (!line) line = word;
    else if (line.length + 1 + word.length <= maxChars) line += ` ${word}`;
    else {
      lines.push(line);
      line = word;
    }
    if (lines.length >= maxLines) {
      cut = true;
      break;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  else if (line) cut = true;
  if (lines.length > maxLines) {
    lines.length = maxLines;
    cut = true;
  }
  if (cut && lines.length > 0) {
    let last = lines[lines.length - 1]!;
    while (last.length + 2 > maxChars && last.includes(' ')) last = last.slice(0, last.lastIndexOf(' '));
    if (last.length + 2 > maxChars) last = last.slice(0, Math.max(0, maxChars - 2));
    lines[lines.length - 1] = `${last} …`;
  }
  return lines;
}
