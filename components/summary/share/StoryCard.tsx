import { forwardRef, type ReactNode } from 'react';
import Svg, { Circle, ClipPath, Defs, G, Image, Rect, Text as SvgText, TSpan } from 'react-native-svg';

import { LogoFooter } from '@/components/ui/Logo';
import type { MoodLevel } from '@/db/schema';
import { upper } from '@/lib/i18n/language';
import type { PixelMonth } from '@/lib/insights/pixels';
import type { CardColours, CardPhoto, LegendItem, StoryCardModel } from '@/lib/summary/share';
import { useTheme } from '@/lib/theme';

/** A story is 1080 by 1920 pixels; the card is drawn in exactly these units and scaled as a whole on screen. */
export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1920;

const PAD = 96;
const INNER = CARD_WIDTH - 2 * PAD;
const FOOTER_LOGO = 56;
const FOOTER_Y = CARD_HEIGHT - PAD - FOOTER_LOGO;
/** Nothing of the body reaches below this line, so the footer always stands free. */
export const CONTENT_BOTTOM = FOOTER_Y - 60;
/** Rows of activity pills on the card of a day; what does not fit is counted in a last "+N" pill. */
const PILL_ROWS = 3;
const PILL_HEIGHT = 64;
const PILL_ROW = 84;
/** Height of the "+N" line that counts the lines of a section card left out. */
const MORE_HEIGHT = 60;
/** Room kept for the note below a photo: three lines and the gap above them. */
const NOTE_ROOM = 56 + 3 * 52;
/** Average width of a character as a share of the font size, to break lines without measuring. */
const CHAR = 0.54;

function maxChars(fontSize: number, width = INNER): number {
  return Math.floor(width / (fontSize * CHAR));
}

interface Props {
  card: StoryCardModel;
  /** Size on screen; the picture keeps its own units through the view box. */
  width: number;
  height: number;
}

/**
 * One story card as SVG, rendered to a PNG with `toDataURL` like the year in pixels. Colours come
 * from the theme, so a card looks like the app in light and in dark. Only what the model holds is
 * drawn: text and photos are in it only when their switch is on.
 */
export const StoryCard = forwardRef<Svg, Props>(function StoryCard({ card, width, height }, ref) {
  const { colors } = useTheme();
  return (
    <Svg ref={ref} width={width} height={height} viewBox={`0 0 ${CARD_WIDTH} ${CARD_HEIGHT}`}>
      <Rect x={0} y={0} width={CARD_WIDTH} height={CARD_HEIGHT} fill={colors.background} />
      <Rect x={PAD / 2} y={PAD / 2} width={CARD_WIDTH - PAD} height={CARD_HEIGHT - PAD} rx={48} fill={colors.surface} />
      <SvgText x={PAD} y={PAD + 100} fontSize={34} fontWeight="bold" letterSpacing={4} fill={colors.accent}>
        {upper(card.eyebrow)}
      </SvgText>
      <Body card={card} />
      <LogoFooter x={PAD} y={FOOTER_Y} size={FOOTER_LOGO} fontSize={34} gap={20} lift={12} />
    </Svg>
  );
});

function Body({ card }: { card: StoryCardModel }) {
  switch (card.kind) {
    case 'title':
      return <TitleBody card={card} />;
    case 'closing':
      return <ClosingBody card={card} />;
    case 'band':
      return <BandBody card={card} />;
    case 'pixels':
      return <PixelsBody card={card} />;
    case 'day':
      return <DayBody card={card} />;
    case 'section':
      return <SectionBody card={card} />;
  }
}

/** Lines of text from `y` on; returns the elements and where the next thing may start. */
function textLines(lines: string[], y: number, fontSize: number, fill: string, bold = false): { nodes: ReactNode; next: number } {
  const lineHeight = Math.round(fontSize * 1.3);
  return {
    nodes: lines.map((line, i) => (
      <SvgText key={`${y}-${i}`} x={PAD} y={y + fontSize + i * lineHeight} fontSize={fontSize} fontWeight={bold ? 'bold' : 'normal'} fill={fill}>
        {line}
      </SvgText>
    )),
    next: y + lines.length * lineHeight,
  };
}

/** The period title below the eyebrow, shared by every card but the title card. */
function SmallTitle({ title }: { title: string }) {
  const { colors } = useTheme();
  return textLines(wrapText(title, maxChars(56), 1), PAD + 130, 56, colors.text, true).nodes;
}

