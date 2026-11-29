import { forwardRef, useMemo, type ReactNode } from 'react';
import Svg, { Circle, ClipPath, Defs, G, Image, LinearGradient, parse, Rect, Stop, Text as SvgText } from 'react-native-svg';

import { LogoShapes, LogoFooter } from '@/components/ui/Logo';
import { LOGO_GRID } from '@/components/ui/logoPaths';
import type { MoodLevel } from '@/db/schema';
import { upper } from '@/lib/i18n/language';
import { ICON_FONT_FAMILY, iconGlyph } from '@/lib/icons/glyph';
import { appearanceOf } from '@/lib/seasons/appearance';
import { useDesign } from '@/lib/seasons/useDesign';
import type { CardColours, CardFigure, CardLine, CardPeriod, CardPhoto, CardWord, StoryCardModel } from '@/lib/summary/share';
import { useTheme, type Theme } from '@/lib/theme';

/** A story is 1080 by 1920 pixels; the card is drawn in exactly these units and scaled as a whole on screen. */
export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1920;

/** Panels start this far from the edge of the card; text inside them, and the header above, at `PAD`. */
export const EDGE = 56;
const PAD = 96;
const INNER = CARD_WIDTH - 2 * PAD;
const PANEL_WIDTH = CARD_WIDTH - 2 * EDGE;
/** Room above and below the content of a panel. */
const PANEL_PAD = 40;
const PANEL_GAP = 32;
const FOOTER_LOGO = 56;
const FOOTER_Y = CARD_HEIGHT - PAD - FOOTER_LOGO;
/** Nothing of the body reaches below this line, so the footer always stands free. */
export const CONTENT_BOTTOM = FOOTER_Y - 60;
/** Rows of activity pills on the card of a day; what does not fit is counted in a last "+N" pill. */
const PILL_ROWS = 3;
const PILL_HEIGHT = 72;
const PILL_ROW = 88;
/** Height of the "+N" line that counts the lines of a section card left out. */
const MORE_HEIGHT = 60;
/** Room kept for the note below a photo: three lines and the gap above them. */
const NOTE_ROOM = 56 + 3 * 52;
/** Average width of a character as a share of the font size, to break lines without measuring. */
const CHAR = 0.54;
/** The same for bold text, where the pill around it has to hold the whole word. */
const BOLD_CHAR = 0.6;

function maxChars(fontSize: number, width = INNER): number {
  return Math.floor(width / (fontSize * CHAR));
}

/** The same for a heading in capitals with `spacing` between the letters: capitals run wider. */
function maxCapitals(fontSize: number, width: number, spacing: number): number {
  return Math.floor(width / (fontSize * 0.7 + spacing));
}

interface Props {
  card: StoryCardModel;
  /** Size on screen; the picture keeps its own units through the view box. */
  width: number;
  height: number;
}

/**
 * One story card as SVG, rendered to a PNG with `toDataURL` like the year in pixels (V3, V5): a
 * background running through the most common moods of the period, the motifs of its season, big
 * figures and panels with round corners. Colours come from the theme, so a card looks like the app
 * in light and in dark; text only ever sits on a panel (`surface`) or on the soft mood colours,
 * where every text colour of the theme clears 4.5:1. Only what the model holds is drawn: text and
 * photos are in it only when their switch is on.
 */
export const StoryCard = forwardRef<Svg, Props>(function StoryCard({ card, width, height }, ref) {
  const theme = useTheme();
  const [top, middle] = backgroundStops(card.tones, theme);
  return (
    <Svg ref={ref} width={width} height={height} viewBox={`0 0 ${CARD_WIDTH} ${CARD_HEIGHT}`}>
      <Defs>
        <LinearGradient id="card-ground" x1="0" y1="0" x2="0.35" y2="1">
          <Stop offset="0" stopColor={top} />
          <Stop offset="0.6" stopColor={middle} />
          <Stop offset="1" stopColor={theme.colors.background} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={CARD_WIDTH} height={CARD_HEIGHT} fill="url(#card-ground)" />
      <Decor season={card.season} />
      <SvgText x={PAD} y={176} fontSize={32} fontWeight="bold" letterSpacing={6} fill={theme.colors.text}>
        {upper(card.eyebrow)}
      </SvgText>
      <Body card={card} />
      <LogoFooter x={PAD} y={FOOTER_Y} size={FOOTER_LOGO} fontSize={34} gap={20} lift={12} />
    </Svg>
  );
});

