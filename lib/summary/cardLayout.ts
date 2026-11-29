import { upper } from '@/lib/i18n/language';

import type { CardColours, CardFigure, StoryCardModel } from './share';

/**
 * The geometry of a story card, in card units, without React: the card draws from it and the share
 * preview asks it what will be drawn, so a switch only shows for something on the card (a photo
 * the overview has no room for is never offered, never loaded).
 */

/** A story is 1080 by 1920 pixels; the card is drawn in exactly these units and scaled as a whole on screen. */
export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1920;

/** Panels start this far from the edge of the card; text inside them, and the header above, at `PAD`. */
export const EDGE = 56;
export const PAD = 96;
export const INNER = CARD_WIDTH - 2 * PAD;
export const PANEL_WIDTH = CARD_WIDTH - 2 * EDGE;
/** Room above and below the content of a panel. */
export const PANEL_PAD = 40;
export const PANEL_GAP = 32;
export const FOOTER_LOGO = 56;
export const FOOTER_Y = CARD_HEIGHT - PAD - FOOTER_LOGO;
/** Nothing of the body reaches below this line, so the footer always stands free. */
export const CONTENT_BOTTOM = FOOTER_Y - 60;

/** Average width of a character as a share of the font size, to break lines without measuring. */
export const CHAR = 0.54;
/** The same for bold text, where the pill around it has to hold the whole word. */
export const BOLD_CHAR = 0.6;

export function maxChars(fontSize: number, width = INNER): number {
  return Math.floor(width / (fontSize * CHAR));
}

/** The same for a heading in capitals with `spacing` between the letters: capitals run wider. */
export function maxCapitals(fontSize: number, width: number, spacing: number): number {
  return Math.floor(width / (fontSize * 0.7 + spacing));
}

export function lineHeight(fontSize: number): number {
  return Math.round(fontSize * 1.25);
}

/** Lines of text set from `y` on, with where the next thing may start. */
export interface TextBlock {
  lines: string[];
  y: number;
  size: number;
  next: number;
}

export function textBlock(lines: string[], y: number, size: number): TextBlock {
  return { lines, y, size, next: y + lines.length * lineHeight(size) };
}

/** The title of the period below the eyebrow: big on the overview, smaller on the other cards. */
export function headerBlock(title: string, big: boolean): TextBlock {
  const size = big ? 96 : 60;
  return textBlock(wrapText(title, maxChars(size), 2), 196, size);
}

export const BAND_HEIGHT = 76;

/** Height the colours take: one row of squares for a month, a row of pixels per month for a year. */
export function coloursHeight(colours: CardColours): number {
  return colours.kind === 'band' ? BAND_HEIGHT : (INNER / 31) * colours.months.length;
}

export const FIGURE_VALUE = 104;
export const FIGURE_LABEL = 30;

/** The labels of big figures side by side, each broken into at most two lines of its column. */
export function figureLabels(figures: readonly CardFigure[]): string[][] {
  const column = INNER / Math.max(figures.length, 1);
  return figures.map((figure) => wrapText(figure.label, maxChars(FIGURE_LABEL, column - 16), 2));
}

/** Height of a row of big figures with their labels; 0 without any. */
export function figureRowHeight(figures: readonly CardFigure[]): number {
  if (!figures.length) return 0;
  const labelLines = Math.max(...figureLabels(figures).map((lines) => lines.length));
  return FIGURE_VALUE + 30 + (labelLines - 1) * 38 + 16;
}

/** Rows of a column on the overview and what a row takes itself: the round tile and two lines next to it. */
export const COLUMN_ROW = 100;
export const ROW_HEIGHT = 90;
export const COLUMN_LABEL = 28;
/** A column of two never shows more rows than the shorter one has, but at least this many. */
export const COLUMN_MIN_ROWS = 3;

/** The day with its photo on the overview needs this much room, and is at most `DAY_SIZE` high. */
export const DAY_MIN_ROOM = 240;
export const DAY_SIZE = 440;

/** A row of the days per mood: the round tile with the symbol, name and days, and a bar below. */
export const MOOD_ROW_MIN = 84;
export const MOOD_ROW_MAX = 116;
export const MOOD_ROW_CONTENT = 68;
/** The short form: one bar split by mood, the symbols with their days below. */
export const MOOD_BAR = 56;
export const MOOD_LEGEND = 60;

type OverviewCard = Extract<StoryCardModel, { kind: 'overview' }>;

export type OverviewColumn = 'activities' | 'words';

export interface OverviewLayout {
  title: TextBlock;
  /** The panel of the period at a glance: colours, big figures, notes and the period before. */
  panel: { top: number; bottom: number };
  coloursY: number;
  figuresY: number;
  notes: TextBlock | null;
  comparison: TextBlock | null;
  /** What shaped the period in one or two panels side by side. */
  columns: {
    kinds: OverviewColumn[];
    top: number;
    height: number;
    panelWidth: number;
    inner: number;
    headings: string[][];
    headingHeight: number;
    rows: number;
  } | null;
  /** The day with its photo (or its tile), only where there is room. */
  day: { top: number; size: number } | null;
  /** The days per mood in what is left: a row per mood, or one split bar when room is short. */
  moods: { top: number; height: number; headingHeight: number; kind: 'rows' | 'bar'; row: number } | null;
}