function moodFill(level: MoodLevel | null, mood: ReturnType<typeof useTheme>['mood'], empty: string): string {
  return level ? mood[level].strong : empty;
}

/** One row of squares for a month, or the year in pixels with a row per month. */
function Colours({ colours, y }: { colours: CardColours; y: number }) {
  const { colors, mood } = useTheme();
  if (colours.kind === 'band') {
    const n = Math.max(colours.levels.length, 1);
    const cell = INNER / n;
    return colours.levels.map((level, i) => (
      <Rect key={i} x={PAD + i * cell} y={y} width={cell - 4} height={140} rx={6} fill={moodFill(level, mood, colors.surfaceMuted)} />
    ));
  }
  const cell = INNER / 31;
  return colours.months.flatMap((month, row) =>
    month.levels.map((level, col) => (
      <Rect key={`${row}-${col}`} x={PAD + col * cell} y={y + row * cell} width={cell - 3} height={cell - 3} rx={4} fill={moodFill(level, mood, colors.surfaceMuted)} />
    )),
  );
}

function TitleBody({ card }: { card: Extract<StoryCardModel, { kind: 'title' }> }) {
  const { colors } = useTheme();
  const title = textLines(wrapText(card.title, maxChars(104), 2), PAD + 150, 104, colors.text, true);
  const statY = title.next + 120;
  const column = INNER / Math.max(card.stats.length, 1);
  return (
    <>
      {title.nodes}
      {card.stats.map((stat, i) => (
        <G key={stat.label}>
          <SvgText x={PAD + i * column} y={statY + 110} fontSize={120} fontWeight="bold" fill={colors.accent}>
            {stat.value}
          </SvgText>
          {wrapText(stat.label, maxChars(36, column - 24), 2).map((line, j) => (
            <SvgText key={j} x={PAD + i * column} y={statY + 170 + j * 46} fontSize={36} fill={colors.textMuted}>
              {line}
            </SvgText>
          ))}
        </G>
      ))}
      <Colours colours={card.colours} y={statY + 330} />
    </>
  );
}

function ClosingBody({ card }: { card: Extract<StoryCardModel, { kind: 'closing' }> }) {
  const { colors } = useTheme();
  const heading = textLines(wrapText(card.heading, maxChars(96), 3), 560, 96, colors.text, true);
  const detail = textLines([card.detail], heading.next + 24, 44, colors.textMuted);
  return (
    <>
      <SmallTitle title={card.title} />
      {heading.nodes}
      {detail.nodes}
      <Colours colours={card.colours} y={detail.next + 100} />
    </>
  );
}

function Legend({ items, y, columns }: { items: LegendItem[]; y: number; columns: number }) {
  const { colors, mood } = useTheme();
  const width = INNER / columns;
  const row = 64;
  return items.map((item, i) => {
    const x = PAD + (i % columns) * width;
    const top = y + Math.floor(i / columns) * row;
    return (
      <G key={item.level}>
        <Rect x={x} y={top} width={36} height={36} rx={8} fill={mood[item.level].strong} />
        <SvgText x={x + 56} y={top + 30} fontSize={34} fill={colors.text}>
          <TSpan fontWeight="bold">{item.label}</TSpan>
          <TSpan fill={colors.textMuted}>{`  ${item.days}`}</TSpan>
        </SvgText>
      </G>
    );
  });
}

function headingLines(text: string, y: number, fill: string): { nodes: ReactNode; next: number } {
  return textLines(wrapText(text, maxChars(60), 2), y, 60, fill, true);
}

function BandBody({ card }: { card: Extract<StoryCardModel, { kind: 'band' }> }) {
  const { colors, mood } = useTheme();
  const heading = headingLines(card.heading, 400, colors.text);
  const gap = 16;
  const cell = (INNER - 6 * gap) / 7;
  const top = heading.next + 60;
  const rows = Math.ceil(card.levels.length / 7);
  return (
    <>
      <SmallTitle title={card.title} />
      {heading.nodes}
      {card.levels.map((level, i) => (
        <Rect
          key={i}
          x={PAD + (i % 7) * (cell + gap)}
          y={top + Math.floor(i / 7) * (cell + gap)}
          width={cell}
          height={cell}
          rx={20}
          fill={moodFill(level, mood, colors.surfaceMuted)}
        />
      ))}
      <Legend items={card.legend} y={top + rows * (cell + gap) + 60} columns={1} />
    </>
  );
}