/** The soft colours of the two most common moods, top to middle; the card then fades into the page. */
function backgroundStops(tones: readonly MoodLevel[], { colors, mood }: Theme): [string, string] {
  const [first, second] = tones;
  if (!first) return [colors.glow, colors.glow];
  return [mood[first].soft, mood[second ?? first].soft];
}

/** Size of the motifs behind the card, in card units: well over the width, cut off at the right. */
const DECOR_SIZE = 1180;

/**
 * The motifs of the month's season in the pale tones of the app's backdrop, or the logo's ring and
 * spiral when there is no season (a year) or seasonal designs are off. Decorative, behind
 * everything, cut off at the top right.
 */
function Decor({ season }: { season: StoryCardModel['season'] }) {
  const { colors, scheme } = useTheme();
  const designs = useDesign() !== null;
  const ast = useMemo(
    () => (season && designs ? parse(`<svg viewBox="0 0 ${LOGO_GRID} ${LOGO_GRID}">${appearanceOf(season, scheme).backdrop}</svg>`) : null),
    [season, designs, scheme],
  );
  const scale = DECOR_SIZE / LOGO_GRID;
  return (
    <G transform={`translate(${CARD_WIDTH - DECOR_SIZE * 0.6} ${-DECOR_SIZE * 0.32}) scale(${scale})`}>
      {ast ? ast.children : <LogoShapes mark={colors.decorMark} sun={colors.decorSun} />}
    </G>
  );
}

function Body({ card }: { card: StoryCardModel }) {
  switch (card.kind) {
    case 'overview':
      return <OverviewBody card={card} />;
    case 'closing':
      return <ClosingBody card={card} />;
    case 'day':
      return <DayBody card={card} />;
    case 'section':
      return <SectionBody card={card} />;
  }
}

interface TextOptions {
  bold?: boolean;
  x?: number;
  letterSpacing?: number;
}

/** Lines of text from `y` on; returns the elements and where the next thing may start. */
function textLines(lines: string[], y: number, fontSize: number, fill: string, { bold = false, x = PAD, letterSpacing }: TextOptions = {}): { nodes: ReactNode; next: number } {
  const lineHeight = Math.round(fontSize * 1.25);
  return {
    nodes: lines.map((line, i) => (
      <SvgText key={`${x}-${y}-${i}`} x={x} y={y + fontSize + i * lineHeight} fontSize={fontSize} fontWeight={bold ? 'bold' : 'normal'} letterSpacing={letterSpacing} fill={fill}>
        {line}
      </SvgText>
    )),
    next: y + lines.length * lineHeight,
  };
}

/** An icon of the app's icon font, centred on (`cx`, `cy`). */
function Glyph({ name, cx, cy, size, fill }: { name: string; cx: number; cy: number; size: number; fill: string }) {
  return (
    <SvgText x={cx} y={cy + size * 0.42} fontSize={size} fontFamily={ICON_FONT_FAMILY} textAnchor="middle" fill={fill}>
      {iconGlyph(name)}
    </SvgText>
  );
}

function Panel({ y, height, fill }: { y: number; height: number; fill: string }) {
  return <Rect x={EDGE} y={y} width={PANEL_WIDTH} height={height} rx={48} fill={fill} />;
}

/** The title of the period below the eyebrow: big on the overview, smaller on the other cards. */
function header(title: string, big: boolean, colors: Theme['colors']): { nodes: ReactNode; next: number } {
  const size = big ? 96 : 60;
  return textLines(wrapText(title, maxChars(size), 2), 196, size, colors.text, { bold: true });
}

function moodFill(level: MoodLevel | null, mood: Theme['mood'], empty: string): string {
  return level ? mood[level].strong : empty;
}

const BAND_HEIGHT = 76;

/** Height the colours take: one row of squares for a month, a row of pixels per month for a year. */
function coloursHeight(colours: CardColours): number {
  return colours.kind === 'band' ? BAND_HEIGHT : (INNER / 31) * colours.months.length;
}

/** The colours of the period; `marked` rings the day a card is about. */
function Colours({ colours, y, marked = null }: { colours: CardColours; y: number; marked?: CardPeriod['marked'] }) {
  const { colors, mood } = useTheme();
  const band = colours.kind === 'band';
  const cell = band ? INNER / Math.max(colours.levels.length, 1) : INNER / 31;
  const height = band ? BAND_HEIGHT : cell;
  const rows = band ? [colours.levels] : colours.months.map((month) => month.levels);
  return (
    <>
      {rows.flatMap((levels, row) =>
        levels.map((level, col) => (
          <Rect
            key={`${row}-${col}`}
            x={PAD + col * cell}
            y={y + row * cell}
            width={cell - (band ? 4 : 3)}
            height={height - (band ? 0 : 3)}
            rx={band ? Math.min(10, cell / 3) : 5}
            fill={moodFill(level, mood, colors.surfaceMuted)}
          />
        )),
      )}
      {marked ? (
        <Rect
          x={PAD + marked.col * cell - 6}
          y={y + marked.row * cell - 6}
          width={cell + (band ? 8 : 9)}
          height={height + (band ? 12 : 9)}
          rx={band ? 14 : 8}
          fill="none"
          stroke={colors.text}
          strokeWidth={5}
        />
      ) : null}
    </>
  );
}

