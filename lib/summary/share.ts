import type { TFunction } from 'i18next';

import type { MoodLevel } from '@/db/schema';
import { activitiesInOrder, activityLabel, levelMood, type Catalog } from '@/lib/catalog/catalog';
import { formatLong, formatMonthShort, formatShortWithYear, type DateString } from '@/lib/dates';
import { daysPerLevel, type PixelMonth } from '@/lib/insights/pixels';

import type { Summary, SummaryDay } from './build';
import type { BlockSection } from './rows';
import { activityLines, closingDetail, closingTitle, comparisonHeading, comparisonLines, experimentDetail, healthLines, phaseLines, summaryStats, summaryTitle, wordDetail } from './texts';

/**
 * What a share button on the summary screen turns into a story card (E4, E11): a section, a single
 * day or the end of the summary.
 */
export type ShareTarget = { kind: 'section'; section: BlockSection } | { kind: 'day'; day: SummaryDay } | { kind: 'closing' };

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

function colours(summary: Summary): CardColours {
  return summary.kind === 'month' ? { kind: 'band', levels: summary.band.map((day) => day.level) } : { kind: 'pixels', months: summary.pixels };
}

function legend(levels: readonly (MoodLevel | null)[], context: CardContext): LegendItem[] {
  return daysPerLevel(levels).map(({ level, days }) => ({ level, label: levelMood(context.catalog, level).label, days: context.t('insights.days', { count: days }) }));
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
  const base: CardBase = { eyebrow: t('summary.eyebrow'), title: summaryTitle(t, summary.period, today) };
  const photo = (file: string) => (reveal.photo ? (photos.get(file) ?? null) : null);

  if (target.kind === 'day') return dayCard(base, target.day, context, reveal, photo);
  if (target.kind === 'closing') return closingCard(base, summary, context);
  return sectionCard(base, target.section, summary, context, reveal, photo);
}

function closingCard(base: CardBase, summary: Summary, { t, today }: CardContext): StoryCardModel {
  return { ...base, kind: 'closing', heading: closingTitle(t, summary.period, today), detail: closingDetail(t, summary.stats), colours: colours(summary) };
}

function dayCard(base: CardBase, day: SummaryDay, context: CardContext, reveal: Reveal, photo: (file: string) => CardPhoto | null): StoryCardModel {
  const { catalog } = context;
  const ids = activitiesInOrder(catalog, day.activityIds)
    .slice(0, CARD_ACTIVITIES)
    .map((activity) => activity.id);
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
  if (name === 'title') return { ...base, kind: 'title', stats: summaryStats(t, summary.stats), colours: colours(summary) };
  if (summary.kind === 'month') {
    switch (name) {
      case 'band': {
        const levels = summary.band.map((day) => day.level);
        return { ...base, kind: 'band', heading: t('summary.band.title'), levels, legend: legend(levels, context) };
      }
      case 'comparison': {
        if (!summary.comparison) break;
        return section(base, comparisonHeading(t, summary.comparison), comparisonLines(t, summary.comparison));
      }
      case 'activities': {
        // Without "Aktivitäten zeigen" (E14) a neutral word stands for the name.
        const name = (id: number) => (reveal.activities ? activityLabel(catalog, id) : t('summary.share.activity'));
        const lines = activityLines(t, summary).map((line) => ({ title: name(line.activityId), detail: line.detail }));
        return section(base, t('summary.activities.title'), lines);
      }
      case 'word': {
        const word = summary.word;
        if (!word) break;
        return section(base, t('summary.word.title'), [{ title: '', detail: wordDetail(t, word) }], {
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
      case 'phases':
        return section(
          base,
          t('summary.phases.title'),
          phaseLines(t, summary).map(({ title, detail }) => ({ title, detail })),
        );
      case 'words':
        return section(base, t('summary.words.title'), [], {
          words: reveal.text ? summary.words.map((word) => word.word) : null,
          hiddenWords: reveal.text ? 0 : summary.words.length,
        });
      case 'health':
        return section(
          base,
          t('summary.health.title'),
          healthLines(t, summary).map(({ title, detail }) => ({ title, detail })),
        );
    }
  }
  if (name === 'milestones') {
    const lines: CardLine[] = [
      ...summary.turningPoints.map((point) => ({ title: reveal.text ? point.title : t('summary.share.turningPoint'), detail: formatShortWithYear(point.date) })),
      ...summary.experiments.map((experiment) => ({
        title: reveal.text ? experiment.title : t('summary.share.experiment'),
        detail: experimentDetail(t, experiment),
      })),
    ];
    return section(base, t('summary.milestones.title'), lines);
  }
  // A section that does not fit the summary (never offered): the title card.
  return sectionCard(base, 'title', summary, context, reveal, photo);
}
