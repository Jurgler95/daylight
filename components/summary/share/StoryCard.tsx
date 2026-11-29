import { forwardRef, type ReactNode } from 'react';
import Svg, { Circle, ClipPath, Defs, G, Image, Rect, Text as SvgText } from 'react-native-svg';

import { LogoShapes, LogoFooter } from '@/components/ui/Logo';
import { backdropAst } from '@/components/ui/LogoBackdrop';
import { LOGO_GRID } from '@/components/ui/logoPaths';
import type { MoodLevel } from '@/db/schema';
import { upper } from '@/lib/i18n/language';
import { ICON_FONT_FAMILY, iconGlyph } from '@/lib/icons/glyph';
import { useDesign } from '@/lib/seasons/useDesign';
import {
  BOLD_CHAR,
  CARD_HEIGHT,
  CARD_WIDTH,
  CHAR,
  COLUMN_LABEL,
  COLUMN_ROW,
  CONTENT_BOTTOM,
  maxCapitals,
  coloursHeight,
  EDGE,
  FIGURE_LABEL,
  FIGURE_VALUE,
  figureLabels,
  figureRowHeight,
  FOOTER_LOGO,
  FOOTER_Y,
  headerBlock,
  INNER,
  BAND_HEIGHT,
  lineHeight,
  maxChars,
  MOOD_BAR,
  MOOD_ROW_CONTENT,
  overviewLayout,
  PAD,
  PANEL_GAP,
  PANEL_PAD,
  PANEL_WIDTH,
  wrapText,
  type TextBlock,
} from '@/lib/summary/cardLayout';
import type { CardColours, CardFigure, CardLine, CardMood, CardPeriod, CardPhoto, CardWord, StoryCardModel } from '@/lib/summary/share';
import { useTheme, type Theme } from '@/lib/theme';

import { GroundGradient } from '../MoodGround';

export { CARD_HEIGHT, CARD_WIDTH, CONTENT_BOTTOM, EDGE, wrapText } from '@/lib/summary/cardLayout';

const FOOTER_FONT = 34;
/** Rows of activity pills on the card of a day; what does not fit is counted in a last "+N" pill. */
const PILL_ROWS = 3;
const PILL_HEIGHT = 72;
const PILL_ROW = 88;
/** Height of the "+N" line that counts the lines of a section card left out. */
const MORE_HEIGHT = 60;
/** Room kept for the note below a photo: three lines and the gap above them. */
const NOTE_ROOM = 56 + 3 * 52;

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
  return (
    <Svg ref={ref} width={width} height={height} viewBox={`0 0 ${CARD_WIDTH} ${CARD_HEIGHT}`}>
      <Defs>
        <GroundGradient id="card-ground" tones={card.tones} />
      </Defs>
      <Rect x={0} y={0} width={CARD_WIDTH} height={CARD_HEIGHT} fill="url(#card-ground)" />
      <Decor season={card.season} />
      <SvgText x={PAD} y={176} fontSize={32} fontWeight="bold" letterSpacing={6} fill={theme.colors.text}>
        {upper(card.eyebrow)}
      </SvgText>
      <Body card={card} />
      <LogoFooter x={PAD} y={FOOTER_Y} size={FOOTER_LOGO} fontSize={FOOTER_FONT} gap={20} lift={12} />
    </Svg>
  );
});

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
  const ast = season && designs ? backdropAst(season, scheme) : null;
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
  const step = lineHeight(fontSize);
  return {
    nodes: lines.map((line, i) => (
      <SvgText key={`${x}-${y}-${i}`} x={x} y={y + fontSize + i * step} fontSize={fontSize} fontWeight={bold ? 'bold' : 'normal'} letterSpacing={letterSpacing} fill={fill}>
        {line}
      </SvgText>
    )),
    next: y + lines.length * step,
  };
}

/** A block laid out by `cardLayout`, drawn. */
function blockNodes(block: TextBlock | null, fill: string, options: TextOptions = {}): ReactNode {
  return block ? textLines(block.lines, block.y, block.size, fill, options).nodes : null;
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
  const block = headerBlock(title, big);
  return { nodes: blockNodes(block, colors.text, { bold: true }), next: block.next };
}