const FIGURE_VALUE = 104;
const FIGURE_LABEL = 30;

/** Big figures side by side, each with its label below; returns where the next thing may start. */
function figureRow(figures: readonly CardFigure[], y: number, theme: Theme, meanLevel: MoodLevel | null): { nodes: ReactNode; next: number } {
  const { colors, mood } = theme;
  if (!figures.length) return { nodes: null, next: y };
  const column = INNER / figures.length;
  const labels = figures.map((figure) => wrapText(figure.label, maxChars(FIGURE_LABEL, column - 16), 2));
  const labelLines = Math.max(...labels.map((lines) => lines.length));
  const nodes = figures.map((figure, i) => (
    <G key={`figure-${figure.key}-${i}`}>
      <SvgText x={PAD + i * column} y={y + FIGURE_VALUE * 0.86} fontSize={FIGURE_VALUE} fontWeight="bold" fill={figure.key === 'mean' && meanLevel ? mood[meanLevel].strong : colors.accent}>
        {figure.value}
      </SvgText>
      {labels[i]!.map((line, j) => (
        <SvgText key={j} x={PAD + i * column} y={y + FIGURE_VALUE + 30 + j * 38} fontSize={FIGURE_LABEL} fill={colors.textMuted}>
          {line}
        </SvgText>
      ))}
    </G>
  ));
  return { nodes, next: y + FIGURE_VALUE + 30 + (labelLines - 1) * 38 + 16 };
}

/** The level a mean figure rounds to, to colour it like its mood. */
function meanLevelOf(figures: readonly CardFigure[]): MoodLevel | null {
  const mean = figures.find((figure) => figure.key === 'mean');
  if (!mean) return null;
  const value = Math.round(Number(mean.value.replace(',', '.')));
  return value >= 1 && value <= 5 ? (value as MoodLevel) : null;
}

const ACTIVITY_ROW = 108;

/**
 * An activity with its symbol in a round tile, its name in bold and the detail below; without the
 * name (hidden, E14) the detail moves up in its place. From `x` on, `width` wide.
 */
function activityRow(line: CardLine, x: number, y: number, width: number, theme: Theme, key: string): ReactNode {
  const { colors } = theme;
  const textX = x + 104;
  const room = width - 104;
  return (
    <G key={key}>
      <Circle cx={x + 40} cy={y + 44} r={40} fill={colors.accentSoft} />
      {line.icon ? <Glyph name={line.icon} cx={x + 40} cy={y + 44} size={44} fill={colors.accent} /> : null}
      {line.title ? (
        <>
          <SvgText x={textX} y={y + 36} fontSize={36} fontWeight="bold" fill={colors.text}>
            {wrapText(line.title, maxChars(36, room), 1)[0] ?? ''}
          </SvgText>
          {line.detail ? (
            <SvgText x={textX} y={y + 80} fontSize={30} fill={colors.textMuted}>
              {wrapText(line.detail, maxChars(30, room), 1)[0] ?? ''}
            </SvgText>
          ) : null}
        </>
      ) : (
        wrapText(line.detail ?? '', maxChars(34, room), 2).map((text, i) => (
          <SvgText key={i} x={textX} y={y + (i ? 86 : 42)} fontSize={34} fontWeight={i ? 'normal' : 'bold'} fill={i ? colors.textMuted : colors.text}>
            {text}
          </SvgText>
        ))
      )}
    </G>
  );
}

const WORD_HEIGHT = 76;
const WORD_ROW = 92;
/** Width of the grey bar that stands for a hidden word: always the same, so not even its length shows. */
const WORD_BAR = 132;

function wordWidth(word: CardWord): number {
  const main = word.word ? Math.round(word.word.length * 40 * BOLD_CHAR) : WORD_BAR;
  return 32 + main + 20 + Math.round(word.days.length * 28 * CHAR) + 32;
}

