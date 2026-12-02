import type { TFunction } from 'i18next';

import type { MoodLevel } from '@/db/schema';
import { activitiesInOrder, activityLabel, levelMood, type Catalog } from '@/lib/catalog/catalog';
import { formatLong, formatShortWithYear, type DateString } from '@/lib/dates';
import { FALLBACK_ACTIVITY_ICON, type IconName } from '@/lib/icons';
import type { PixelMonth } from '@/lib/insights/pixels';
import { seasonOf } from '@/lib/seasons/calendar';
import type { SeasonKey } from '@/lib/seasons/designs';

import { moodDays, periodTones, type Summary, type SummaryDay } from './build';
import { overviewLayout } from './cardLayout';
import type { BlockSection } from './rows';
import {
  activityLines,
  closingDetail,
  closingTitle,
  comparisonLines,
  durationCardLines,
  durationsTitle,
  experimentDetail,
  healthLines,
  overviewSplit,
  phaseLines,
  shapedTitle,
  summaryTitle,
  type SummaryFigure,
} from './texts';

/**
 * What a share button on the summary screen turns into a story card (E4, E11): a section, a single
 * day or the end of the summary.
 */
export type ShareTarget = { kind: 'section'; section: BlockSection } | { kind: 'day'; day: SummaryDay } | { kind: 'closing' };

/**
 * What a story card shows (E4, E11, V3), worked out from the summary when the preview opens. Pure,
 * so the privacy rule is tested here: note text, words from notes, titles of turning points and
 * experiments, names of activities and photos only ever reach a card when its switch is on. The
 * summary holds them for the screen; nothing of them is copied into the card without `reveal`.
 * Without a switch the card stays full (V4): the symbols of the activities stand for their names,
 * the number of days for a word, a tile in the colour of the mood for a photo.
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
/** What a preview starts with (Paul, 2026-11-29): everything shown; each switch can still take it off. */
export const SHOWN: Reveal = { text: true, photo: true, activities: true };

/** Which switch a card offers and under which label. */
export type TextKind = 'note' | 'words' | 'titles' | 'names';

export interface CardPrivacy {
  /** Null when the card holds no private text. */
  text: TextKind | null;
  /** Files of the photos the card would show; empty without any. */
  photos: string[];
  /** Whether the card would name activities. */
  activities: boolean;
}

/** A line of a section card; `icon` puts the symbol of an activity in front of it. */
export interface CardLine {
  /** Null for the name of an activity while it is hidden: the symbol and the detail stand alone. */
  title: string | null;
  detail: string | null;
  icon?: IconName;
}

/** A word from the notes, null while hidden; the number of days it came up on shows either way. */
export interface CardWord {
  word: string | null;
  days: string;
}

/** A big figure: the mean (with the level it rounds to), the days above and below the usual range, the days with an entry. */
export type CardFigure = SummaryFigure;

/** One day with its photo on the overview card; a tile in the colour of its mood while the photo is hidden. */
export interface CardDay {
  date: string;
  level: MoodLevel;
  mood: string;
  moodIcon: IconName;
  photo: CardPhoto | null;
}

/** The days of the period at one mood, for the bars of the overview; mood names are no secret, the card of a day shows them too. */
export interface CardMood {
  level: MoodLevel;
  label: string;
  icon: IconName;
  days: number;
  /** "12 Tage". */
  count: string;
}

interface CardBase {
  /** "ZUSAMMENFASSUNG" above the title. */
  eyebrow: string;
  /** "Dein November", "Dein 2026 bisher". */
  title: string;
  /** The most common moods of the period, most days first (at most two): the background runs from one to the other. */
  tones: MoodLevel[];
  /** The season of a month, for its motifs behind the card; null for a year. */
  season: SeasonKey | null;
}

/** The colours of the period: one square per day of a month, or the year in pixels. */
export type CardColours = { kind: 'band'; levels: (MoodLevel | null)[] } | { kind: 'pixels'; months: PixelMonth[] };

/** The period below a section or a day: its colours, with the day ringed on the card of a day, and its big figures. */
export interface CardPeriod {
  colours: CardColours;
  figures: CardFigure[];
  /** Row (month of a year, 0 for a month) and column (day of the month, from 0) of the day the card is about. */
  marked: { row: number; col: number } | null;
}