function moodFill(level: MoodLevel | null, mood: Theme['mood'], empty: string): string {
  return level ? mood[level].strong : empty;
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

/** Big figures side by side, each with its label below, the mean in the colour of its level; returns where the next thing may start. */
function figureRow(figures: readonly CardFigure[], y: number, theme: Theme): { nodes: ReactNode; next: number } {
  const { colors, mood } = theme;
  if (!figures.length) return { nodes: null, next: y };
  const column = INNER / figures.length;
  const labels = figureLabels(figures);
  const nodes = figures.map((figure, i) => (
    <G key={`figure-${figure.key}-${i}`}>
      <SvgText x={PAD + i * column} y={y + FIGURE_VALUE * 0.86} fontSize={FIGURE_VALUE} fontWeight="bold" fill={figure.level ? mood[figure.level].strong : colors.accent}>
        {figure.value}
      </SvgText>
      {labels[i]!.map((line, j) => (
        <SvgText key={j} x={PAD + i * column} y={y + FIGURE_VALUE + 30 + j * 38} fontSize={FIGURE_LABEL} fill={colors.textMuted}>
          {line}
        </SvgText>
      ))}
    </G>
  ));
  return { nodes, next: y + figureRowHeight(figures) };
}

const ACTIVITY_ROW = 108;

/**
 * The detail of an activity whose name is hidden, in its place: a detail with a colon ("An guten
 * Tagen öfter: 80 % der guten Tage, …") is split there, the first part bold, the rest below it in
 * the muted style of a detail; any other detail runs over two lines in one style.
 */
function hiddenDetail(detail: string, room: number): { text: string; muted: boolean }[] {
  const colon = detail.match(/\s?:\s+/);
  if (colon?.index) {
    const head = wrapText(detail.slice(0, colon.index), maxChars(34, room), 1);
    const tail = wrapText(detail.slice(colon.index + colon[0].length), maxChars(30, room), 1);
    return [...head.map((text) => ({ text, muted: false })), ...tail.map((text) => ({ text, muted: true }))];
  }
  return wrapText(detail, maxChars(34, room), 2).map((text) => ({ text, muted: false }));
}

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
        hiddenDetail(line.detail ?? '', room).map((text, i) => (
          <SvgText key={i} x={textX} y={y + (i ? 86 : 42)} fontSize={text.muted ? 30 : 34} fontWeight={text.muted ? 'normal' : 'bold'} fill={text.muted ? colors.textMuted : colors.text}>
            {text.text}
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

const WORD_SIZE = 40;
const WORD_DAYS = 28;

function daysWidth(word: CardWord): number {
  return Math.round(word.days.length * WORD_DAYS * CHAR);
}

/** The word as the pill shows it: cut with "…" where it would not fit into a pill as wide as the card. */
function pillWord(word: CardWord): string | null {
  if (!word.word) return null;
  const room = INNER - 32 - 20 - daysWidth(word) - 32;
  return wrapText(word.word, Math.max(1, Math.floor(room / (WORD_SIZE * BOLD_CHAR))), 1)[0] ?? '';
}

function wordWidth(word: CardWord): number {
  const shown = pillWord(word);
  const main = shown !== null ? Math.round(shown.length * WORD_SIZE * BOLD_CHAR) : WORD_BAR;
  return 32 + main + 20 + daysWidth(word) + 32;
}

/** One word in a pill with the number of days it came up on; a hidden word is a grey bar of fixed width. */
function wordPill(word: CardWord, x: number, y: number, width: number, theme: Theme, key: string): ReactNode {
  const { colors } = theme;
  const shown = pillWord(word);
  const main = shown !== null ? Math.round(shown.length * WORD_SIZE * BOLD_CHAR) : WORD_BAR;
  return (
    <G key={key}>
      <Rect x={x} y={y} width={width} height={WORD_HEIGHT} rx={WORD_HEIGHT / 2} fill={colors.accentSoft} />
      {shown !== null ? (
        <SvgText x={x + 32} y={y + 52} fontSize={WORD_SIZE} fontWeight="bold" fill={colors.accent}>
          {shown}
        </SvgText>
      ) : (
        <Rect x={x + 32} y={y + 26} width={WORD_BAR} height={24} rx={12} fill={colors.border} />
      )}
      <SvgText x={x + 32 + main + 20} y={y + 50} fontSize={WORD_DAYS} fill={colors.text}>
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

function OverviewBody({ card }: { card: Extract<StoryCardModel, { kind: 'overview' }> }) {
  const theme = useTheme();
  const { colors, mood } = theme;
  const layout = overviewLayout(card);
  const { panel, columns, day, moods } = layout;
  const nodes: ReactNode[] = [
    blockNodes(layout.title, colors.text, { bold: true }),
    // The period at a glance: its colours, the big figures, what they mean, the period before.
    <Panel key="a" y={panel.top} height={panel.bottom - panel.top} fill={colors.surface} />,
    <Colours key="colours" colours={card.colours} y={layout.coloursY} />,
    figureRow(card.figures, layout.figuresY, theme).nodes,
    blockNodes(layout.notes, colors.textMuted),
    blockNodes(layout.comparison, colors.text),
  ];

  // What shaped the period, in two columns: the most common activities and the words.
  if (columns) {
    columns.kinds.forEach((kind, c) => {
      const px = EDGE + c * (columns.panelWidth + PANEL_GAP);
      const x = px + PANEL_PAD;
      const count = kind === 'activities' ? card.activities.length : card.words.length;
      nodes.push(<Rect key={`column-${c}`} x={px} y={columns.top} width={columns.panelWidth} height={columns.height} rx={48} fill={colors.surface} />);
      nodes.push(textLines(columns.headings[c]!, columns.top + PANEL_PAD, COLUMN_LABEL, colors.textMuted, { bold: true, letterSpacing: 2, x }).nodes);
      for (let i = 0; i < Math.min(columns.rows, count); i++) {
        const ry = columns.top + PANEL_PAD + columns.headingHeight + i * COLUMN_ROW;
        nodes.push(
          kind === 'activities'
            ? activityRow(card.activities[i]!, x, ry, columns.inner, theme, `activity-${i}`)
            : wordRow(card.words[i]!, x, ry, columns.inner, theme, `word-${i}`),
        );
      }
    });
  }

  // A day with its photo, or its tile in the colour of the mood while the photo is hidden.
  if (card.day && day) {
    const { size, top } = day;
    const textX = PAD + size + 40;
    const width = PAD + INNER - textX;
    nodes.push(
      <Panel key="c" y={top} height={size + 2 * PANEL_PAD} fill={colors.surface} />,
      card.day.photo ? (
        <CardImage key="day-photo" photo={card.day.photo} id="overview-photo" x={PAD} y={top + PANEL_PAD} width={size} height={size} />
      ) : (
        <PhotoTile key="day-tile" x={PAD} y={top + PANEL_PAD} width={size} height={size} level={card.day.level} icon={card.day.moodIcon} />
      ),
    );
    const date = textLines(wrapText(card.day.date, maxChars(32, width), 3), top + PANEL_PAD, 32, colors.textMuted, { x: textX });
    nodes.push(
      date.nodes,
      <Glyph key="day-mood-icon" name={card.day.moodIcon} cx={textX + 32} cy={date.next + 56} size={64} fill={mood[card.day.level].strong} />,
      <SvgText key="day-mood" x={textX + 84} y={date.next + 76} fontSize={52} fontWeight="bold" fill={mood[card.day.level].strong}>
        {wrapText(card.day.mood, maxChars(52, width - 84), 1)[0] ?? ''}
      </SvgText>,
    );
  }

  if (moods) nodes.push(<MoodsPanel key="moods" heading={card.moodsHeading} moods={card.moods} layout={moods} />);
  return <>{nodes}</>;
}

/**
 * The days per mood (V4, AGENTS.md): with room a row per mood, its symbol, name and days and a bar
 * as long as its share of the most common one; short of room one bar split by mood with the
 * symbols and days below. Mood names and counts only, nothing private.
 */
function MoodsPanel({ heading, moods, layout }: { heading: string; moods: readonly CardMood[]; layout: NonNullable<ReturnType<typeof overviewLayout>['moods']> }) {
  const { colors, mood } = useTheme();
  const { top, height, headingHeight, kind, row } = layout;
  const y0 = top + PANEL_PAD + headingHeight;
  const most = Math.max(1, ...moods.map((m) => m.days));
  const total = moods.reduce((sum, m) => sum + m.days, 0);
  const label = textLines(wrapText(upper(heading), maxCapitals(COLUMN_LABEL, INNER, 2), 1), top + PANEL_PAD, COLUMN_LABEL, colors.textMuted, { bold: true, letterSpacing: 2 });
  if (kind === 'rows') {
    const barX = PAD + 92;
    const track = INNER - 92;
    return (
      <G>
        <Panel y={top} height={height} fill={colors.surface} />
        {label.nodes}
        {moods.map((m, i) => {
          const y = y0 + i * row;
          return (
            <G key={m.level}>
              <Circle cx={PAD + 34} cy={y + 34} r={34} fill={mood[m.level].soft} />
              <Glyph name={m.icon} cx={PAD + 34} cy={y + 34} size={42} fill={mood[m.level].strong} />
              <SvgText x={barX} y={y + 28} fontSize={32} fontWeight="bold" fill={colors.text}>
                {wrapText(m.label, maxChars(32, track - 200), 1)[0] ?? ''}
              </SvgText>
              <SvgText x={PAD + INNER} y={y + 28} fontSize={28} textAnchor="end" fill={colors.textMuted}>
                {m.count}
              </SvgText>
              <Rect x={barX} y={y + 44} width={track} height={MOOD_ROW_CONTENT - 48} rx={10} fill={colors.surfaceMuted} />
              {m.days > 0 ? <Rect x={barX} y={y + 44} width={Math.max(20, (track * m.days) / most)} height={MOOD_ROW_CONTENT - 48} rx={10} fill={mood[m.level].strong} /> : null}
            </G>
          );
        })}
      </G>
    );
  }
  const shown = moods.filter((m) => m.days > 0);
  const gap = 6;
  const width = INNER - gap * (shown.length - 1);
  let x = PAD;
  const segments = shown.map((m) => {
    const w = (width * m.days) / Math.max(total, 1);
    const segment = <Rect key={`segment-${m.level}`} x={x} y={y0} width={Math.max(w, 4)} height={MOOD_BAR} rx={Math.min(16, w / 2)} fill={mood[m.level].strong} />;
    x += w + gap;
    return segment;
  });
  const slot = INNER / Math.max(shown.length, 1);
  return (
    <G>
      <Panel y={top} height={height} fill={colors.surface} />
      {label.nodes}
      {segments}
      {shown.map((m, i) => (
        <G key={`legend-${m.level}`}>
          <Glyph name={m.icon} cx={PAD + i * slot + 26} cy={y0 + MOOD_BAR + 24 + 28} size={44} fill={mood[m.level].strong} />
          <SvgText x={PAD + i * slot + 60} y={y0 + MOOD_BAR + 24 + 40} fontSize={30} fontWeight="bold" fill={colors.text}>
            {String(m.days)}
          </SvgText>
        </G>
      ))}
    </G>
  );
}

function ClosingBody({ card }: { card: Extract<StoryCardModel, { kind: 'closing' }> }) {
  const theme = useTheme();
  const { colors } = theme;
  const title = header(card.title, false, colors);
  const heading = textLines(wrapText(card.heading, maxChars(96), 3), title.next + 160, 96, colors.text, { bold: true });
  const detail = textLines([card.detail], heading.next + 24, 44, colors.textMuted);
  const top = detail.next + 80;
  const coloursY = top + PANEL_PAD;
  const figures = figureRow(card.figures, coloursY + coloursHeight(card.colours) + 48, theme);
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
  const figureHeight = period.figures.length ? figureRow(period.figures, 0, theme).next : 0;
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
            {option.figures ? figureRow(period.figures, figuresY, theme).nodes : null}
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
    const figures = figureRow(card.figures, y, theme);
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