/** One word in a pill with the number of days it came up on; a hidden word is a grey bar of fixed width. */
function wordPill(word: CardWord, x: number, y: number, width: number, theme: Theme, key: string): ReactNode {
  const { colors } = theme;
  const main = word.word ? Math.round(word.word.length * 40 * BOLD_CHAR) : WORD_BAR;
  return (
    <G key={key}>
      <Rect x={x} y={y} width={width} height={WORD_HEIGHT} rx={WORD_HEIGHT / 2} fill={colors.accentSoft} />
      {word.word ? (
        <SvgText x={x + 32} y={y + 52} fontSize={40} fontWeight="bold" fill={colors.accent}>
          {word.word}
        </SvgText>
      ) : (
        <Rect x={x + 32} y={y + 26} width={WORD_BAR} height={24} rx={12} fill={colors.border} />
      )}
      <SvgText x={x + 32 + main + 20} y={y + 50} fontSize={28} fill={colors.text}>
        {word.days}
      </SvgText>
    </G>
  );
}

/** A word as a row like an activity: a quote mark in a round tile, the word, the days below; hidden, a grey bar of fixed width. */
function wordRow(word: CardWord, x: number, y: number, width: number, theme: Theme, key: string): ReactNode {
  const { colors } = theme;
  const textX = x + 104;
  return (
    <G key={key}>
      <Circle cx={x + 40} cy={y + 44} r={40} fill={colors.accentSoft} />
      <Glyph name="format-quote-open" cx={x + 40} cy={y + 44} size={44} fill={colors.accent} />
      {word.word ? (
        <SvgText x={textX} y={y + 36} fontSize={36} fontWeight="bold" fill={colors.accent}>
          {wrapText(word.word, maxChars(36, width - 104), 1)[0] ?? ''}
        </SvgText>
      ) : (
        <Rect x={textX} y={y + 12} width={WORD_BAR} height={26} rx={13} fill={colors.border} />
      )}
      <SvgText x={textX} y={y + 80} fontSize={30} fill={colors.textMuted}>
        {word.days}
      </SvgText>
    </G>
  );
}

/**
 * Words as pills side by side, in at most `rows` rows. Returns where the next thing may start.
 */
function wordPills(words: readonly CardWord[], y: number, rows: number, theme: Theme): { nodes: ReactNode; next: number } {
  const nodes: ReactNode[] = [];
  let x = PAD;
  let row = 0;
  for (const [i, word] of words.entries()) {
    const width = Math.min(wordWidth(word), INNER);
    if (x + width > PAD + INNER && x > PAD) {
      if (row + 1 >= rows) break;
      row += 1;
      x = PAD;
    }
    nodes.push(wordPill(word, x, y + row * WORD_ROW, width, theme, `word-${i}`));
    x += width + 16;
  }
  return { nodes, next: words.length ? y + row * WORD_ROW + WORD_HEIGHT : y };
}

/** Rows the words take side by side. */
function wordRows(words: readonly CardWord[]): number {
  let x = 0;
  let rows = words.length ? 1 : 0;
  for (const word of words) {
    const width = Math.min(wordWidth(word), INNER);
    if (x + width > INNER && x > 0) {
      rows += 1;
      x = 0;
    }
    x += width + 16;
  }
  return rows;
}

/** A photo filling a box with rounded corners, cut to fit like `resizeMode: cover`. */
function CardImage({ photo, id, x, y, width, height }: { photo: CardPhoto; id: string; x: number; y: number; width: number; height: number }) {
  return (
    <>
      <Defs>
        <ClipPath id={id}>
          <Rect x={x} y={y} width={width} height={height} rx={32} />
        </ClipPath>
      </Defs>
      <Image
        x={x}
        y={y}
        width={width}
        height={height}
        href={`data:image/jpeg;base64,${photo.base64}`}
        preserveAspectRatio="xMidYMid slice"
        clipPath={`url(#${id})`}
      />
    </>
  );
}

/** Where a hidden photo would be: a tile in the soft colour of the day's mood, its symbol or a dot in the middle (V4). */
function PhotoTile({ x, y, width, height, level, icon }: { x: number; y: number; width: number; height: number; level: MoodLevel | null; icon?: string }) {
  const { colors, mood } = useTheme();
  const size = Math.min(width, height);
  return (
    <>
      <Rect x={x} y={y} width={width} height={height} rx={32} fill={level ? mood[level].soft : colors.surfaceMuted} />
      {icon && level ? (
        <Glyph name={icon} cx={x + width / 2} cy={y + height / 2} size={size * 0.36} fill={mood[level].strong} />
      ) : (
        <Circle cx={x + width / 2} cy={y + height / 2} r={size * 0.12} fill={level ? mood[level].strong : colors.border} />
      )}
    </>
  );
}