export type StoryCardModel = CardBase &
  (
    | {
        /** The period at a glance (V3), the first card offered. */
        kind: 'overview';
        colours: CardColours;
        /** Up to four: never the mean without the days above and below next to it (AGENTS.md). */
        figures: CardFigure[];
        /** The figures that did not fit, in a line: "52 Einträge · 14 Fotos". */
        facts: string | null;
        /** What the days above and below are, with a usual range. */
        hint: string | null;
        /** The period next to the one before: the mean, then the days above and below of both. */
        comparison: string[];
        /** "Was deinen Monat geprägt hat". */
        heading: string;
        activities: CardLine[];
        wordsHeading: string;
        words: CardWord[];
        /** Null as well where the card has no room left for it, so its photo is never offered. */
        day: CardDay | null;
        /** "Tage je Stimmung": every level from the highest down, with the days at it; fills what is left. */
        moodsHeading: string;
        moods: CardMood[];
      }
    | {
        kind: 'day';
        date: string;
        level: MoodLevel;
        mood: string;
        moodIcon: IconName;
        /** In display order; `title` holds the name only with "Aktivitäten zeigen", the symbol always shows. */
        activities: CardLine[];
        note: string | null;
        photo: CardPhoto | null;
        /** The day has a photo: while it is hidden, a tile in the colour of the mood stands in. */
        hasPhoto: boolean;
        period: CardPeriod;
      }
    | {
        kind: 'section';
        heading: string;
        figures: CardFigure[];
        lines: CardLine[];
        wordsHeading: string | null;
        words: CardWord[];
        /** Photos shown, or while they are hidden one tile per photo in the colour of its day. */
        photos: CardPhoto[];
        photoTiles: (MoodLevel | null)[];
        /** Null where the section already is about the period as a whole (the photos). */
        period: CardPeriod | null;
      }
    | { kind: 'closing'; heading: string; detail: string; colours: CardColours; figures: CardFigure[] }
  );

export interface CardContext {
  t: Translate;
  catalog: Catalog;
  today: DateString;
  /** The day the preview picked for the overview card; without one it shows the best day (`overviewDays`). */
  overviewDate?: DateString | null;
}

/** Photos on the card of the photo section. */
export const CARD_GRID_PHOTOS = 4;
/** Activities named on the card of a day before the rest is left out. */
export const CARD_ACTIVITIES = 8;

/** The days that can stand on the overview card, best first (`Summary.cardDays`); a day without photo shows a tile in its mood colour. */
export function overviewDays(summary: Summary): SummaryDay[] {
  return summary.cardDays;
}

/**
 * The days the overview card has room for, best first: the ones the preview offers. A day without a
 * photo is left out where its tile would push out the days per mood. The layout does not depend on
 * the switches, so this holds whatever is switched on.
 */
export function overviewDayChoices(summary: Summary, context: CardContext): SummaryDay[] {
  const base = cardBase(summary, context);
  return overviewDays(summary).filter((day) => overviewCard(base, summary, context, HIDDEN, () => null, day).day !== null);
}

/** The day of the overview card: the one picked in the preview if it fits, else the best that fits. */
function overviewDay(summary: Summary, context: CardContext): SummaryDay | null {
  const days = overviewDayChoices(summary, context);
  return (context.overviewDate ? days.find((day) => day.date === context.overviewDate) : undefined) ?? days[0] ?? null;
}

/**
 * Which switches the card of a target needs: a switch only shows when there is something behind it
 * that the card will draw (the overview leaves out the day with its photo when it has no room).
 */
export function cardPrivacy(target: ShareTarget, summary: Summary, context: CardContext): CardPrivacy {
  const none: CardPrivacy = { text: null, photos: [], activities: false };
  if (target.kind === 'day') {
    return { text: target.day.note ? 'note' : null, photos: target.day.photo ? [target.day.photo.file] : [], activities: target.day.activityIds.length > 0 };
  }
  if (target.kind === 'closing') return none;
  switch (target.section) {
    case 'overview': {
      const day = overviewDay(summary, context);
      return { text: summary.words.length > 0 ? 'words' : null, photos: day?.photo ? [day.photo.file] : [], activities: summary.topActivities.length > 0 };
    }
    case 'shaped':
      return { ...none, text: summary.words.length > 0 ? 'words' : null, activities: summary.topActivities.length > 0 || summary.goodDayActivity !== null };
    case 'durations':
      return { ...none, text: 'names' };
    case 'milestones':
      return { ...none, text: summary.turningPoints.length + summary.experiments.length > 0 ? 'titles' : null };
    case 'photos':
      return { ...none, photos: summary.kind === 'month' ? gridPhotos(summary.photos.map((photo) => photo.file)) : [] };
    default:
      return none;
  }
}

/** Up to four photos spread over the month, not just its first days. */
function gridPhotos<T>(items: readonly T[]): T[] {
  if (items.length <= CARD_GRID_PHOTOS) return [...items];
  return Array.from({ length: CARD_GRID_PHOTOS }, (_, i) => items[Math.floor((i * items.length) / CARD_GRID_PHOTOS)]!);
}

