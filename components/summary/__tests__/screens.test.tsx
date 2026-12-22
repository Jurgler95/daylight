import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, processColor } from 'react-native';

import { GROUND_OFFSETS } from '@/components/summary/MoodGround';
import '@/lib/i18n';
import type { Database } from '@/db';
import { createActivity, createEntry, createGroup, createTurningPoint, listMoods, listSummaryHiddenDays } from '@/db/repositories';
import { createTestDb } from '@/db/testDb';
import { addDaysToDateString, type DateString } from '@/lib/dates';
import { peekCached, useDataVersion } from '@/lib/store/dataVersion';
import { useSelectedDayStore } from '@/lib/store/selectedDay';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { hideFromSummaries } from '@/lib/summary/stored';
import { palettes, ThemeContext } from '@/lib/theme';

import MoreScreen from '../../../app/(tabs)/settings';
import SummariesScreen from '../../../app/more/summaries';
import SummaryScreen from '../../../app/summary/[key]';

/** The list under "Mehr", the timeline of a month and a year, light and dark, with and without motion. */
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
let mockReducedMotion = false;
jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: () => mockReducedMotion }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native-keyboard-controller', () => {
  const { ScrollView } = require('react-native');
  return { KeyboardAwareScrollView: ScrollView };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => () => null);
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));
let mockDb: Database | null = null;
jest.mock('@/db/client', () => ({ getDb: () => mockDb, DATABASE_NAME: 'test.db' }));
let mockToday = '2026-12-03';
jest.mock('@/lib/dates/useToday', () => ({ useToday: () => mockToday }));

const BROKEN = /NaN|undefined|summary\./;
const router = () => jest.requireMock('expo-router').router as { push: jest.Mock; navigate: jest.Mock };

/**
 * A diary from 1 March to 30 November 2026, one entry a day, the mood wandering between 2 and 4,
 * with a few days far above and below, some notes, an activity and a turning point.
 */
function diary(): Database {
  const db = createTestDb();
  const moods = new Map(listMoods(db).map((mood) => [mood.level, mood.id]));
  const group = createGroup(db, 'Draußen');
  const walk = createActivity(db, { group_id: group.id, name: 'Spazieren', icon: 'walk' });
  for (let i = 0; ; i++) {
    const date = addDaysToDateString('2026-03-01' as DateString, i);
    if (date > '2026-11-30') break;
    const day = Number(date.slice(8, 10));
    const level = day === 8 ? 5 : day === 21 ? 1 : 2 + (i % 3);
    createEntry(db, {
      date,
      time: '20:00',
      mood_id: moods.get(level)!,
      note: day === 8 ? 'Langer Tag am See mit Freunden' : day % 4 === 0 ? 'See' : null,
      activity_ids: i % 2 ? [walk.id] : [],
    });
  }
  createTurningPoint(db, { date: '2026-11-08', title: 'Neue Stelle' });
  mockDb = db;
  useDataVersion.getState().bump();
  useSettingsStore.getState().load();
  return db;
}

type HostNode = { type: string; props: Record<string, unknown>; children: HostNode[] | null };

/** The stops of the gradient behind the overview, as offset and colour pairs the way the native view gets them. */
function groundOf(): unknown[] {
  const find = (node: HostNode | string | null): HostNode | null => {
    if (!node || typeof node === 'string') return null;
    if (node.type === 'RNSVGLinearGradient' && node.props.name === 'summary-ground') return node;
    for (const child of node.children ?? []) {
      const hit = find(child);
      if (hit) return hit;
    }
    return null;
  };
  const tree = screen.toJSON() as HostNode | HostNode[] | null;
  const roots = Array.isArray(tree) ? tree : [tree];
  for (const root of roots) {
    const hit = find(root);
    if (hit) return hit.props.gradient as unknown[];
  }
  throw new Error('no gradient behind the overview');
}

/** Three colours at the offsets of the summary gradient, as `groundOf` reads them. */
function colorsAt(colors: string[]): unknown[] {
  return colors.flatMap((color, i) => [GROUND_OFFSETS[i], (processColor(color) as number) | 0]);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockToday = '2026-12-03';
  mockReducedMotion = false;
  useSelectedDayStore.getState().pick(null);
});