/** A column of the overview: a panel with a heading and rows below it. */
interface Column {
  heading: string;
  rows: number;
  row: (index: number, x: number, y: number, width: number) => ReactNode;
}

const COLUMN_ROW = 100;
/** What a row of a column takes itself: the round tile and two lines next to it. */
const ROW_HEIGHT = 90;
const COLUMN_LABEL = 28;

function OverviewBody({ card }: { card: Extract<StoryCardModel, { kind: 'overview' }> }) {
  const theme = useTheme();
  const { colors, mood } = theme;
  const title = header(card.title, true, colors);
  const nodes: ReactNode[] = [title.nodes];

  // The period at a glance: its colours, the big figures, the period before.
  const aTop = title.next + 40;
  let y = aTop + PANEL_PAD;
  const coloursY = y;
  y += coloursHeight(card.colours) + 40;
  const figures = figureRow(card.figures, y, theme, meanLevelOf(card.figures));
  y = figures.next;
  // What "Darüber" and "Darunter" mean, then the figures that did not fit.
  const notes = [card.hint, card.facts].filter((line): line is string => line !== null).flatMap((line) => wrapText(line, maxChars(26), 2));
  const facts = notes.length ? textLines(notes, y, 26, colors.textMuted) : null;
  if (facts) y = facts.next + 4;
  const comparison = card.comparison.length
    ? textLines(card.comparison.flatMap((line) => wrapText(line, maxChars(32), 2)).slice(0, 3), y + 12, 32, colors.text)
    : null;
  if (comparison) y = comparison.next + 4;
  const aBottom = y + PANEL_PAD - 8;
  nodes.push(
    <Panel key="a" y={aTop} height={aBottom - aTop} fill={colors.surface} />,
    <Colours key="colours" colours={card.colours} y={coloursY} />,
    figures.nodes,
    facts?.nodes,
    comparison?.nodes,
  );

  // What shaped the period, in two columns: the most common activities and the words.
  const columns: Column[] = [];
  if (card.activities.length) {
    columns.push({
      heading: card.heading,
      rows: card.activities.length,
      row: (i, x, ry, width) => activityRow(card.activities[i]!, x, ry, width, theme, `activity-${i}`),
    });
  }
  if (card.words.length) {
    columns.push({
      heading: card.wordsHeading,
      rows: card.words.length,
      row: (i, x, ry, width) => wordRow(card.words[i]!, x, ry, width, theme, `word-${i}`),
    });
  }
  let next = aBottom + PANEL_GAP;
  if (columns.length) {
    const panelWidth = columns.length === 1 ? PANEL_WIDTH : (PANEL_WIDTH - PANEL_GAP) / 2;
    const inner = panelWidth - 2 * PANEL_PAD;
    const headings = columns.map((column) => wrapText(upper(column.heading), maxCapitals(COLUMN_LABEL, inner, 2), 2));
    const headingHeight = Math.max(...headings.map((lines) => lines.length)) * Math.round(COLUMN_LABEL * 1.25) + 24;
    const fixed = 2 * PANEL_PAD + headingHeight;
    // As many rows as fit above the footer, so a long year never runs into it.
    const fit = Math.max(0, Math.floor((CONTENT_BOTTOM - next - fixed + (COLUMN_ROW - ROW_HEIGHT)) / COLUMN_ROW));
    const rows = Math.min(Math.max(...columns.map((column) => column.rows)), fit);
    if (rows > 0) {
      const height = fixed + rows * COLUMN_ROW - (COLUMN_ROW - ROW_HEIGHT);
      columns.forEach((column, c) => {
        const px = EDGE + c * (panelWidth + PANEL_GAP);
        const x = px + PANEL_PAD;
        nodes.push(<Rect key={`column-${c}`} x={px} y={next} width={panelWidth} height={height} rx={48} fill={colors.surface} />);
        nodes.push(textLines(headings[c]!, next + PANEL_PAD, COLUMN_LABEL, colors.textMuted, { bold: true, letterSpacing: 2, x }).nodes);
        for (let i = 0; i < Math.min(rows, column.rows); i++) nodes.push(column.row(i, x, next + PANEL_PAD + headingHeight + i * COLUMN_ROW, inner));
      });
      next += height + PANEL_GAP;
    }
  }

  // A day with its photo takes what is left, or its tile in the colour of the mood while the photo is hidden.
  const day = card.day;
  const room = CONTENT_BOTTOM - next;
  if (day && room >= 240) {
    const size = Math.min(room - 2 * PANEL_PAD, 440);
    const textX = PAD + size + 40;
    const width = PAD + INNER - textX;
    nodes.push(
      <Panel key="c" y={next} height={size + 2 * PANEL_PAD} fill={colors.surface} />,
      day.photo ? (
        <CardImage key="day-photo" photo={day.photo} id="overview-photo" x={PAD} y={next + PANEL_PAD} width={size} height={size} />
      ) : (
        <PhotoTile key="day-tile" x={PAD} y={next + PANEL_PAD} width={size} height={size} level={day.level} icon={day.moodIcon} />
      ),
    );
    const date = textLines(wrapText(day.date, maxChars(32, width), 3), next + PANEL_PAD, 32, colors.textMuted, { x: textX });
    nodes.push(
      date.nodes,
      <Glyph key="day-mood-icon" name={day.moodIcon} cx={textX + 32} cy={date.next + 56} size={64} fill={mood[day.level].strong} />,
      <SvgText key="day-mood" x={textX + 84} y={date.next + 76} fontSize={52} fontWeight="bold" fill={mood[day.level].strong}>
        {wrapText(day.mood, maxChars(52, width - 84), 1)[0] ?? ''}
      </SvgText>,
    );
  }
  return <>{nodes}</>;
}