/** Where a day sits in the colours of the period. */
function markOf(summary: Summary, date: DateString): CardPeriod['marked'] {
  const col = Number(date.slice(8, 10)) - 1;
  if (summary.kind === 'month') return { row: 0, col };
  const row = summary.pixels.findIndex((month) => month.month.slice(0, 7) === date.slice(0, 7));
  return row >= 0 ? { row, col } : null;
}

function periodOf(t: Translate, summary: Summary): CardPeriod {
  return { colours: colours(summary), figures: overviewSplit(t, summary).big, marked: null };
}

function colours(summary: Summary): CardColours {
  return summary.kind === 'month' ? { kind: 'band', levels: summary.band.map((day) => day.level) } : { kind: 'pixels', months: summary.pixels };
}

function activityIcon(catalog: Catalog, id: number): IconName {
  return (catalog.activityById.get(id)?.icon as IconName | undefined) ?? FALLBACK_ACTIVITY_ICON;
}

/** An activity on a card: its symbol always (V4), its name only with "Aktivitäten zeigen" (E14). */
function activityLine(catalog: Catalog, id: number, reveal: Reveal, detail: string | null): CardLine {
  return { icon: activityIcon(catalog, id), title: reveal.activities ? activityLabel(catalog, id) : null, detail };
}

/** The words of the notes, or only the number of days each came up on while they are hidden. */
function cardWords(t: Translate, summary: Summary, reveal: Reveal): CardWord[] {
  return summary.words.map((word) => ({ word: reveal.text ? word.word : null, days: t('insights.days', { count: word.days }) }));
}

/** The most common activities and the one of good days, each with its symbol; the name only with "Aktivitäten zeigen" (E14). */
function cardActivities(t: Translate, summary: Summary, catalog: Catalog, reveal: Reveal): CardLine[] {
  return activityLines(t, summary).map((line) => activityLine(catalog, line.activityId, reveal, line.detail));
}

/** The most common activities in short for the overview: symbol, name and the number of days. */
function shortActivities(t: Translate, summary: Summary, catalog: Catalog, reveal: Reveal): CardLine[] {
  return summary.topActivities.map((top) => activityLine(catalog, top.activityId, reveal, t('insights.days', { count: top.days })));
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
  const base = cardBase(summary, context);
  const photo = (file: string) => (reveal.photo ? (photos.get(file) ?? null) : null);

  if (target.kind === 'day') return dayCard({ ...base, tones: [target.day.level] }, target.day, summary, context, reveal, photo);
  if (target.kind === 'closing') return closingCard(base, summary, context);
  return sectionCard(base, target.section, summary, context, reveal, photo);
}

function cardBase(summary: Summary, { t, today }: CardContext): CardBase {
  return {
    eyebrow: t('summary.eyebrow'),
    title: summaryTitle(t, summary.period, today),
    tones: periodTones(summary),
    season: summary.kind === 'month' ? seasonOf(summary.period.from) : null,
  };
}

function closingCard(base: CardBase, summary: Summary, { t, today }: CardContext): StoryCardModel {
  return {
    ...base,
    kind: 'closing',
    heading: closingTitle(t, summary.period, today),
    detail: closingDetail(t, summary.stats),
    colours: colours(summary),
    figures: overviewSplit(t, summary).big,
  };
}

function dayCard(base: CardBase, day: SummaryDay, summary: Summary, context: CardContext, reveal: Reveal, photo: (file: string) => CardPhoto | null): StoryCardModel {
  const { catalog } = context;
  const mood = levelMood(catalog, day.level);
  return {
    ...base,
    kind: 'day',
    date: formatLong(day.date),
    level: day.level,
    mood: mood.label,
    moodIcon: mood.icon,
    activities: activitiesInOrder(catalog, day.activityIds)
      .slice(0, CARD_ACTIVITIES)
      .map((activity) => activityLine(catalog, activity.id, reveal, null)),
    // Turning points and experiments on the day are left out: their titles are the user's own words.
    note: reveal.text && day.note ? (day.noteCut ? `${day.note} …` : day.note) : null,
    photo: day.photo ? photo(day.photo.file) : null,
    hasPhoto: day.photo !== null,
    period: { colours: colours(summary), figures: [], marked: markOf(summary, day.date) },
  };
}

/** Every level from the highest down with its days in the period, hidden days included like the colours. */
function cardMoods(t: Translate, summary: Summary, catalog: Catalog): CardMood[] {
  const counts = moodDays(summary);
  if (!counts.size) return [];
  return ([5, 4, 3, 2, 1] as const).map((level) => {
    const mood = levelMood(catalog, level);
    const days = counts.get(level) ?? 0;
    return { level, label: mood.label, icon: mood.icon, days, count: t('insights.days', { count: days }) };
  });
}