describe('the list', () => {
  it('opens a full year after cache invalidation without loading the journal details', async () => {
    const db = createTestDb();
    mockDb = db;
    mockToday = '2026-01-03';
    const mood_id = listMoods(db)[0]!.id;
    const note = 'Sommer '.repeat(500);
    for (let i = 0; i < 365; i++) {
      const date = addDaysToDateString('2025-01-01' as DateString, i);
      for (const time of ['08:00', '20:00']) createEntry(db, { date, time, mood_id, note });
    }
    useDataVersion.getState().bump();
    await render(<SummariesScreen />);
    expect(screen.getByLabelText('2025, 365 Tage')).toBeTruthy();
    expect(screen.getByLabelText('Dezember 2025, 31 Tage')).toBeTruthy();
    expect(peekCached('insightEntries') === undefined).toBe(true);
    await act(async () => {
      createEntry(db, { date: '2024-12-01', time: '10:00', mood_id });
      useDataVersion.getState().bump();
    });
    expect(peekCached<Set<string>>('entryDays')?.size).toBe(366);
    expect(peekCached('insightEntries') === undefined).toBe(true);
    await act(async () => fireEvent.press(screen.getByText('2025')));
    expect(router().push).toHaveBeenCalledWith({ pathname: '/summary/[key]', params: { key: '2025' } });
  });

  it('shows years on top, then months, newest first, and opens one', async () => {
    diary();
    mockToday = '2026-12-21';
    await render(<SummariesScreen />);
    expect(screen.getByText('JAHRE')).toBeTruthy();
    expect(screen.getByText('MONATE')).toBeTruthy();
    const labels = screen.getAllByRole('button').map((button) => button.props.accessibilityLabel as string);
    expect(labels.indexOf('2026 bisher, 275 Tage')).toBeGreaterThan(-1);
    expect(labels.indexOf('2026 bisher, 275 Tage')).toBeLessThan(labels.indexOf('November 2026, 30 Tage'));
    expect(labels.indexOf('November 2026, 30 Tage')).toBeLessThan(labels.indexOf('März 2026, 31 Tage'));
    expect(screen.queryByText(BROKEN)).toBeNull();
    await act(async () => fireEvent.press(screen.getByText('November 2026')));
    expect(router().push).toHaveBeenCalledWith({ pathname: '/summary/[key]', params: { key: '2026-11' } });
  });

  it('says what to expect while there is none', async () => {
    mockDb = createTestDb();
    useDataVersion.getState().bump();
    await render(<SummariesScreen />);
    expect(screen.getByText(/mindestens 5 Tagen mit Eintrag/)).toBeTruthy();
  });

  it('brings a hidden day back', async () => {
    const db = diary();
    hideFromSummaries('2026-11-08');
    await render(<SummariesScreen />);
    expect(screen.getByText('AUSGEBLENDETE TAGE')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /wieder zeigen$/ })));
    expect(listSummaryHiddenDays(db)).toEqual([]);
    expect(screen.queryByText('AUSGEBLENDETE TAGE')).toBeNull();
  });

  it('has its row under "Mehr" only while the summaries are on', async () => {
    diary();
    await render(<MoreScreen />);
    expect(screen.getByRole('button', { name: 'Zusammenfassungen' })).toBeTruthy();
    await act(async () => useSettingsStore.getState().update({ summaries_enabled: false }));
    expect(screen.queryByRole('button', { name: 'Zusammenfassungen' })).toBeNull();
  });
});