function ClosingBody({ card }: { card: Extract<StoryCardModel, { kind: 'closing' }> }) {
  const theme = useTheme();
  const { colors } = theme;
  const title = header(card.title, false, colors);
  const heading = textLines(wrapText(card.heading, maxChars(96), 3), title.next + 160, 96, colors.text, { bold: true });
  const detail = textLines([card.detail], heading.next + 24, 44, colors.textMuted);
  const top = detail.next + 80;
  const coloursY = top + PANEL_PAD;
  const figures = figureRow(card.figures, coloursY + coloursHeight(card.colours) + 48, theme, meanLevelOf(card.figures));
  const bottom = Math.min(figures.next + PANEL_PAD - 8, CONTENT_BOTTOM);
  return (
    <>
      {title.nodes}
      {heading.nodes}
      {detail.nodes}
      <Panel y={top} height={bottom - top} fill={colors.surface} />
      <Colours colours={card.colours} y={coloursY} />
      {figures.nodes}
    </>
  );
}

interface Pill {
  x: number;
  y: number;
  width: number;
  label: string;
  icon?: string;
}

/** A pill holds the symbol and, with "Aktivitäten zeigen", the name; hidden, only the round symbol. */
function pillWidth(label: string, icon: boolean): number {
  if (!label) return PILL_HEIGHT;
  return Math.round(label.length * 34 * CHAR + (icon ? 96 : 56));
}

/**
 * Activities as pills from `top` on, wrapped like words, in at most `PILL_ROWS` rows. Whatever does
 * not fit is counted in a last pill "+N".
 */
function pillLayout(activities: readonly CardLine[], top: number): Pill[] {
  const pills: Pill[] = [];
  let x = PAD;
  let y = top;
  let row = 0;
  for (const activity of activities) {
    const name = activity.title ?? '';
    const label = name.length > 26 ? `${name.slice(0, 25)}…` : name;
    const width = pillWidth(label, true);
    if (x + width > PAD + INNER && x > PAD) {
      if (row + 1 >= PILL_ROWS) break;
      row += 1;
      x = PAD;
      y += PILL_ROW;
    }
    pills.push({ x, y, width, label, icon: activity.icon });
    x += width + 16;
  }
  let rest = activities.length - pills.length;
  if (rest === 0) return pills;
  // Make room for "+N" on the last row, giving up pills from its end if need be.
  const fits = () => {
    const last = pills[pills.length - 1];
    return !last || last.x + last.width + 16 + pillWidth(`+${rest}`, false) <= PAD + INNER;
  };
  while (!fits()) {
    pills.pop();
    rest += 1;
  }
  const last = pills[pills.length - 1];
  pills.push({ x: last ? last.x + last.width + 16 : PAD, y: last ? last.y : top, width: pillWidth(`+${rest}`, false), label: `+${rest}` });
  return pills;
}

/**
 * The period below a section or a day, anchored above the footer: its colours and its big figures,
 * only the figures, or only the colours, whatever fits into `room`. Null when nothing does.
 */
