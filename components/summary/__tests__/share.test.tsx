import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { processColor, TurboModuleRegistry } from 'react-native';

import { activityNames } from '@/components/insights/names';
import i18n from '@/lib/i18n';
import type { Activity, ActivityGroup, Mood, MoodLevel, Scale } from '@/db/schema';
import { buildCatalog, type Catalog } from '@/lib/catalog/catalog';
import { addDaysToDateString, type DateString } from '@/lib/dates';
import { buildSummary, durationCardLines, parseSummaryKey, type MonthSummary, type Summary, type SummaryEntry, type SummarySource, type YearSummary } from '@/lib/summary';
import { iconGlyph } from '@/lib/icons/glyph';
import { cardPrivacy, overviewDayChoices, overviewDays, storyCard, type CardFigure, type CardPhoto, type Reveal, type ShareTarget, type StoryCardModel } from '@/lib/summary/share';
import { overviewLayout } from '@/lib/summary/cardLayout';
import { palettes, ThemeContext } from '@/lib/theme';

import { groundStops } from '../MoodGround';
import { SummaryDayCard } from '../SummaryDayCard';
import { ClosingCard, SummaryBlock, type SectionContext } from '../sections';
import { ShareButton } from '../share';
import { CARD_HEIGHT, CARD_WIDTH, CONTENT_BOTTOM, EDGE, StoryCard, wrapText } from '../share/StoryCard';
import { SummaryShareProvider } from '../share/SummaryShareProvider';

jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => () => null);
jest.mock('@/db/client', () => ({ getDb: () => null, DATABASE_NAME: 'test.db' }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/components/photo/Photo', () => ({ Photo: () => null }));
jest.mock('@/lib/export/files', () => ({
  shareBase64: jest.fn(async () => undefined),
  saveBase64ToPickedDirectory: jest.fn(async () => true),
  exportErrorMessage: (error: unknown) => String(error),
}));
// The photo stands in for the scaled JPEG; the test looks for it in every card.
// The end of a year asks the diary whether it may offer to write a letter; there is none here.
jest.mock('@/lib/capsules/useCapsules', () => ({ useOffersCapsule: () => false }));
jest.mock('../share/photo', () => ({ loadSharePhoto: jest.fn(async () => ({ base64: 'U0VDUkVUUEhPVE8=', width: 1080, height: 720 })) }));

const SECRET_PHOTO = 'U0VDUkVUUEhPVE8=';
/** Everything private in the diary below: note words, titles, activity and scale names and photo files. */
const PRIVATE = ['Meeresrauschen', 'Geheimnis', 'Geheime Sache', 'Kein Kaffee', 'Spazieren', 'Geheimtraining', '.jpg', SECRET_PHOTO, 'data:image'];
const OFF: Reveal = { text: false, photo: false, activities: false };
const ON: Reveal = { text: true, photo: true, activities: true };

const loadSharePhoto = () => jest.requireMock('../share/photo').loadSharePhoto as jest.Mock;
const files = () => jest.requireMock('@/lib/export/files') as { shareBase64: jest.Mock };

const stamp = { created_at: '', updated_at: '' };
/** A duration scale with a private name, so the card of its section has something to hide. */
const TRAINING = { id: 9, name: 'Geheimtraining', min: 0, max: 0, kind: 'duration', unit: '', decimals: 0, sort_order: 0, archived: false, describes_mood: false, carry_over: false, ...stamp } as Scale;
function catalog(): Catalog {
  const moods = ([5, 4, 3, 2, 1] as const).map(
    (level, index): Mood => ({ id: index + 1, label: ['Super', 'Gut', 'Ok', 'Mies', 'Lausig'][index]!, level, icon: 'x', sort_order: index, archived: false, ...stamp }) as Mood,
  );
  const groups = [{ id: 1, name: 'Draußen', sort_order: 0, archived: false, describes_mood: false, ...stamp } as ActivityGroup];
  const activities = [{ id: 7, group_id: 1, name: 'Spazieren', icon: 'walk', sort_order: 0, archived: false, ...stamp } as Activity];
  return buildCatalog({ moods, groups, activities, scales: [TRAINING] });
}

let nextId = 1;
/** One entry a day from `start`; notes, photos and an activity on many days, a few days far out. */
function entries(start: string, count: number): SummaryEntry[] {
  return Array.from({ length: count }, (_, i) => {
    const date = addDaysToDateString(start as DateString, i);
    const day = Number(date.slice(8, 10));
    return {
      id: nextId++,
      date,
      time: '20:00',
      level: day === 8 ? 5 : day === 21 ? 1 : 3 + (i % 2),
      activity_ids: i % 2 ? [7] : [],
      note_title: null,
      note: day % 3 === 0 || day === 8 ? 'Meeresrauschen und ein Geheimnis am Abend' : null,
      photos: day % 5 === 0 || day === 8 ? [`p${i}.jpg`] : [],
      scales: i % 4 === 0 ? [{ scale_id: TRAINING.id, value: 45 + (i % 3) * 30 }] : [],
    };
  });
}

function source(patch: Partial<SummarySource> = {}): SummarySource {
  return {
    entries: entries('2026-01-01', 334),
    turningPoints: [{ id: 3, date: '2026-11-12', title: 'Geheime Sache' }],
    experiments: [{ id: 4, title: 'Kein Kaffee', start_date: '2026-11-02', end_date: '2026-11-16' }],
    health: null,
    scales: [TRAINING],
    moodActivityIds: new Set(),
    hiddenDays: new Set(),
    streaksEnabled: true,
    today: '2026-12-22' as DateString,
    ...patch,
  };
}

const month = (s = source()) => buildSummary(s, parseSummaryKey('2026-11')!) as MonthSummary;
const year = (s = source()) => buildSummary(s, parseSummaryKey('2026')!) as YearSummary;

/** Every button a summary offers: each section drawn as a block, each day of the timeline and the end. */
function targets(summary: Summary): ShareTarget[] {
  const sections = summary.sections.filter((s) => s !== 'timeline' && s !== 'chapters' && s !== 'closing');
  return [
    ...sections.map((section): ShareTarget => ({ kind: 'section', section: section as Exclude<typeof section, 'timeline' | 'chapters' | 'closing'> })),
    ...summary.timeline.map((day): ShareTarget => ({ kind: 'day', day })),
    { kind: 'closing' },
  ];
}

const t = i18n.t.bind(i18n);
const today = '2026-12-22' as DateString;
const loaded = (summary: Summary, target: ShareTarget) => new Map<string, CardPhoto>(cardPrivacy(target, summary, { t, catalog: catalog(), today }).photos.map((file) => [file, { base64: SECRET_PHOTO, width: 1080, height: 720 }]));

async function drawn(summary: Summary, target: ShareTarget, reveal: Reveal): Promise<string> {
  const card = storyCard(target, summary, { t, catalog: catalog(), today }, reveal, loaded(summary, target));
  await render(<StoryCard card={card} width={CARD_WIDTH / 4} height={CARD_HEIGHT / 4} />);
  const tree = JSON.stringify(screen.toJSON());
  await screen.unmount();
  return `${JSON.stringify(card)}\n${tree}`;
}

const SCHEMES = ['light', 'dark'] as const;

/** Draws a card in a scheme; returns its model and the rendered tree as one text to search. */
async function drawnIn(scheme: (typeof SCHEMES)[number], summary: Summary, target: ShareTarget, reveal: Reveal): Promise<string> {
  const card = storyCard(target, summary, { t, catalog: catalog(), today }, reveal, loaded(summary, target));
  await render(
    <ThemeContext value={palettes[scheme]}>
      <StoryCard card={card} width={CARD_WIDTH / 4} height={CARD_HEIGHT / 4} />
    </ThemeContext>,
  );
  const tree = JSON.stringify(screen.toJSON());
  await screen.unmount();
  return `${JSON.stringify(card)}\n${tree}`;
}

const nameOf = (target: ShareTarget) => (target.kind === 'section' ? target.section : target.kind);

/** WCAG contrast of two opaque colours. */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, b2] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b2!;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

/** A colour part of the way from `a` to `b`, as the background gradient runs. */
function mix(a: string, b: string, share: number): string {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(channel(a, i) * (1 - share) + channel(b, i) * share).toString(16).padStart(2, '0')).join('')}`;
}

describe('the story cards', () => {
  it('has a diary with something private in every place a card could show it', () => {
    const m = month();
    expect(m.sections).toEqual(['overview', 'shaped', 'durations', 'timeline', 'photos', 'milestones']);
    expect(m.words.map((w) => w.word)).toContain('Meeresrauschen');
    expect(m.timeline.some((day) => day.note && day.photo)).toBe(true);
    const y = year();
    expect(y.sections).toEqual(expect.arrayContaining(['overview', 'shaped', 'durations', 'chapters', 'milestones', 'phases', 'closing']));
    expect(y.words.map((w) => w.word)).toContain('Meeresrauschen');
  });

  describe.each(SCHEMES)('in the %s scheme', (scheme) => {
    it.each([
      ['month', month],
      ['year', year],
    ])('puts no note text, word, title, activity or photo on any card of a %s without the switches', async (_, build) => {
      const summary = build();
      const all = targets(summary);
      expect(all.length).toBeGreaterThan(5);
      expect(all.map(nameOf)).toEqual(expect.arrayContaining(['overview', 'shaped', 'durations', 'milestones', 'day', 'closing']));
      for (const target of all) {
        const out = await drawnIn(scheme, summary, target, OFF);
        for (const secret of PRIVATE) expect({ target: nameOf(target), has: out.includes(secret) ? secret : null }).toEqual({ target: nameOf(target), has: null });
      }
    });

    it.each([
      ['month', month],
      ['year', year],
    ])('keeps every card of a %s clear of the footer, with every switch off and on', async (_, build) => {
      const summary = build();
      for (const target of targets(summary)) {
        for (const reveal of [OFF, ON]) {
          const out = await extent(storyCard(target, summary, { t, catalog: catalog(), today }, reveal, loaded(summary, target)), scheme);
          expect({ target: nameOf(target), bottom: out.bottom <= CONTENT_BOTTOM, right: out.right <= CARD_WIDTH - EDGE }).toEqual({ target: nameOf(target), bottom: true, right: true });
        }
      }
    });
  });

  it('shows only what its own switch is on for: note, photo or activities', async () => {
    const summary = month();
    const day = summary.timeline.find((d) => d.note && d.photo && d.activityIds.length)!;
    const target: ShareTarget = { kind: 'day', day };
    const text = await drawn(summary, target, { ...OFF, text: true });
    expect(text).toContain('Meeresrauschen');
    expect(text).not.toContain(SECRET_PHOTO);
    expect(text).not.toContain('data:image');
    expect(text).not.toContain('Spazieren');
    const photo = await drawn(summary, target, { ...OFF, photo: true });
    expect(photo).toContain(`data:image/jpeg;base64,${SECRET_PHOTO}`);
    expect(photo).not.toContain('Meeresrauschen');
    expect(photo).not.toContain('Spazieren');
    const activities = await drawn(summary, target, { ...OFF, activities: true });
    expect(activities).toContain('Spazieren');
    expect(activities).not.toContain('Meeresrauschen');
    expect(activities).not.toContain('data:image');
  });

  it('shows only what its own switch is on for on the overview: words, photo or activities', async () => {
    const summary = month();
    const target: ShareTarget = { kind: 'section', section: 'overview' };
    const words = await drawn(summary, target, { ...OFF, text: true });
    expect(words).toContain('Meeresrauschen');
    expect(words).not.toContain('Spazieren');
    expect(words).not.toContain('data:image');
    const photo = await drawn(summary, target, { ...OFF, photo: true });
    expect(photo).toContain(`data:image/jpeg;base64,${SECRET_PHOTO}`);
    expect(photo).not.toContain('Meeresrauschen');
    const activities = await drawn(summary, target, { ...OFF, activities: true });
    expect(activities).toContain('Spazieren');
    expect(activities).not.toContain('Meeresrauschen');
    expect(activities).not.toContain('data:image');
  });

  it('names no activity without "Aktivitäten zeigen" (E14) but shows its symbol (V4), on the day and on the card of what shaped the month', () => {
    const context = { t, catalog: catalog(), today };
    const m = month();
    const day = m.timeline.find((d) => d.activityIds.length)!;
    expect(storyCard({ kind: 'day', day }, m, context, OFF)).toMatchObject({ activities: [{ icon: 'walk', title: null }] });
    expect(storyCard({ kind: 'day', day }, m, context, { ...OFF, activities: true })).toMatchObject({ activities: [{ icon: 'walk', title: 'Spazieren' }] });
    expect(m.topActivities).not.toEqual([]);
    const hidden = storyCard({ kind: 'section', section: 'shaped' }, m, context, OFF);
    expect(hidden).toMatchObject({ heading: 'Was deinen Monat geprägt hat', lines: expect.arrayContaining([expect.objectContaining({ icon: 'walk', title: null })]) });
    expect(JSON.stringify(hidden)).not.toContain('Spazieren');
    const shown = JSON.stringify(storyCard({ kind: 'section', section: 'shaped' }, m, context, { ...OFF, activities: true }));
    expect(shown).toContain('Spazieren');
    expect(shown).not.toContain('Meeresrauschen');
  });

  it('keeps the overview full with every switch off (V4): symbols, figures, days per word and a tile for the photo', async () => {
    const m = month();
    const card = storyCard({ kind: 'section', section: 'overview' }, m, { t, catalog: catalog(), today }, OFF, loaded(m, { kind: 'section', section: 'overview' }));
    if (card.kind !== 'overview') throw new Error('not the overview');
    // Never the mean alone (AGENTS.md): the days above and below stand right next to it.
    expect(card.figures.map((figure) => figure.key)).toEqual(['mean', 'above', 'below', 'days']);
    expect(card.facts).toMatch(/Einträge · \d+ Fotos/);
    expect(card.hint).toBe('Darüber und darunter: Tage außerhalb deines üblichen Bereichs');
    expect(card.comparison[0]).toMatch(/^Im Schnitt .* Oktober$/);
    expect(card.comparison[1]).toMatch(/darüber, \d+ darunter, im Oktober/);
    expect(card.activities).toEqual([{ icon: 'walk', title: null, detail: expect.stringMatching(/^\d+ Tage$/) }]);
    expect(card.words.length).toBeGreaterThan(0);
    for (const word of card.words) expect(word).toEqual({ word: null, days: expect.stringMatching(/^\d+ Tage?$/) });
    expect(card.day).toMatchObject({ level: expect.any(Number), mood: expect.any(String), photo: null });
    const out = await drawn(m, { kind: 'section', section: 'overview' }, OFF);
    expect(out).toContain(iconGlyph('walk'));
    expect(out).toContain(card.figures[0]!.value);
    expect(out).toContain(card.words[0]!.days);
    expect(out).not.toContain('data:image');
  });

  it('shows what is switched on: the note and photo of a day, the photos, the words and the titles', async () => {
    const on = ON;
    const m = month();
    expect(await drawn(m, { kind: 'section', section: 'photos' }, on)).toContain(SECRET_PHOTO);
    expect(await drawn(m, { kind: 'section', section: 'overview' }, on)).toContain(SECRET_PHOTO);
    expect(await drawn(m, { kind: 'section', section: 'overview' }, on)).toContain(m.words[0]!.word);
    expect(await drawn(m, { kind: 'section', section: 'shaped' }, on)).toContain(m.words[0]!.word);
    expect(await drawn(m, { kind: 'section', section: 'milestones' }, on)).toContain('Geheime Sache');
    expect(await drawn(year(), { kind: 'section', section: 'shaped' }, on)).toContain('Meeresrauschen');
  });

  it('offers a switch only where something is behind it', () => {
    const context = { t, catalog: catalog(), today };
    const m = month();
    const overview = cardPrivacy({ kind: 'section', section: 'overview' }, m, context);
    expect(overview).toEqual({ text: 'words', photos: [expect.stringMatching(/\.jpg$/)], activities: true });
    expect(cardPrivacy({ kind: 'closing' }, m, context)).toEqual({ text: null, photos: [], activities: false });
    expect(cardPrivacy({ kind: 'section', section: 'shaped' }, m, context)).toEqual({ text: 'words', photos: [], activities: true });
    expect(cardPrivacy({ kind: 'section', section: 'milestones' }, m, context).text).toBe('titles');
    expect(cardPrivacy({ kind: 'section', section: 'photos' }, m, context).photos).toHaveLength(4);
    const plain = m.timeline.find((d) => !d.note && !d.photo && !d.activityIds.length);
    if (plain) expect(cardPrivacy({ kind: 'day', day: plain }, m, context)).toEqual({ text: null, photos: [], activities: false });
    // A month without words, activities or photos offers no switch on the overview.
    const bare = month(source({ entries: entries('2026-01-01', 334).map((entry) => ({ ...entry, note: null, photos: [], activity_ids: [] })) }));
    expect(cardPrivacy({ kind: 'section', section: 'overview' }, bare, context)).toEqual({ text: null, photos: [], activities: false });
  });

  it('offers only days the overview has room for and never loses the day to a pick it cannot show', () => {
    const summary = month();
    const context = { t, catalog: catalog(), today };
    const choices = overviewDayChoices(summary, context);
    for (const day of choices) {
      const card = storyCard({ kind: 'section', section: 'overview' }, summary, { ...context, overviewDate: day.date });
      expect(card.kind === 'overview' && card.day).toBeTruthy();
    }
    // A day the card has no room for, picked anyway, falls back to the best one that fits.
    const left = overviewDays(summary).find((day) => !choices.includes(day));
    if (left) {
      const card = storyCard({ kind: 'section', section: 'overview' }, summary, { ...context, overviewDate: left.date });
      expect(card.kind === 'overview' && card.day).toBeTruthy();
    }
  });

  it('puts the best day on the overview, with or without photo, and takes another one when picked', () => {
    const context = { t, catalog: catalog(), today };
    const m = month();
    const days = overviewDays(m);
    expect(days.length).toBeGreaterThan(1);
    // Best first: never a lower mood before a higher one, so a "Super" day without a photo comes first.
    for (let i = 1; i < days.length; i++) expect(days[i]!.level).toBeLessThanOrEqual(days[i - 1]!.level);
    const best = storyCard({ kind: 'section', section: 'overview' }, m, context);
    const bestDay = days[0]!;
    expect(best).toMatchObject({ kind: 'overview', day: { level: bestDay.level } });
    expect(cardPrivacy({ kind: 'section', section: 'overview' }, m, context).photos).toEqual(bestDay.photo ? [bestDay.photo.file] : []);
    const other = days.find((day) => day.photo && day.date !== bestDay.date)!;
    const picked = { ...context, overviewDate: other.date };
    expect(storyCard({ kind: 'section', section: 'overview' }, m, picked)).toMatchObject({ day: { level: other.level } });
    expect(cardPrivacy({ kind: 'section', section: 'overview' }, m, picked).photos).toEqual([other.photo!.file]);
  });

  it('has the kinds of card: the overview with the colours of the month or the year, a section, a day and the end', () => {
    const context = { t, catalog: catalog(), today };
    const m = month();
    const y = year();
    expect(storyCard({ kind: 'section', section: 'overview' }, m, context)).toMatchObject({ kind: 'overview', title: 'Dein November', colours: { kind: 'band' }, season: 'herbst' });
    expect(storyCard({ kind: 'section', section: 'overview' }, y, context)).toMatchObject({ kind: 'overview', title: 'Dein 2026 bisher', colours: { kind: 'pixels' }, season: null });
    expect(storyCard({ kind: 'section', section: 'shaped' }, y, context)).toMatchObject({ kind: 'section', heading: 'Was dein Jahr geprägt hat', period: { colours: { kind: 'pixels' } } });
    const day = m.timeline[0]!;
    expect(storyCard({ kind: 'day', day }, m, context)).toMatchObject({ kind: 'day', mood: expect.any(String), tones: [day.level], period: { marked: { row: 0, col: Number(day.date.slice(8)) - 1 } } });
    expect(storyCard({ kind: 'day', day }, y, context)).toMatchObject({ period: { marked: { row: Number(day.date.slice(5, 7)) - 1, col: Number(day.date.slice(8)) - 1 } } });
    expect(storyCard({ kind: 'closing' }, y, context)).toMatchObject({ kind: 'closing', heading: 'Das war dein 2026 bis heute', figures: expect.arrayContaining([expect.objectContaining({ key: 'mean' })]) });
  });

  it('runs the background through the two most common moods of the period', () => {
    const context = { t, catalog: catalog(), today };
    const m = month();
    const counts = new Map<number, number>();
    for (const day of m.band) if (day.level) counts.set(day.level, (counts.get(day.level) ?? 0) + 1);
    const expected = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]).slice(0, 2).map(([level]) => level);
    expect(storyCard({ kind: 'closing' }, m, context).tones).toEqual(expected);
  });

  it.each(SCHEMES)('keeps text on the background of the %s scheme at 4.5:1 or more, on the cards and on the screen (V5)', (scheme) => {
    const theme = palettes[scheme];
    const levels = [1, 2, 3, 4, 5] as const;
    // Every way the shared background can run: no moods (the glow), one mood, or any two; each step between its stops.
    const ways: MoodLevel[][] = [[], ...levels.map((a) => [a]), ...levels.flatMap((a) => levels.map((b) => [a, b]))];
    const grounds: string[] = [];
    for (const tones of ways) {
      const stops = groundStops(tones, theme);
      for (let s = 0; s < stops.length - 1; s++) for (let i = 0; i <= 10; i++) grounds.push(mix(stops[s]!, stops[s + 1]!, i / 10));
    }
    for (const fg of [theme.colors.text, theme.colors.textMuted]) for (const ground of grounds) expect(contrast(fg, ground)).toBeGreaterThanOrEqual(4.5);
  });

  it('names the turning points and experiments only with "Titel zeigen"', async () => {
    const off = await drawn(month(), { kind: 'section', section: 'milestones' }, OFF);
    expect(off).toContain('Wendepunkt');
    expect(off).toContain('Selbstversuch');
    expect(off).not.toContain('Geheime Sache');
  });

  it('puts the days outside the usual range on the phases card', () => {
    const context = { t, catalog: catalog(), today };
    const phases = storyCard({ kind: 'section', section: 'phases' }, year(), context);
    const titles = phases.kind === 'section' ? phases.lines.map((line) => line.title) : [];
    expect(titles).toEqual(expect.arrayContaining(['Die meisten Tage über deinem üblichen Bereich', 'Die meisten Tage unter deinem üblichen Bereich']));
  });

  it('names no streak without "Serie und Erfolge"', async () => {
    const off = year(source({ streaksEnabled: false }));
    expect(off.bestPhase).not.toBeNull();
    for (const target of targets(off)) expect(await drawn(off, target, ON)).not.toMatch(/Serie/);
    expect(await drawn(year(), { kind: 'section', section: 'phases' }, OFF)).toMatch(/Serie/);
  });

  it.each(SCHEMES)('takes its colours from the %s theme', async (scheme) => {
    const palette = palettes[scheme];
    const other = palettes[scheme === 'light' ? 'dark' : 'light'];
    const summary = month();
    for (const target of targets(summary)) {
      const card = storyCard(target, summary, { t, catalog: catalog(), today });
      await render(
        <ThemeContext value={palette}>
          <StoryCard card={card} width={270} height={480} />
        </ThemeContext>,
      );
      const tree = JSON.stringify(screen.toJSON());
      expect({ target: nameOf(target), own: tree.includes(`"payload":${String(processColor(palette.colors.surface))}`) }).toEqual({ target: nameOf(target), own: true });
      expect({ target: nameOf(target), other: tree.includes(`"payload":${String(processColor(other.colors.surface))}`) }).toEqual({ target: nameOf(target), other: false });
      await screen.unmount();
    }
    const overview = storyCard({ kind: 'section', section: 'overview' }, summary, { t, catalog: catalog(), today });
    await render(
      <ThemeContext value={palette}>
        <StoryCard card={overview} width={270} height={480} />
      </ThemeContext>,
    );
    expect(JSON.stringify(screen.toJSON())).toContain(`"payload":${String(processColor(palette.mood[5].strong))}`);
    await screen.unmount();
  });

  /** The lowest point and the right edge of everything drawn in the body: not the background, the motifs or the footer. */
  async function extent(card: StoryCardModel, scheme: (typeof SCHEMES)[number] = 'light'): Promise<{ bottom: number; right: number; texts: string[] }> {
    await render(
      <ThemeContext value={palettes[scheme]}>
        <StoryCard card={card} width={CARD_WIDTH / 4} height={CARD_HEIGHT / 4} />
      </ThemeContext>,
    );
    let bottom = 0;
    let right = 0;
    const texts: string[] = [];
    type Node = { type: string; props: Record<string, unknown>; children: Node[] | null };
    const walk = (node: Node | string) => {
      if (typeof node === 'string') return;
      const { props } = node;
      // The motifs and the logo sit in moved groups, the name in a text with "Daylight".
      if (props.matrix || (node.type === 'RNSVGText' && JSON.stringify(node).includes('Daylight'))) return;
      const y = Array.isArray(props.y) ? (props.y[0] as number) : (props.y as number | undefined);
      if ((node.type === 'RNSVGRect' || node.type === 'RNSVGImage') && typeof y === 'number' && y > 48) {
        bottom = Math.max(bottom, y + (props.height as number));
        right = Math.max(right, (props.x as number) + (props.width as number));
      }
      if (node.type === 'RNSVGText' && typeof y === 'number') bottom = Math.max(bottom, y);
      if (node.type === 'RNSVGTSpan' && typeof props.content === 'string') texts.push(props.content);
      for (const child of node.children ?? []) walk(child);
    };
    walk(screen.toJSON() as unknown as Node);
    await screen.unmount();
    return { bottom, right, texts };
  }

  const chrome = { eyebrow: 'ZUSAMMENFASSUNG', title: 'Dein November', tones: [5, 3] as MoodLevel[], season: 'herbst' as const };
  const band = { kind: 'band' as const, levels: Array.from({ length: 30 }, (_, i) => ((i % 5) + 1) as MoodLevel) };
  const pixels = { kind: 'pixels' as const, months: Array.from({ length: 12 }, (_, i) => ({ month: `2026-${String(i + 1).padStart(2, '0')}-01` as DateString, levels: Array.from({ length: 31 }, (_, d) => (((d + i) % 5) + 1) as MoodLevel) })) };
  const figures: CardFigure[] = [
    { key: 'mean', label: 'Schnitt', value: '3,6' },
    { key: 'above', label: 'Darüber', value: '5' },
    { key: 'below', label: 'Darunter', value: '4' },
    { key: 'days', label: 'Tage mit Eintrag', value: '30' },
  ];

  const moods = ([5, 4, 3, 2, 1] as const).map((level) => ({ level, label: `Stimmung mit langem Namen ${level}`, icon: 'emoticon-happy-outline' as const, days: level * 3, count: `${level * 3} Tage` }));

  it.each(SCHEMES)('keeps a day with many long activities, a photo and a note clear of the footer (%s)', async (scheme) => {
    const activities = Array.from({ length: 8 }, (_, i) => ({ icon: 'walk' as const, title: `Langer Aktivitätsname Nummer ${i + 1}`, detail: null }));
    const photo = { base64: SECRET_PHOTO, width: 1080, height: 720 };
    for (const colours of [band, pixels]) {
      const base = { ...chrome, date: 'Sonntag, 8. November 2026', level: 5 as const, mood: 'Super', moodIcon: 'emoticon-excited-outline' as const, activities, hasPhoto: true, period: { colours, figures: [], marked: { row: 0, col: 7 } } };
      for (const note of [null, 'Meeresrauschen und ein Geheimnis am Abend '.repeat(12)]) {
        const out = await extent({ ...base, kind: 'day', note, photo }, scheme);
        expect(out.bottom).toBeLessThanOrEqual(CONTENT_BOTTOM);
        expect(out.right).toBeLessThanOrEqual(CARD_WIDTH - EDGE);
        // What does not fit is counted.
        expect(out.texts.some((text) => /^\+\d$/.test(text))).toBe(true);
        if (note) expect(out.texts.some((text) => text.startsWith('Meeresrauschen'))).toBe(true);
      }
      const hidden = activities.map((activity) => ({ ...activity, title: null }));
      const placeholders = await extent({ ...base, kind: 'day', activities: hidden, note: 'Notiz '.repeat(80), photo: null }, scheme);
      expect(placeholders.bottom).toBeLessThanOrEqual(CONTENT_BOTTOM);
      expect(placeholders.texts.some((text) => text.startsWith('Langer'))).toBe(false);
    }
    const short = await extent({ ...chrome, kind: 'day', date: 'Sonntag, 8. November 2026', level: 5, mood: 'Super', moodIcon: 'emoticon-excited-outline', activities: [{ icon: 'book-open-variant', title: 'Lesen', detail: null }, { icon: 'run', title: 'Sport', detail: null }], note: null, photo, hasPhoto: true, period: { colours: band, figures: [], marked: null } }, scheme);
    expect(short.texts).toEqual(expect.arrayContaining(['Lesen', 'Sport']));
    expect(short.texts.some((text) => text.startsWith('+'))).toBe(false);
  });

  it.each(SCHEMES)('keeps an overview with long names and words clear of the footer (%s)', async (scheme) => {
    const photo = { base64: SECRET_PHOTO, width: 1080, height: 720 };
    for (const colours of [band, pixels]) {
      const card: StoryCardModel = {
        ...chrome,
        title: 'Dein sehr langer Zeitraum mit einem Titel über zwei Zeilen hinweg',
        kind: 'overview',
        colours,
        figures,
        facts: '312 Einträge · 77 Fotos',
        hint: 'Darüber und darunter: Tage außerhalb deines üblichen Bereichs',
        comparison: ['Im Schnitt etwas höher als im Oktober', '5 Tage darüber, 4 darunter, im Oktober 3 und 7'],
        heading: 'Was deinen Monat geprägt hat',
        activities: Array.from({ length: 3 }, (_, i) => ({ icon: 'walk' as const, title: `Ein sehr langer Aktivitätsname ${i}`, detail: '15 Tage' })),
        wordsHeading: 'Wörter aus deinen Notizen',
        words: Array.from({ length: 5 }, (_, i) => ({ word: `Donaudampfschifffahrt${i}`, days: '12 Tage' })),
        day: { date: 'Sonntag, 8. November 2026', level: 4, mood: 'Gut', moodIcon: 'emoticon-happy-outline', photo },
        moodsHeading: 'Tage je Stimmung',
        moods,
      };
      const out = await extent(card, scheme);
      expect(out.bottom).toBeLessThanOrEqual(CONTENT_BOTTOM);
      expect(out.right).toBeLessThanOrEqual(CARD_WIDTH - EDGE);
    }
  });

  it.each(SCHEMES)('fills the overview of a diary of moods alone with the days per mood, every switch off (%s)', async (scheme) => {
    const plain = source({ entries: entries('2026-01-01', 334).map((entry) => ({ ...entry, note: null, photos: [], activity_ids: [] })) });
    for (const summary of [month(plain), year(plain)]) {
      const target: ShareTarget = { kind: 'section', section: 'overview' };
      const card = storyCard(target, summary, { t, catalog: catalog(), today }, OFF);
      if (card.kind !== 'overview') throw new Error('not the overview');
      // Without a photo the best day would only be a tile; the days per mood keep its room.
      expect([card.activities, card.words, card.day]).toEqual([[], [], null]);
      expect(card.moods.map((mood) => mood.level)).toEqual([5, 4, 3, 2, 1]);
      expect(card.moods.reduce((sum, mood) => sum + mood.days, 0)).toBe(summary.stats.days);
      expect(overviewLayout(card).moods).toMatchObject({ kind: 'rows' });
      const out = await extent(card, scheme);
      // The panel of the moods reaches down close to the footer, instead of half a card of background.
      expect(out.bottom).toBeLessThanOrEqual(CONTENT_BOTTOM);
      expect(out.bottom).toBeGreaterThan(CONTENT_BOTTOM - 320);
      expect(out.texts).toEqual(expect.arrayContaining(['Super', 'Lausig', card.moods[1]!.count]));
    }
  });

  it('shows the days per mood as one split bar when only a little room is left, and not at all without room', () => {
    const base = storyCard({ kind: 'section', section: 'overview' }, month(), { t, catalog: catalog(), today }, OFF);
    if (base.kind !== 'overview') throw new Error('not the overview');
    // Activities alone, no words, no photo: one column, then the bar.
    expect(overviewLayout({ ...base, words: [], day: null }).moods).toMatchObject({ kind: 'bar' });
    expect(overviewLayout(base).moods).toBeNull();
  });

  it('offers the photo of the overview only where the card draws the day', async () => {
    const context = { t, catalog: catalog(), today };
    const target: ShareTarget = { kind: 'section', section: 'overview' };
    for (const summary of [month(), year()]) {
      const offered = cardPrivacy(target, summary, context).photos;
      const card = storyCard(target, summary, context, ON, loaded(summary, target));
      if (card.kind !== 'overview') throw new Error('not the overview');
      expect(offered.length > 0).toBe(card.day !== null);
      expect((await drawn(summary, target, ON)).includes('data:image')).toBe(offered.length > 0);
    }
    // The pixels of a year leave no room for the day: no switch, nothing loaded.
    expect(cardPrivacy(target, year(), context).photos).toEqual([]);
    expect(cardPrivacy(target, month(), context).photos).toHaveLength(1);
    // A title over two lines leaves less room: the switch still follows what the card draws.
    const m = month();
    const longTitle = ((key: string, options?: object) => (key === 'summary.monthTitle' ? 'Dein sehr langer Monat mit einem Titel über zwei Zeilen' : t(key, options as never))) as typeof t;
    const long = storyCard(target, m, { ...context, t: longTitle });
    if (long.kind !== 'overview') throw new Error('not the overview');
    expect(overviewLayout(long).title.lines).toHaveLength(2);
    expect(cardPrivacy(target, m, { ...context, t: longTitle }).photos.length > 0).toBe(long.day !== null);
    // With nothing left below the columns, the day is dropped and so is its switch.
    expect(overviewLayout({ ...long, comparison: ['Eine Zeile', 'Noch eine Zeile über zwei Zeilen hinweg, so lang ist sie geschrieben worden'] }).day).toBeNull();
  });

  it('shows no more rows of what shaped the period than the shorter column has, at least three', () => {
    const base = storyCard({ kind: 'section', section: 'overview' }, year(), { t, catalog: catalog(), today }, OFF);
    if (base.kind !== 'overview') throw new Error('not the overview');
    const activity = (i: number) => ({ icon: 'walk' as const, title: null, detail: `${i} Tage` });
    const word = (i: number) => ({ word: null, days: `${i} Tage` });
    const rows = (activities: number, words: number) =>
      overviewLayout({ ...base, title: 'Dein November', colours: { kind: 'band', levels: [] }, activities: Array.from({ length: activities }, (_, i) => activity(i)), words: Array.from({ length: words }, (_, i) => word(i)) }).columns?.rows;
    expect(rows(3, 5)).toBe(3);
    expect(rows(1, 5)).toBe(3);
    expect(rows(2, 2)).toBe(2);
    expect(rows(0, 5)).toBe(5);
  });

  it('cuts a word too long for its pill on the card of what shaped the month', async () => {
    const long = 'Donaudampfschifffahrtsgesellschaftskapitänsmützenabzeichen';
    const out = await extent({ ...chrome, kind: 'section', heading: 'Was deinen Monat geprägt hat', figures: [], lines: [], wordsHeading: 'Wörter aus deinen Notizen', words: [{ word: long, days: '12 Tage' }, { word: 'Sonne', days: '4 Tage' }], photos: [], photoTiles: [], period: null });
    const shown = out.texts.find((text) => text.startsWith('Donau'))!;
    expect(shown).toMatch(/ …$/);
    // As the card measures text: the cut word, the days and the padding fit into the width inside the panel.
    expect(32 + shown.length * 40 * 0.6 + 20 + '12 Tage'.length * 28 * 0.54 + 32).toBeLessThanOrEqual(CARD_WIDTH - 2 * 96);
    expect(out.texts).toContain('Sonne');
    expect(out.right).toBeLessThanOrEqual(CARD_WIDTH - EDGE);
  });

  it('splits the hidden activity of good days at its colon instead of changing style mid-sentence', async () => {
    const lines = [
      { icon: 'walk' as const, title: null, detail: 'Am häufigsten, an 15 Tagen' },
      { icon: 'run' as const, title: null, detail: 'An guten Tagen öfter: 80 % der guten Tage, 20 % der übrigen' },
    ];
    const out = await extent({ ...chrome, kind: 'section', heading: 'Was deinen Monat geprägt hat', figures: [], lines, wordsHeading: null, words: [], photos: [], photoTiles: [], period: null });
    expect(out.texts).toEqual(expect.arrayContaining(['Am häufigsten, an 15 Tagen', 'An guten Tagen öfter', '80 % der guten Tage, 20 % der übrigen']));
  });

  it('counts the lines of a section card that would reach the footer', async () => {
    const lines = Array.from({ length: 14 }, (_, i) => ({ title: `Wendepunkt ${i + 1} mit einem langen Titel über zwei Zeilen hinweg`, detail: `${i + 1}. März 2026` }));
    const words = Array.from({ length: 5 }, (_, i) => ({ word: `Wort${i}`, days: '3 Tage' }));
    for (const period of [null, { colours: pixels, figures, marked: null }]) {
      const out = await extent({ ...chrome, title: 'Dein 2026', kind: 'section', heading: 'Wendepunkte und Selbstversuche', figures: [], lines, wordsHeading: 'Wörter', words, photos: [], photoTiles: [3, 4, 5, null], period });
      expect(out.bottom).toBeLessThanOrEqual(CONTENT_BOTTOM);
      expect(out.right).toBeLessThanOrEqual(CARD_WIDTH - EDGE);
      const more = out.texts.find((text) => text.startsWith('+'));
      expect(more).toBeDefined();
      const shown = out.texts.filter((text) => text.startsWith('Wendepunkt ')).length;
      expect(shown).toBeGreaterThan(0);
      expect(more).toBe(`+${14 - lines.filter((line) => out.texts.includes(line.detail)).length}`);
    }
  });

  it('colours the mean by the level it rounds to, the same on the card and on the screen', async () => {
    const m = month();
    // 3.46 shows as "3,5" but rounds to level 3; read back from its text it would wrongly become 4.
    const summary: Summary = { ...m, stats: { ...m.stats, mean: 3.46 } };
    const card = storyCard({ kind: 'section', section: 'overview' }, summary, { t, catalog: catalog(), today });
    if (card.kind !== 'overview') throw new Error('not the overview');
    expect(card.figures[0]).toMatchObject({ key: 'mean', value: '3,5', level: 3 });
    await render(<StoryCard card={card} width={270} height={480} />);
    type Node = { type: string; props: Record<string, unknown>; children: Node[] | null };
    const fills: unknown[] = [];
    const walk = (node: Node | string) => {
      if (typeof node === 'string') return;
      if (node.type === 'RNSVGText' && JSON.stringify(node.children).includes('"content":"3,5"')) fills.push((node.props.fill as { payload: number }).payload);
      for (const child of node.children ?? []) walk(child);
    };
    walk(screen.toJSON() as unknown as Node);
    await screen.unmount();
    expect(fills).toEqual([processColor(palettes.light.mood[3].strong)]);
  });

  it('breaks long text into lines and marks a cut', () => {
    expect(wrapText('eins zwei drei vier', 9, 3)).toEqual(['eins zwei', 'drei vier']);
    expect(wrapText('eins zwei drei vier fünf sechs', 9, 2)).toEqual(['eins zwei', 'drei …']);
    expect(wrapText('Donaudampfschifffahrt', 8, 3)).toEqual(['Donaudam', 'pfschiff', 'fahrt']);
  });
});

function Context({ summary, children }: { summary: Summary; children: ReactNode }) {
  return (
    <SummaryShareProvider summary={summary} catalog={catalog()} today={today}>
      {children}
    </SummaryShareProvider>
  );
}

const sectionContext = (): SectionContext => {
  const c = catalog();
  return { catalog: c, names: activityNames(c), today, openDay: () => undefined };
};

describe('the share buttons', () => {
  it.each([
    ['month', month],
    ['year', year],
  ])('sit on every section, every day and at the end of a %s', async (_, build) => {
    const summary = build();
    const blocks = summary.sections.filter((s) => s !== 'timeline' && s !== 'chapters' && s !== 'closing');
    await render(
      <Context summary={summary}>
        {blocks.map((section) => (
          <SummaryBlock key={section} section={section as never} summary={summary} context={sectionContext()} />
        ))}
        {summary.timeline.map((day) => (
          <SummaryDayCard key={day.date} day={day} catalog={catalog()} onOpen={() => undefined} onMenu={() => undefined} />
        ))}
        <ClosingCard summary={summary} today={today} />
      </Context>,
    );
    expect(screen.getAllByRole('button', { name: 'Als Karte teilen' })).toHaveLength(blocks.length + summary.timeline.length + 1);
  });

  it('draws what shaped the month without a doubled key when activities tie', async () => {
    const m = month();
    // Two activities on as many days give the same detail; the one of good days may be one of the most common.
    const tied: Summary = { ...m, topActivities: [{ activityId: 7, days: 12 }, { activityId: 8, days: 5 }, { activityId: 9, days: 5 }], goodDayActivity: { activityId: 7, goodShare: 0.8, otherShare: 0.2 } };
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await render(
      <Context summary={tied}>
        <SummaryBlock section="shaped" summary={tied} context={sectionContext()} />
      </Context>,
    );
    expect(screen.getAllByText('An 5 Tagen')).toHaveLength(2);
    expect(error.mock.calls.filter((call) => String(call[0]).includes('same key'))).toEqual([]);
    error.mockRestore();
  });

  it('builds no card before the preview opens', async () => {
    const summary = month();
    await render(
      <Context summary={summary}>
        <ShareButton />
      </Context>,
    );
    expect(screen.queryByText('Karte teilen')).toBeNull();
    expect(JSON.stringify(screen.toJSON())).not.toContain('Daylight');
  });
});

describe('the preview', () => {
  beforeEach(() => jest.clearAllMocks());

  async function open(summary: Summary, target: ShareTarget) {
    await render(
      <Context summary={summary}>
        <ShareButton section={target.kind === 'section' ? target.section : undefined} day={target.kind === 'day' ? target.day : undefined} />
      </Context>,
    );
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Als Karte teilen' })));
    await act(async () => fireEvent(screen.getByTestId('share-area'), 'layout', { nativeEvent: { layout: { width: 270, height: 480 } } }));
  }
  const tree = () => JSON.stringify(screen.toJSON());

  it('starts with every switch on, loads the photo right away and drops each part when switched off', async () => {
    const summary = month();
    const day = summary.timeline.find((d) => d.note && d.photo && d.activityIds.length)!;
    await open(summary, { kind: 'day', day });
    expect(screen.getByText('Karte teilen')).toBeTruthy();
    const note = screen.getByRole('switch', { name: 'Notiz zeigen' });
    const photo = screen.getByRole('switch', { name: 'Foto zeigen' });
    const activities = screen.getByRole('switch', { name: 'Aktivitäten zeigen' });
    expect(note.props.value).toBe(true);
    expect(activities.props.value).toBe(true);
    await waitFor(() => expect(tree()).toContain(`data:image/jpeg;base64,${SECRET_PHOTO}`));
    expect(screen.getByRole('switch', { name: 'Foto zeigen' }).props.value).toBe(true);
    expect(loadSharePhoto()).toHaveBeenCalledWith(day.photo!.file);
    expect(tree()).toContain('Meeresrauschen');
    expect(tree()).toContain('Spazieren');

    await act(async () => fireEvent(activities, 'valueChange', false));
    expect(tree()).not.toContain('Spazieren');
    await act(async () => fireEvent(note, 'valueChange', false));
    expect(tree()).not.toContain('Meeresrauschen');
    await act(async () => fireEvent(photo, 'valueChange', false));
    expect(tree()).not.toContain('data:image');
  });

  it('opens every card with every switch on again', async () => {
    const summary = month();
    const day = summary.timeline.find((d) => d.note && d.activityIds.length)!;
    await open(summary, { kind: 'day', day });
    await act(async () => fireEvent(screen.getByRole('switch', { name: 'Notiz zeigen' }), 'valueChange', false));
    await act(async () => fireEvent(screen.getByRole('switch', { name: 'Aktivitäten zeigen' }), 'valueChange', false));
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Schließen' })));
    expect(screen.queryByText('Karte teilen')).toBeNull();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Als Karte teilen' })));
    expect(screen.getByRole('switch', { name: 'Notiz zeigen' }).props.value).toBe(true);
    expect(screen.getByRole('switch', { name: 'Aktivitäten zeigen' }).props.value).toBe(true);
  });

  it('lets the overview pick another day and loads its photo', async () => {
    const summary = month();
    // Only the days the card has room for: a day without photo that would push out the days per mood is not offered.
    const days = overviewDayChoices(summary, { t, catalog: catalog(), today });
    expect(days.length).toBeGreaterThan(1);
    await open(summary, { kind: 'section', section: 'overview' });
    const choices = screen.getAllByRole('radio');
    expect(choices).toHaveLength(days.length);
    expect(choices[0]!.props.accessibilityState).toMatchObject({ selected: true });
    const withPhoto = days.findIndex((day, i) => i > 0 && day.photo);
    await act(async () => fireEvent.press(choices[withPhoto]!));
    await waitFor(() => expect(loadSharePhoto()).toHaveBeenCalledWith(days[withPhoto]!.photo!.file));
    expect(screen.getAllByRole('radio')[withPhoto]!.props.accessibilityState).toMatchObject({ selected: true });
  });

  it('shows the names of the duration scales only with their switch, the total either way', async () => {
    const summary = month();
    const target: ShareTarget = { kind: 'section', section: 'durations' };
    expect(cardPrivacy(target, summary, { t, catalog: catalog(), today })).toEqual({ text: 'names', photos: [], activities: false });
    const on = await drawn(summary, target, ON);
    const off = await drawn(summary, target, OFF);
    expect(on).toContain('Geheimtraining');
    expect(off).not.toContain('Geheimtraining');
    const total = durationCardLines(t, summary)[0]!.detail;
    expect(total).toMatch(/^\d.* an \d+ Tagen$/);
    expect(off).toContain(total);
  });

  it('names the switch after what it shows and has none on a card without anything private', async () => {
    await open(month(), { kind: 'section', section: 'shaped' });
    expect(screen.getByRole('switch', { name: 'Wörter zeigen' })).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Aktivitäten zeigen' })).toBeTruthy();
    await screen.unmount();
    await open(month(), { kind: 'section', section: 'durations' });
    expect(screen.getByRole('switch', { name: 'Namen zeigen' }).props.value).toBe(true);
    await screen.unmount();
    await open(month(), { kind: 'closing' });
    expect(screen.queryByRole('switch')).toBeNull();
    await screen.unmount();
    // The overview offers all three (V3, V4), every one on from the start.
    await open(month(), { kind: 'section', section: 'overview' });
    for (const name of ['Wörter zeigen', 'Aktivitäten zeigen']) expect(screen.getByRole('switch', { name }).props.value).toBe(true);
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Foto zeigen' }).props.value).toBe(true));
  });

  it('shares the card as a PNG of 1080 by 1920', async () => {
    await open(month(), { kind: 'closing' });
    // The native side of `toDataURL`, which turns the card into a PNG on the device.
    const native = TurboModuleRegistry.getEnforcing('RNSVGSvgViewModule') as unknown as {
      toDataURL: (handle: unknown, options: unknown, callback: (base64: string) => void) => void;
    };
    const toDataURL = jest.spyOn(native, 'toDataURL').mockImplementation((_handle, _options, callback) => callback('UE5H'));
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Teilen' })));
    expect(toDataURL).toHaveBeenCalledWith(expect.anything(), { width: 1080, height: 1920 }, expect.any(Function));
    expect(files().shareBase64).toHaveBeenCalledWith('daylight-2026-11-closing.png', 'image/png', 'UE5H');
    toDataURL.mockRestore();
  });
});