function PixelsBody({ card }: { card: Extract<StoryCardModel, { kind: 'pixels' }> }) {
  const { colors, mood } = useTheme();
  const gap = 8;
  const width = (INNER - 11 * gap) / 12;
  const height = 28;
  const top = 470;
  return (
    <>
      <SmallTitle title={card.title} />
      <SvgText x={PAD} y={400} fontSize={48} fontWeight="bold" fill={colors.text}>
        {card.heading}
      </SvgText>
      {card.monthLabels.map((label, col) => (
        <SvgText key={col} x={PAD + col * (width + gap) + width / 2} y={top - 14} fontSize={24} fill={colors.textMuted} textAnchor="middle">
          {label}
        </SvgText>
      ))}
      {card.months.flatMap((month: PixelMonth, col) =>
        month.levels.map((level, row) => (
          <Rect
            key={`${col}-${row}`}
            x={PAD + col * (width + gap)}
            y={top + row * (height + 4)}
            width={width}
            height={height}
            rx={6}
            fill={moodFill(level, mood, colors.surfaceMuted)}
          />
        )),
      )}
      <Legend items={card.legend} y={top + 31 * (height + 4) + 40} columns={2} />
    </>
  );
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

interface Pill {
  x: number;
  y: number;
  width: number;
  label: string;
}

function pillWidth(label: string): number {
  return Math.round(label.length * 34 * CHAR + 56);
}

/**
 * Activities as pills from `top` on, wrapped like words, in at most `PILL_ROWS` rows. Whatever does
 * not fit is counted in a last pill "+N".
 */
function pillLayout(activities: readonly string[], top: number): Pill[] {
  const pills: Pill[] = [];
  let x = PAD;
  let y = top;
  let row = 0;
  for (const activity of activities) {
    const label = activity.length > 28 ? `${activity.slice(0, 27)}…` : activity;
    const width = pillWidth(label);
    if (x + width > PAD + INNER && x > PAD) {
      if (row + 1 >= PILL_ROWS) break;
      row += 1;
      x = PAD;
      y += PILL_ROW;
    }
    pills.push({ x, y, width, label });
    x += width + 16;
  }
  let rest = activities.length - pills.length;
  if (rest === 0) return pills;
  // Make room for "+N" on the last row, giving up pills from its end if need be.
  const fits = () => {
    const last = pills[pills.length - 1];
    return !last || last.x + last.width + 16 + pillWidth(`+${rest}`) <= PAD + INNER;
  };
  while (!fits()) {
    pills.pop();
    rest += 1;
  }
  const last = pills[pills.length - 1];
  pills.push({ x: last ? last.x + last.width + 16 : PAD, y: last ? last.y : top, width: pillWidth(`+${rest}`), label: `+${rest}` });
  return pills;
}

function DayBody({ card }: { card: Extract<StoryCardModel, { kind: 'day' }> }) {
  const { colors, mood } = useTheme();
  const date = textLines([card.date], 330, 44, colors.textMuted);
  const moodY = date.next + 60;
  // Hidden activities as grey pills of a few fixed widths, so not even the length of a name shows.
  const pills = pillLayout(card.activities ?? Array.from({ length: card.hiddenActivities }, (_, i) => ' '.repeat(6 + ((i * 5) % 7))), moodY + 200);
  let next = pills.length ? pills[pills.length - 1]!.y + PILL_HEIGHT + 64 : moodY + 200;
  // The photo takes what is left above the footer, less the room the note needs below it.
  const photoHeight = Math.min(card.note ? 620 : 860, CONTENT_BOTTOM - next - (card.note ? NOTE_ROOM : 0));
  const photo = card.photo ? { y: next, height: photoHeight } : null;
  if (photo) next += photoHeight + 56;
  const noteLines = card.note ? wrapText(card.note, maxChars(40), Math.max(1, Math.floor((CONTENT_BOTTOM - next) / 52))) : [];
  const note = textLines(noteLines, next, 40, colors.text);
  return (
    <>
      <SmallTitle title={card.title} />
      {date.nodes}
      <Circle cx={PAD + 64} cy={moodY + 64} r={64} fill={mood[card.level].soft} />
      <Circle cx={PAD + 64} cy={moodY + 64} r={36} fill={mood[card.level].strong} />
      <SvgText x={PAD + 168} y={moodY + 92} fontSize={80} fontWeight="bold" fill={mood[card.level].strong}>
        {wrapText(card.mood, maxChars(80, INNER - 168), 1)[0] ?? ''}
      </SvgText>
      {pills.map((pill, i) => (
        <G key={i}>
          <Rect x={pill.x} y={pill.y} width={pill.width} height={PILL_HEIGHT} rx={32} fill={colors.surfaceMuted} />
          {pill.label.trim() ? (
            <SvgText x={pill.x + 28} y={pill.y + 44} fontSize={34} fill={colors.text}>
              {pill.label}
            </SvgText>
          ) : null}
        </G>
      ))}
      {card.photo && photo ? <CardImage photo={card.photo} id="day-photo" x={PAD} y={photo.y} width={INNER} height={photo.height} /> : null}
      {note.nodes}
    </>
  );
}

function SectionBody({ card }: { card: Extract<StoryCardModel, { kind: 'section' }> }) {
  const { colors } = useTheme();
  const heading = headingLines(card.heading, 400, colors.text);
  let y = heading.next + 70;
  const nodes: ReactNode[] = [];
  const lines = card.lines.map((line) => ({
    title: line.title ? wrapText(line.title, maxChars(52), 3) : [],
    detail: line.detail ? wrapText(line.detail, maxChars(38), 3) : [],
  }));
  const height = (line: (typeof lines)[number]) => (line.title.length ? line.title.length * 68 + 8 : 0) + line.detail.length * 49 + 56;
  for (const [i, line] of lines.entries()) {
    // Lines that would reach the footer are counted in a last "+N" instead.
    const room = i === lines.length - 1 ? CONTENT_BOTTOM : CONTENT_BOTTOM - MORE_HEIGHT;
    if (y + height(line) - 56 > room) {
      nodes.push(textLines([`+${lines.length - i}`], y, 38, colors.textMuted, true).nodes);
      y += MORE_HEIGHT;
      break;
    }
    if (line.title.length) {
      const title = textLines(line.title, y, 52, colors.text, true);
      nodes.push(title.nodes);
      y = title.next + 8;
    }
    if (line.detail.length) {
      const detail = textLines(line.detail, y, 38, colors.textMuted);
      nodes.push(detail.nodes);
      y = detail.next;
    }
    y += 56;
  }
  // Words from the notes, or grey placeholders of the same count while they are hidden.
  const words = card.words ?? Array.from({ length: card.hiddenWords }, (_, i) => ' '.repeat(5 + ((i * 3) % 5)));
  let x = PAD;
  words.forEach((word, i) => {
    const width = Math.round(word.length * 52 * CHAR + 72);
    if (x + width > PAD + INNER && x > PAD) {
      x = PAD;
      y += 112;
    }
    nodes.push(
      <G key={`word-${i}`}>
        <Rect x={x} y={y} width={width} height={88} rx={44} fill={card.words ? colors.accentSoft : colors.surfaceMuted} />
        {card.words ? (
          <SvgText x={x + 36} y={y + 62} fontSize={52} fontWeight="bold" fill={colors.accent}>
            {word}
          </SvgText>
        ) : null}
      </G>,
    );
    x += width + 20;
  });
  if (words.length) y += 160;
  // Photos in a grid of two, or grey squares while they are hidden.
  const tiles = card.photos.length || card.hiddenPhotos;
  const gap = 24;
  const size = (INNER - gap) / 2;
  for (let i = 0; i < tiles; i++) {
    const tx = PAD + (i % 2) * (size + gap);
    const ty = y + Math.floor(i / 2) * (size + gap);
    const photo = card.photos[i];
    nodes.push(
      photo ? (
        <CardImage key={`photo-${i}`} photo={photo} id={`grid-photo-${i}`} x={tx} y={ty} width={size} height={size} />
      ) : (
        <Rect key={`photo-${i}`} x={tx} y={ty} width={size} height={size} rx={32} fill={colors.surfaceMuted} />
      ),
    );
  }
  return (
    <>
      <SmallTitle title={card.title} />
      {heading.nodes}
      {nodes}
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