describe('a month', () => {
  it('shows the title first, then the timeline, and opens a day on "Heute"', async () => {
    diary();
    mockParams = { key: '2026-11' };
    await render(<SummaryScreen />);
    expect(screen.getByText('Dein November')).toBeTruthy();
    expect(await screen.findByText('Tage, die herausstechen')).toBeTruthy();
    expect(screen.getByTestId('band-2026-11-08')).toBeTruthy();
    expect(screen.getByText('Wendepunkt: Neue Stelle')).toBeTruthy();
    expect(screen.queryByText(BROKEN)).toBeNull();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Sonntag, 8\. November/ })));
    expect(useSelectedDayStore.getState().picked).toBe('2026-11-08');
    expect(router().navigate).toHaveBeenCalledWith('/');
  });

  it('starts with the month at a glance: the mean with the days above and below, the counts and October next to it', async () => {
    diary();
    mockParams = { key: '2026-11' };
    await render(<SummaryScreen />);
    await screen.findByText('Tage, die herausstechen');
    for (const label of ['SCHNITT', 'DARÜBER', 'DARUNTER', 'TAGE MIT EINTRAG']) expect(screen.getByText(label)).toBeTruthy();
    // What does not fit among the four big figures goes into one line, as on the card.
    expect(screen.getByText('30 Einträge')).toBeTruthy();
    expect(screen.getByLabelText(/^Schnitt: \d,\d$/)).toBeTruthy();
    expect(screen.getByLabelText(/^Darüber: \d+$/)).toBeTruthy();
    expect(screen.getByLabelText(/^Darunter: \d+$/)).toBeTruthy();
    expect(screen.getByLabelText('Tage mit Eintrag: 30')).toBeTruthy();
    expect(screen.getByText('Darüber und darunter: Tage außerhalb deines üblichen Bereichs')).toBeTruthy();
    expect(screen.getByText(/^Im Schnitt .*im Oktober$/)).toBeTruthy();
    expect(screen.getByText(/^\d+ Tage? darüber, \d+ darunter, im Oktober \d+ und \d+$/)).toBeTruthy();
    expect(screen.queryByText(BROKEN)).toBeNull();
  });

  it('sums up what shaped the month: the most common activity and the words of the notes', async () => {
    diary();
    mockParams = { key: '2026-11' };
    await render(<SummaryScreen />);
    expect(await screen.findByText('Was deinen Monat geprägt hat')).toBeTruthy();
    expect(screen.getByText('Spazieren')).toBeTruthy();
    expect(screen.getByText('Am häufigsten, an 15 Tagen')).toBeTruthy();
    expect(screen.getByText('WÖRTER AUS DEINEN NOTIZEN')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^See/ })).toBeTruthy();
    expect(screen.queryByText(BROKEN)).toBeNull();
  });

  it.each(['light', 'dark'] as const)('marks each day with its mood colour from the %s theme', async (scheme) => {
    diary();
    mockParams = { key: '2026-11' };
    const palette = palettes[scheme];
    await render(
      <ThemeContext value={palette}>
        <SummaryScreen />
      </ThemeContext>,
    );
    const accent = await screen.findByTestId('accent-2026-11-08');
    expect(Object.assign({}, ...[accent.props.style].flat(3).filter(Boolean)).backgroundColor).toBe(palette.mood[5].strong);
  });

  it('puts the card on "Heute" away', async () => {
    diary();
    mockParams = { key: '2026-11' };
    await render(<SummaryScreen />);
    expect(useSettingsStore.getState().settings?.summary_seen).toBe('2026-11');
  });

  it('takes a day out of the summaries from its menu', async () => {
    const db = diary();
    mockParams = { key: '2026-11' };
    const alert = jest.spyOn(Alert, 'alert');
    await render(<SummaryScreen />);
    await screen.findByText('Wendepunkt: Neue Stelle');
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Optionen für Sonntag, 8. November' })));
    const buttons = alert.mock.calls.at(-1)![2] as { text: string; onPress?: () => void }[];
    await act(async () => buttons.find((button) => button.text === 'Nicht in Zusammenfassungen zeigen')!.onPress!());
    expect(listSummaryHiddenDays(db)).toEqual(['2026-11-08']);
    await act(async () => new Promise((resolve) => setTimeout(resolve, 10)));
    expect(screen.queryByText('Wendepunkt: Neue Stelle')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Sonntag, 8\. November/ })).toBeNull();
  });

  it('says so for a month that has no summary', async () => {
    diary();
    mockParams = { key: '2026-12' };
    await render(<SummaryScreen />);
    expect(await screen.findByText(/Diese Zusammenfassung gibt es nicht/)).toBeTruthy();
  });

  it.each(['light', 'dark'] as const)('draws the colour band from the %s theme', async (scheme) => {
    diary();
    mockParams = { key: '2026-11' };
    const palette = palettes[scheme];
    await render(
      <ThemeContext value={palette}>
        <SummaryScreen />
      </ThemeContext>,
    );
    await screen.findByTestId('band-2026-11-08');
    const style = (id: string) => Object.assign({}, ...[screen.getByTestId(id).props.style].flat(3).filter(Boolean)) as { backgroundColor: string };
    expect(style('band-2026-11-08').backgroundColor).toBe(palette.mood[5].strong);
    expect(style('band-2026-11-21').backgroundColor).toBe(palette.mood[1].strong);
    expect(style('band-2026-11-08').backgroundColor).not.toBe(palettes[scheme === 'light' ? 'dark' : 'light'].mood[5].strong);
  });

  it.each(['light', 'dark'] as const)('lays the overview on the gradient of its two most common moods from the %s theme, like the card', async (scheme) => {
    diary();
    mockParams = { key: '2026-11' };
    const palette = palettes[scheme];
    await render(
      <ThemeContext value={palette}>
        <SummaryScreen />
      </ThemeContext>,
    );
    await screen.findByText('Tage, die herausstechen');
    const stops = groundOf();
    // November of the diary: 4 on ten days, 2 and 3 on nine each (the 8th and the 21st stand out), the higher level wins a tie.
    expect(stops).toEqual(colorsAt([palette.mood[4].soft, palette.mood[3].soft, palette.colors.background]));
    expect(screen.getByText('ZUSAMMENFASSUNG')).toBeTruthy();
  });

  it('shows the title on the glow while the model is still being worked out', async () => {
    diary();
    mockParams = { key: '2026-11' };
    jest.useFakeTimers();
    try {
      await render(<SummaryScreen />);
      expect(screen.getByText('Dein November')).toBeTruthy();
      const stops = groundOf();
      expect(stops).toEqual(colorsAt([palettes.light.colors.glow, palettes.light.colors.glow, palettes.light.colors.background]));
      expect(screen.queryByText('SCHNITT')).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('fades rows in with the scroll position on the UI thread', async () => {
    diary();
    mockParams = { key: '2026-11' };
    await render(<SummaryScreen />);
    await screen.findByText('Tage, die herausstechen');
    expect(screen.getAllByTestId('reveal').length).toBeGreaterThan(0);
  });

  it('lets the rows simply stand there with reduced motion', async () => {
    diary();
    mockReducedMotion = true;
    mockParams = { key: '2026-11' };
    await render(<SummaryScreen />);
    await screen.findByText('Tage, die herausstechen');
    expect(screen.queryAllByTestId('reveal')).toEqual([]);
  });
});

describe('a year', () => {
  it('opens the day behind a personal record', async () => {
    const db = diary();
    mockToday = '2028-01-01';
    mockParams = { key: '2026' };
    createEntry(db, { date: '2026-07-02', time: '11:00', mood_id: listMoods(db)[0]!.id, note: 'Sommer '.repeat(80) });
    useDataVersion.getState().bump();
    await render(<SummaryScreen />);
    expect(await screen.findByText('Das gab’s nur einmal')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByText(/Meiste Wörter · 80/)));
    expect(useSelectedDayStore.getState().picked).toBe('2026-07-02');
    expect(router().navigate).toHaveBeenCalledWith('/');
  });

  it('shows "bisher" before the year is over, the overview with the pixels, what shaped it and a chapter per month', async () => {
    diary();
    mockToday = '2026-12-21';
    mockParams = { key: '2026' };
    await render(<SummaryScreen />);
    expect(screen.getByText('Dein 2026 bisher')).toBeTruthy();
    expect(await screen.findByText('Was dein Jahr geprägt hat')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Vergrößern\./ })).toBeTruthy();
    expect(screen.getByText('SCHNITT')).toBeTruthy();
    expect(screen.getByLabelText('Tage mit Eintrag: 275')).toBeTruthy();
    // No year before to compare with.
    expect(screen.queryByText(/^Im Schnitt /)).toBeNull();
    expect(screen.getByText('Spazieren')).toBeTruthy();
    expect(screen.getByText('März')).toBeTruthy();
    expect(screen.queryByText(BROKEN)).toBeNull();
  });
});