function periodPanel(period: CardPeriod | null, room: number, theme: Theme): { height: number; render: (top: number) => ReactNode } | null {
  if (!period) return null;
  const figureHeight = period.figures.length ? figureRow(period.figures, 0, theme, null).next : 0;
  const colours = coloursHeight(period.colours);
  const options = [
    { colours: true, figures: figureHeight > 0 },
    { colours: false, figures: figureHeight > 0 },
    { colours: true, figures: false },
  ].filter((option) => option.colours || option.figures);
  for (const option of options) {
    const height = 2 * PANEL_PAD + (option.colours ? colours : 0) + (option.figures ? figureHeight - 8 : 0) + (option.colours && option.figures ? 40 : 0);
    if (height > room) continue;
    return {
      height,
      render: (top) => {
        const figuresY = top + PANEL_PAD + (option.colours ? colours + 40 : 0);
        return (
          <G key="period">
            <Panel y={top} height={height} fill={theme.colors.surface} />
            {option.colours ? <Colours colours={period.colours} y={top + PANEL_PAD} marked={period.marked} /> : null}
            {option.figures ? figureRow(period.figures, figuresY, theme, meanLevelOf(period.figures)).nodes : null}
          </G>
        );
      },
    };
  }
  return null;
}

function DayBody({ card }: { card: Extract<StoryCardModel, { kind: 'day' }> }) {
  const theme = useTheme();
  const { colors, mood } = theme;
  const title = header(card.title, false, colors);
  const top = title.next + 44;
  const date = textLines(wrapText(card.date, maxChars(40), 1), top + PANEL_PAD, 40, colors.textMuted);
  const moodY = date.next + 40;
  const pills = pillLayout(card.activities, moodY + 180);
  // The colours of the period with the day ringed, above the footer, if they leave the day room for a photo.
  const contentEnd = pills.length ? pills[pills.length - 1]!.y + PILL_HEIGHT : moodY + 140;
  const period = periodPanel(card.period, CONTENT_BOTTOM - contentEnd - PANEL_PAD - PANEL_GAP - (card.hasPhoto ? 360 : 0), theme);
  const limit = period ? CONTENT_BOTTOM - period.height - PANEL_GAP : CONTENT_BOTTOM;
  let next = pills.length ? pills[pills.length - 1]!.y + PILL_HEIGHT + 48 : moodY + 180;
  // The photo, or its tile while hidden, takes what is left above the footer, less the room the note needs below it.
  const photoHeight = Math.min(card.note ? 560 : 800, limit - PANEL_PAD - next - (card.note ? NOTE_ROOM : 0));
  const photo = card.hasPhoto && photoHeight > 160 ? { y: next, height: photoHeight } : null;
  if (photo) next += photoHeight + 48;
  const noteLines = card.note ? wrapText(card.note, maxChars(40), Math.max(1, Math.floor((limit - PANEL_PAD - next) / 50))) : [];
  const note = textLines(noteLines, next, 40, colors.text);
  if (noteLines.length) next = note.next + 16;
  const bottom = Math.min(Math.max(next, moodY + 180) + PANEL_PAD - 48, limit);
  return (
    <>
      {title.nodes}
      <Panel y={top} height={bottom - top} fill={colors.surface} />
      {date.nodes}
      <Circle cx={PAD + 68} cy={moodY + 68} r={68} fill={mood[card.level].soft} />
      <Glyph name={card.moodIcon} cx={PAD + 68} cy={moodY + 68} size={84} fill={mood[card.level].strong} />
      <SvgText x={PAD + 172} y={moodY + 96} fontSize={84} fontWeight="bold" fill={mood[card.level].strong}>
        {wrapText(card.mood, maxChars(84, INNER - 172), 1)[0] ?? ''}
      </SvgText>
      {pills.map((pill, i) => (
        <G key={i}>
          <Rect x={pill.x} y={pill.y} width={pill.width} height={PILL_HEIGHT} rx={PILL_HEIGHT / 2} fill={colors.accentSoft} />
          {pill.icon ? (
            <Glyph name={pill.icon} cx={pill.x + (pill.label ? 48 : PILL_HEIGHT / 2)} cy={pill.y + PILL_HEIGHT / 2} size={38} fill={colors.accent} />
          ) : null}
          {pill.label ? (
            <SvgText x={pill.x + (pill.icon ? 80 : 28)} y={pill.y + 48} fontSize={34} fontWeight={pill.icon ? 'normal' : 'bold'} fill={colors.text}>
              {pill.label}
            </SvgText>
          ) : null}
        </G>
      ))}
      {photo ? (
        card.photo ? (
          <CardImage photo={card.photo} id="day-photo" x={PAD} y={photo.y} width={INNER} height={photo.height} />
        ) : (
          <PhotoTile x={PAD} y={photo.y} width={INNER} height={photo.height} level={card.level} icon={card.moodIcon} />
        )
      ) : null}
      {note.nodes}
      {period?.render(CONTENT_BOTTOM - period.height)}
    </>
  );
}

