import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { processColor, TurboModuleRegistry } from 'react-native';

import { activityNames } from '@/components/insights/names';
import i18n from '@/lib/i18n';
import type { Activity, ActivityGroup, Mood } from '@/db/schema';
import { buildCatalog, type Catalog } from '@/lib/catalog/catalog';
import { addDaysToDateString, type DateString } from '@/lib/dates';
import { buildSummary, parseSummaryKey, type MonthSummary, type Summary, type SummaryEntry, type SummarySource, type YearSummary } from '@/lib/summary';
import { cardPrivacy, storyCard, type CardPhoto, type Reveal, type ShareTarget, type StoryCardModel } from '@/lib/summary/share';
import { palettes, ThemeContext } from '@/lib/theme';

import { SummaryDayCard } from '../SummaryDayCard';
import { ClosingCard, SummaryBlock, type SectionContext } from '../sections';
import { ShareButton } from '../share';
import { CARD_HEIGHT, CARD_WIDTH, CONTENT_BOTTOM, StoryCard, wrapText } from '../share/StoryCard';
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
jest.mock('../share/photo', () => ({ loadSharePhoto: jest.fn(async () => ({ base64: 'U0VDUkVUUEhPVE8=', width: 1080, height: 720 })) }));

const SECRET_PHOTO = 'U0VDUkVUUEhPVE8=';
/** Everything private in the diary below: note words, titles, activity names and photo files. */
const PRIVATE = ['Meeresrauschen', 'Geheimnis', 'Geheime Sache', 'Kein Kaffee', 'Spazieren', '.jpg', SECRET_PHOTO, 'data:image'];
const OFF: Reveal = { text: false, photo: false, activities: false };
const ON: Reveal = { text: true, photo: true, activities: true };

const loadSharePhoto = () => jest.requireMock('../share/photo').loadSharePhoto as jest.Mock;
const files = () => jest.requireMock('@/lib/export/files') as { shareBase64: jest.Mock };

const stamp = { created_at: '', updated_at: '' };
function catalog(): Catalog {
  const moods = ([5, 4, 3, 2, 1] as const).map(
    (level, index): Mood => ({ id: index + 1, label: ['Super', 'Gut', 'Ok', 'Mies', 'Lausig'][index]!, level, icon: 'x', sort_order: index, archived: false, ...stamp }) as Mood,
  );
  const groups = [{ id: 1, name: 'Draußen', sort_order: 0, archived: false, describes_mood: false, ...stamp } as ActivityGroup];
  const activities = [{ id: 7, group_id: 1, name: 'Spazieren', icon: 'walk', sort_order: 0, archived: false, ...stamp } as Activity];
  return buildCatalog({ moods, groups, activities, scales: [] });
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
    };
  });
}