/**
 * Where everything of the overview card goes, top to bottom: the period at a glance, what shaped
 * it, the day with its photo and then the days per mood, each only while it fits above the footer.
 * Depends only on what the switches do not change, so the card is laid out the same with every
 * switch on or off.
 */
export function overviewLayout(card: OverviewCard): OverviewLayout {
  const title = headerBlock(card.title, true);
  const top = title.next + 40;
  let y = top + PANEL_PAD;
  const coloursY = y;
  y += coloursHeight(card.colours) + 40;
  const figuresY = y;
  y += figureRowHeight(card.figures);
  // What "Darüber" and "Darunter" mean, then the figures that did not fit.
  const noteLines = [card.hint, card.facts].filter((line): line is string => line !== null).flatMap((line) => wrapText(line, maxChars(26), 2));
  const notes = noteLines.length ? textBlock(noteLines, y, 26) : null;
  if (notes) y = notes.next + 4;
  const comparisonLines = card.comparison.flatMap((line) => wrapText(line, maxChars(32), 2)).slice(0, 3);
  const comparison = comparisonLines.length ? textBlock(comparisonLines, y + 12, 32) : null;
  if (comparison) y = comparison.next + 4;
  const bottom = y + PANEL_PAD - 8;
  let next = bottom + PANEL_GAP;

  // What shaped the period, in two columns: the most common activities and the words.
  const kinds: OverviewColumn[] = [];
  const counts: number[] = [];
  if (card.activities.length) {
    kinds.push('activities');
    counts.push(card.activities.length);
  }
  if (card.words.length) {
    kinds.push('words');
    counts.push(card.words.length);
  }
  let columns: OverviewLayout['columns'] = null;
  if (kinds.length) {
    const headingsText = kinds.map((kind) => (kind === 'activities' ? card.heading : card.wordsHeading));
    const panelWidth = kinds.length === 1 ? PANEL_WIDTH : (PANEL_WIDTH - PANEL_GAP) / 2;
    const inner = panelWidth - 2 * PANEL_PAD;
    const headings = headingsText.map((heading) => wrapText(upper(heading), maxCapitals(COLUMN_LABEL, inner, 2), 2));
    const headingHeight = Math.max(...headings.map((lines) => lines.length)) * lineHeight(COLUMN_LABEL) + 24;
    const fixed = 2 * PANEL_PAD + headingHeight;
    // As many rows as fit above the footer, so a long year never runs into it.
    const fit = Math.max(0, Math.floor((CONTENT_BOTTOM - next - fixed + (COLUMN_ROW - ROW_HEIGHT)) / COLUMN_ROW));
    // Two columns side by side: no more rows than the shorter one has (at least three), so neither stands half empty.
    const wanted = Math.min(Math.max(...counts), Math.max(COLUMN_MIN_ROWS, Math.min(...counts)));
    const rows = Math.min(wanted, fit);
    if (rows > 0) {
      const height = fixed + rows * COLUMN_ROW - (COLUMN_ROW - ROW_HEIGHT);
      columns = { kinds, top: next, height, panelWidth, inner, headings, headingHeight, rows };
      next += height + PANEL_GAP;
    }
  }

  // A day with its photo takes what is left, up to `DAY_SIZE`.
  let day: OverviewLayout['day'] = null;
  if (card.day && CONTENT_BOTTOM - next >= DAY_MIN_ROOM) {
    const size = Math.min(CONTENT_BOTTOM - next - 2 * PANEL_PAD, DAY_SIZE);
    day = { top: next, size };
    next += size + 2 * PANEL_PAD + PANEL_GAP;
  }

  // The days per mood fill the rest, so a diary of moods alone still makes a full card (V4).
  let moods: OverviewLayout['moods'] = null;
  if (card.moods.length) {
    const room = CONTENT_BOTTOM - next;
    const headingHeight = lineHeight(COLUMN_LABEL) + 24;
    const fixed = 2 * PANEL_PAD + headingHeight;
    const row = Math.min(MOOD_ROW_MAX, Math.floor((room - fixed + (MOOD_ROW_MIN - MOOD_ROW_CONTENT)) / card.moods.length));
    if (row >= MOOD_ROW_MIN) {
      moods = { top: next, height: fixed + card.moods.length * row - (row - MOOD_ROW_CONTENT), headingHeight, kind: 'rows', row };
    } else if (room >= fixed + MOOD_BAR + 24 + MOOD_LEGEND) {
      moods = { top: next, height: fixed + MOOD_BAR + 24 + MOOD_LEGEND, headingHeight, kind: 'bar', row: 0 };
    }
  }

  return { title, panel: { top, bottom }, coloursY, figuresY, notes, comparison, columns, day, moods };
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