function SectionBody({ card }: { card: Extract<StoryCardModel, { kind: 'section' }> }) {
  const theme = useTheme();
  const { colors } = theme;
  const title = header(card.title, false, colors);
  const top = title.next + 44;
  const heading = textLines(wrapText(card.heading, maxChars(60), 2), top + PANEL_PAD, 60, colors.text, { bold: true });
  let y = heading.next + 44;
  const nodes: ReactNode[] = [heading.nodes];
  if (card.figures.length) {
    const figures = figureRow(card.figures, y, theme, meanLevelOf(card.figures));
    nodes.push(figures.nodes);
    y = figures.next + 40;
  }
  // Room the words and photos below the lines need, so the lines give way to them and not the other way round.
  const wordsRoom = card.words.length ? 30 * 1.25 + 20 + Math.min(wordRows(card.words), 2) * WORD_ROW + 24 : 0;
  const tiles = card.photos.length || card.photoTiles.length;
  const bottomLine = CONTENT_BOTTOM - PANEL_PAD - wordsRoom;
  const lines = card.lines.map((line) => ({
    line,
    title: line.title && !line.icon ? wrapText(line.title, maxChars(48), 3) : [],
    detail: line.detail && !line.icon ? wrapText(line.detail, maxChars(36), 3) : [],
  }));
  const height = (entry: (typeof lines)[number]) =>
    entry.line.icon ? ACTIVITY_ROW : (entry.title.length ? entry.title.length * 60 + 6 : 0) + entry.detail.length * 45 + 40;
  for (const [i, entry] of lines.entries()) {
    // Lines that would reach the words or the footer are counted in a last "+N" instead.
    const room = i === lines.length - 1 ? bottomLine : bottomLine - MORE_HEIGHT;
    if (y + height(entry) > room) {
      nodes.push(textLines([`+${lines.length - i}`], y, 38, colors.textMuted, { bold: true }).nodes);
      y += MORE_HEIGHT;
      break;
    }
    if (entry.line.icon) {
      nodes.push(activityRow(entry.line, PAD, y, INNER, theme, `line-${i}`));
      y += ACTIVITY_ROW;
      continue;
    }
    if (entry.title.length) {
      const text = textLines(entry.title, y, 48, colors.text, { bold: true });
      nodes.push(text.nodes);
      y = text.next + 6;
    }
    if (entry.detail.length) {
      const text = textLines(entry.detail, y, 36, colors.textMuted);
      nodes.push(text.nodes);
      y = text.next;
    }
    y += 40;
  }
  if (card.words.length && card.wordsHeading) {
    const wordsLabel = textLines(wrapText(card.wordsHeading, maxChars(30), 1), y, 30, colors.textMuted);
    const pills = wordPills(card.words, wordsLabel.next + 20, 2, theme);
    nodes.push(wordsLabel.nodes, pills.nodes);
    y = pills.next + 40;
  }
  // Photos in a grid of two, or tiles in the colour of their day while they are hidden.
  if (tiles) {
    const gap = 24;
    const size = Math.min((INNER - gap) / 2, (CONTENT_BOTTOM - PANEL_PAD - y - gap) / 2);
    for (let i = 0; i < tiles; i++) {
      const tx = PAD + (i % 2) * (size + gap);
      const ty = y + Math.floor(i / 2) * (size + gap);
      const photo = card.photos[i];
      nodes.push(
        photo ? (
          <CardImage key={`photo-${i}`} photo={photo} id={`grid-photo-${i}`} x={tx} y={ty} width={size} height={size} />
        ) : (
          <PhotoTile key={`photo-${i}`} x={tx} y={ty} width={size} height={size} level={card.photoTiles[i] ?? null} />
        ),
      );
    }
    y += Math.ceil(tiles / 2) * (size + gap) - gap + 40;
  }
  const bottom = Math.min(y - 40 + PANEL_PAD, CONTENT_BOTTOM);
  // The period fills what the section leaves, anchored above the footer.
  const period = periodPanel(card.period, CONTENT_BOTTOM - bottom - PANEL_GAP, theme);
  return (
    <>
      {title.nodes}
      <Panel y={top} height={bottom - top} fill={colors.surface} />
      {nodes}
      {period?.render(CONTENT_BOTTOM - period.height)}
    </>
  );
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