/** The overview card with `day`, or with the day `overviewDay` picks; `day` is left out where the card has no room for it. */
function overviewCard(
  base: CardBase,
  summary: Summary,
  context: CardContext,
  reveal: Reveal,
  photo: (file: string) => CardPhoto | null,
  only?: SummaryDay,
): Extract<StoryCardModel, { kind: 'overview' }> {
  const { t, catalog } = context;
  const { big, facts } = overviewSplit(t, summary);
  const lines = summary.comparison ? comparisonLines(t, summary.comparison, summary.usual) : [];
  const day = only ?? overviewDay(summary, context);
  const mood = day ? levelMood(catalog, day.level) : null;
  const card: Extract<StoryCardModel, { kind: 'overview' }> = {
    ...base,
    kind: 'overview',
    colours: colours(summary),
    figures: big,
    facts,
    hint: summary.usual ? t('summary.overview.usualHint') : null,
    // The title of the first line says how the mean compares; the second holds the days above and below of both.
    comparison: lines.length > 1 ? [lines[0]!.title, lines[1]!.detail] : lines.map((line) => line.title),
    heading: shapedTitle(t, summary),
    activities: shortActivities(t, summary, catalog, reveal),
    wordsHeading: t('summary.shaped.words'),
    words: cardWords(t, summary, reveal),
    day: day && mood ? { date: formatLong(day.date), level: day.level, mood: mood.label, moodIcon: mood.icon, photo: day.photo ? photo(day.photo.file) : null } : null,
    moodsHeading: t('summary.overview.moods'),
    moods: cardMoods(t, summary, catalog),
  };
  // The day only where the card has room for it; the layout does not depend on the switches.
  if (card.day && !overviewLayout(card).day) return { ...card, day: null };
  // A day without a photo is a tile and nothing more: it never pushes out the days per mood.
  if (card.day && !day?.photo && !overviewLayout(card).moods && overviewLayout({ ...card, day: null }).moods) return { ...card, day: null };
  return card;
}

function section(base: CardBase, heading: string, lines: CardLine[], extra: Partial<Extract<StoryCardModel, { kind: 'section' }>> = {}): StoryCardModel {
  return { ...base, kind: 'section', heading, figures: [], lines, wordsHeading: null, words: [], photos: [], photoTiles: [], period: null, ...extra };
}

function sectionCard(
  base: CardBase,
  name: BlockSection,
  summary: Summary,
  context: CardContext,
  reveal: Reveal,
  photo: (file: string) => CardPhoto | null,
): StoryCardModel {
  const { t } = context;
  if (name === 'overview') return overviewCard(base, summary, context, reveal, photo);
  const period = periodOf(t, summary);
  if (name === 'shaped') {
    return section(base, shapedTitle(t, summary), cardActivities(t, summary, context.catalog, reveal), {
      wordsHeading: summary.words.length ? t('summary.shaped.words') : null,
      words: cardWords(t, summary, reveal),
      period,
    });
  }
  if (name === 'durations') {
    // Names of scales are as private as those of activities (E14): without the switch only the minutes stand.
    const lines = durationCardLines(t, summary).map(({ scaleId, detail }) => ({
      title: reveal.text ? (context.catalog.scaleById.get(scaleId)?.name ?? null) : null,
      detail,
      icon: 'timer-outline' as const,
    }));
    return section(base, durationsTitle(t), lines, { period });
  }
  if (summary.kind === 'month' && name === 'photos') {
    const level = new Map(summary.band.map((day) => [day.date, day.level]));
    const chosen = gridPhotos(summary.photos);
    const shown = chosen.map((p) => photo(p.file)).filter((p): p is CardPhoto => p !== null);
    return section(base, t('summary.photos.title'), [], {
      figures: [
        { key: 'photos', label: t('photo.title'), value: String(summary.stats.photos), level: null },
        { key: 'days', label: t('insights.coverage.days'), value: String(summary.stats.days), level: null },
      ],
      photos: shown,
      photoTiles: shown.length > 0 ? [] : chosen.map((p) => level.get(p.date) ?? null),
    });
  }
  if (summary.kind === 'year') {
    switch (name) {
      case 'phases':
        return section(
          base,
          t('summary.phases.title'),
          phaseLines(t, summary).map(({ title, detail }) => ({ title, detail })),
          { period },
        );
      case 'health':
        return section(
          base,
          t('summary.health.title'),
          healthLines(t, summary).map(({ title, detail }) => ({ title, detail })),
          { period },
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
    return section(base, t('summary.milestones.title'), lines, { period });
  }
  // A section that does not fit the summary (never offered): the overview.
  return overviewCard(base, summary, context, reveal, photo);
}