function source(patch: Partial<SummarySource> = {}): SummarySource {
  return {
    entries: entries('2026-01-01', 334),
    turningPoints: [{ id: 3, date: '2026-11-12', title: 'Geheime Sache' }],
    experiments: [{ id: 4, title: 'Kein Kaffee', start_date: '2026-11-02', end_date: '2026-11-16' }],
    health: null,
    scales: [],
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
const loaded = (summary: Summary, target: ShareTarget) => new Map<string, CardPhoto>(cardPrivacy(target, summary).photos.map((file) => [file, { base64: SECRET_PHOTO, width: 1080, height: 720 }]));

async function drawn(summary: Summary, target: ShareTarget, reveal: Reveal): Promise<string> {
  const card = storyCard(target, summary, { t, catalog: catalog(), today }, reveal, loaded(summary, target));
  await render(<StoryCard card={card} width={CARD_WIDTH / 4} height={CARD_HEIGHT / 4} />);
  const tree = JSON.stringify(screen.toJSON());
  await screen.unmount();
  return `${JSON.stringify(card)}\n${tree}`;
}

describe('the story cards', () => {
  it('has a diary with something private in every place a card could show it', () => {
    const m = month();
    expect(m.sections).toEqual(expect.arrayContaining(['title', 'band', 'timeline', 'word', 'photos', 'milestones']));
    expect(m.timeline.some((day) => day.note && day.photo)).toBe(true);
    const y = year();
    expect(y.sections).toEqual(expect.arrayContaining(['title', 'pixels', 'chapters', 'words', 'milestones', 'phases', 'closing']));
    expect(y.words.map((w) => w.word)).toContain('Meeresrauschen');
  });

  it.each([
    ['month', month],
    ['year', year],
  ])('puts no note text, word, title, activity or photo on any card of a %s without the switches', async (_, build) => {
    const summary = build();
    const all = targets(summary);
    expect(all.length).toBeGreaterThan(5);
    for (const target of all) {
      const out = await drawn(summary, target, OFF);
      for (const secret of PRIVATE) expect({ target: target.kind === 'section' ? target.section : target.kind, has: out.includes(secret) ? secret : null }).toEqual({ target: target.kind === 'section' ? target.section : target.kind, has: null });
    }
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

  it('names no activity without "Aktivitäten zeigen" (E14), on the day and on the activities card', () => {
    const context = { t, catalog: catalog(), today };
    const m = month();
    const day = m.timeline.find((d) => d.activityIds.length)!;
    expect(storyCard({ kind: 'day', day }, m, context, OFF)).toMatchObject({ activities: null, hiddenActivities: 1 });
    expect(storyCard({ kind: 'day', day }, m, context, { ...OFF, activities: true })).toMatchObject({ activities: ['Spazieren'], hiddenActivities: 0 });
    expect(m.topActivity).not.toBeNull();
    const hidden = storyCard({ kind: 'section', section: 'activities' }, m, context, OFF);
    expect(hidden).toMatchObject({ lines: expect.arrayContaining([expect.objectContaining({ title: 'Aktivität' })]) });
    expect(JSON.stringify(hidden)).not.toContain('Spazieren');
    expect(JSON.stringify(storyCard({ kind: 'section', section: 'activities' }, m, context, { ...OFF, activities: true }))).toContain('Spazieren');
  });

  it('shows what is switched on: the note and photo of a day, the photos, the words and the titles', async () => {
    const on = ON;
    const m = month();
    expect(await drawn(m, { kind: 'section', section: 'photos' }, on)).toContain(SECRET_PHOTO);
    expect(await drawn(m, { kind: 'section', section: 'word' }, on)).toContain(m.word!.word);
    expect(await drawn(m, { kind: 'section', section: 'milestones' }, on)).toContain('Geheime Sache');
    expect(await drawn(year(), { kind: 'section', section: 'words' }, on)).toContain('Meeresrauschen');
  });

  it('offers a switch only where something is behind it', () => {
    const m = month();
    expect(cardPrivacy({ kind: 'section', section: 'band' }, m)).toEqual({ text: null, photos: [], activities: false });
    expect(cardPrivacy({ kind: 'closing' }, m)).toEqual({ text: null, photos: [], activities: false });
    expect(cardPrivacy({ kind: 'section', section: 'activities' }, m).activities).toBe(true);
    expect(cardPrivacy({ kind: 'section', section: 'word' }, m).text).toBe('words');
    expect(cardPrivacy({ kind: 'section', section: 'milestones' }, m).text).toBe('titles');
    expect(cardPrivacy({ kind: 'section', section: 'photos' }, m).photos).toHaveLength(4);
    const plain = m.timeline.find((d) => !d.note && !d.photo && !d.activityIds.length);
    if (plain) expect(cardPrivacy({ kind: 'day', day: plain }, m)).toEqual({ text: null, photos: [], activities: false });
  });

  it('has the four kinds of card: title, colours of the month or the year, a day and the end', () => {
    const context = { t, catalog: catalog(), today };
    const m = month();
    const y = year();
    expect(storyCard({ kind: 'section', section: 'title' }, m, context)).toMatchObject({ kind: 'title', title: 'Dein November' });
    expect(storyCard({ kind: 'section', section: 'band' }, m, context)).toMatchObject({ kind: 'band', heading: 'Dein Monat in Farben' });
    expect(storyCard({ kind: 'section', section: 'pixels' }, y, context)).toMatchObject({ kind: 'pixels', heading: 'Jahr in Pixeln', title: 'Dein 2026 bisher' });
    expect(storyCard({ kind: 'day', day: m.timeline[0]! }, m, context)).toMatchObject({ kind: 'day', mood: expect.any(String) });
    expect(storyCard({ kind: 'closing' }, y, context)).toMatchObject({ kind: 'closing', heading: 'Das war dein 2026 bis heute' });
  });

  it('puts the days outside the usual range next to the mean on the comparison and the phases card', () => {
    const context = { t, catalog: catalog(), today };
    const m = month();
    expect(m.sections).toContain('comparison');
    const comparison = storyCard({ kind: 'section', section: 'comparison' }, m, context);
    expect(comparison).toMatchObject({ kind: 'section', heading: 'Im Vergleich zum Vormonat' });
    const lines = comparison.kind === 'section' ? comparison.lines : [];
    expect(lines).toHaveLength(2);
    expect(lines[1]).toEqual({ title: 'Außerhalb deines üblichen Bereichs', detail: expect.stringMatching(/^\d+ Tage? darüber, \d+ darunter, im Oktober \d+ und \d+$/) });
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

  it.each(['light', 'dark'] as const)('takes its colours from the %s theme', async (scheme) => {
    const palette = palettes[scheme];
    const summary = month();
    const card = storyCard({ kind: 'section', section: 'band' }, summary, { t, catalog: catalog(), today });
    await render(
      <ThemeContext value={palette}>
        <StoryCard card={card} width={270} height={480} />
      </ThemeContext>,
    );
    const tree = JSON.stringify(screen.toJSON());
    const other = palettes[scheme === 'light' ? 'dark' : 'light'];
    expect(tree).toContain(`"payload":${String(processColor(palette.colors.surface))}`);
    expect(tree).toContain(`"payload":${String(processColor(palette.mood[5].strong))}`);
    expect(tree).not.toContain(`"payload":${String(processColor(other.colors.surface))}`);
  });

  /** The lowest point and the right edge of everything drawn in the body: not the background and not the footer. */
  async function extent(card: StoryCardModel): Promise<{ bottom: number; right: number; texts: string[] }> {
    await render(<StoryCard card={card} width={CARD_WIDTH / 4} height={CARD_HEIGHT / 4} />);
    let bottom = 0;
    let right = 0;
    const texts: string[] = [];
    type Node = { type: string; props: Record<string, unknown>; children: Node[] | null };
    const walk = (node: Node | string) => {
      if (typeof node === 'string') return;
      const { props } = node;
      // The footer: the logo sits in a moved group, the name in a text with "Daylight".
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

  it('keeps a day with many long activities, a photo and a note clear of the footer', async () => {
    const activities = Array.from({ length: 8 }, (_, i) => `Langer Aktivitätsname Nummer ${i + 1}`);
    const photo = { base64: SECRET_PHOTO, width: 1080, height: 720 };
    const base = { eyebrow: 'ZUSAMMENFASSUNG', title: 'Dein November', date: 'Sonntag, 8. November 2026', level: 5 as const, mood: 'Super', activities, hiddenActivities: 0 };
    for (const note of [null, 'Meeresrauschen und ein Geheimnis am Abend '.repeat(12)]) {
      const out = await extent({ ...base, kind: 'day', note, photo });
      expect(out.bottom).toBeLessThanOrEqual(CONTENT_BOTTOM);
      expect(out.right).toBeLessThanOrEqual(CARD_WIDTH - 96);
      // What does not fit is counted.
      expect(out.texts.some((text) => /^\+\d$/.test(text))).toBe(true);
      if (note) expect(out.texts.some((text) => text.startsWith('Meeresrauschen'))).toBe(true);
    }
    const placeholders = await extent({ ...base, kind: 'day', activities: null, hiddenActivities: 8, note: 'Notiz '.repeat(80), photo });
    expect(placeholders.bottom).toBeLessThanOrEqual(CONTENT_BOTTOM);
    const short = await extent({ ...base, kind: 'day', activities: ['Lesen', 'Sport'], note: null, photo });
    expect(short.texts).toEqual(expect.arrayContaining(['Lesen', 'Sport']));
    expect(short.texts.some((text) => text.startsWith('+'))).toBe(false);
  });

  it('counts the lines of a section card that would reach the footer', async () => {
    const lines = Array.from({ length: 14 }, (_, i) => ({ title: `Wendepunkt ${i + 1} mit einem langen Titel über zwei Zeilen hinweg`, detail: `${i + 1}. März 2026` }));
    const out = await extent({ eyebrow: 'ZUSAMMENFASSUNG', title: 'Dein 2026', kind: 'section', heading: 'Wendepunkte und Selbstversuche', lines, words: null, hiddenWords: 0, photos: [], hiddenPhotos: 0 });
    expect(out.bottom).toBeLessThanOrEqual(CONTENT_BOTTOM);
    const more = out.texts.find((text) => text.startsWith('+'));
    expect(more).toBeDefined();
    const shown = out.texts.filter((text) => text.startsWith('Wendepunkt ')).length;
    expect(shown).toBeGreaterThan(0);
    expect(more).toBe(`+${14 - lines.slice(0, 14).filter((line) => out.texts.includes(line.detail)).length}`);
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

  it('starts with every switch off, loads the photo only once it is switched on and drops it again', async () => {
    const summary = month();
    const day = summary.timeline.find((d) => d.note && d.photo && d.activityIds.length)!;
    await open(summary, { kind: 'day', day });
    expect(screen.getByText('Karte teilen')).toBeTruthy();
    const note = screen.getByRole('switch', { name: 'Notiz zeigen' });
    const photo = screen.getByRole('switch', { name: 'Foto zeigen' });
    const activities = screen.getByRole('switch', { name: 'Aktivitäten zeigen' });
    expect(note.props.value).toBe(false);
    expect(photo.props.value).toBe(false);
    expect(activities.props.value).toBe(false);
    expect(tree()).toContain('Daylight');
    expect(tree()).not.toContain('Meeresrauschen');
    expect(tree()).not.toContain('Spazieren');
    expect(tree()).not.toContain('data:image');
    expect(loadSharePhoto()).not.toHaveBeenCalled();

    await act(async () => fireEvent(activities, 'valueChange', true));
    expect(tree()).toContain('Spazieren');
    expect(tree()).not.toContain('Meeresrauschen');
    await act(async () => fireEvent(note, 'valueChange', true));
    expect(tree()).toContain('Meeresrauschen');
    await act(async () => fireEvent(photo, 'valueChange', true));
    expect(loadSharePhoto()).toHaveBeenCalledWith(day.photo!.file);
    expect(tree()).toContain(`data:image/jpeg;base64,${SECRET_PHOTO}`);
    await act(async () => fireEvent(screen.getByRole('switch', { name: 'Foto zeigen' }), 'valueChange', false));
    expect(tree()).not.toContain('data:image');
  });

  it('opens every card with every switch off again', async () => {
    const summary = month();
    const day = summary.timeline.find((d) => d.note && d.activityIds.length)!;
    await open(summary, { kind: 'day', day });
    await act(async () => fireEvent(screen.getByRole('switch', { name: 'Notiz zeigen' }), 'valueChange', true));
    await act(async () => fireEvent(screen.getByRole('switch', { name: 'Aktivitäten zeigen' }), 'valueChange', true));
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Schließen' })));
    expect(screen.queryByText('Karte teilen')).toBeNull();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Als Karte teilen' })));
    expect(screen.getByRole('switch', { name: 'Notiz zeigen' }).props.value).toBe(false);
    expect(screen.getByRole('switch', { name: 'Aktivitäten zeigen' }).props.value).toBe(false);
  });

  it('names the switch after what it shows and has none on a card without anything private', async () => {
    await open(month(), { kind: 'section', section: 'word' });
    expect(screen.getByRole('switch', { name: 'Wörter zeigen' })).toBeTruthy();
    await screen.unmount();
    await open(month(), { kind: 'section', section: 'band' });
    expect(screen.queryByRole('switch')).toBeNull();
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
