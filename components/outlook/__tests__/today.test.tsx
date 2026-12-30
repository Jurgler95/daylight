import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { eq } from 'drizzle-orm';
import { router } from 'expo-router';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { Linking } from 'react-native';

import '@/lib/i18n';
import type { Database } from '@/db';
import { createEntry, getSettings, listMoods, listPlannedActivities, updateSettings } from '@/db/repositories';
import { entries } from '@/db/schema';
import { createTestDb } from '@/db/testDb';
import { addDaysToDateString, type DateString } from '@/lib/dates';
import { applyDaylioImport } from '@/lib/daylio/apply';
import { parseDaylioCsv } from '@/lib/daylio/parse';
import { generateSample } from '@/lib/dev/generateSample';
import { applySample } from '@/lib/dev/sample';
import { backtestIdle, resetBacktest } from '@/lib/outlook/useOutlook';
import { PLAY_STORE_URL } from '@/lib/review/prompt';
import { noteSaveForReview, resetReviewPrompt } from '@/lib/review/useReviewPrompt';
import { useDataVersion } from '@/lib/store/dataVersion';
import { useOverlayStore } from '@/lib/store/overlays';
import { useSelectedDayStore } from '@/lib/store/selectedDay';
import { useSettingsStore } from '@/lib/store/settingsStore';

import AboutScreen from '../../../app/more/about';
import LockSettingsScreen from '../../../app/more/lock';
import OutlookSettingsScreen from '../../../app/more/outlook';
import PrivacyScreen from '../../../app/more/privacy';
import RemindersScreen from '../../../app/more/reminders';
import TodayScreen from '../../../app/(tabs)/index';
import CalendarScreen from '../../../app/(tabs)/calendar';
import SettingsScreen from '../../../app/(tabs)/settings';

/**
 * Renders "Heute" with the outlook, the plans of a future day, the low mood note and the new pages
 * under "Mehr" against an empty diary, the sample year and (when present) the real export. Catches
 * crashes, NaN and missing text keys; layout and touch are checked on the phone.
 */
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: () => false }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => () => null);
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn() }, useLocalSearchParams: () => ({}), useIsFocused: () => true }));
jest.mock('expo-local-authentication', () => ({ getEnrolledLevelAsync: async () => 1, SecurityLevel: { NONE: 0 }, authenticateAsync: async () => ({ success: true }) }));
jest.mock('@/modules/daylight-reminders', () => ({ __esModule: true, default: { hasPermission: async () => false, createChannel: jest.fn(), cancelAll: jest.fn(), schedule: jest.fn(), dismiss: jest.fn() } }));
let mockDb: Database | null = null;
jest.mock('@/db/client', () => ({ getDb: () => mockDb, DATABASE_NAME: 'test.db' }));
jest.mock('@/lib/dates/useToday', () => ({ useToday: () => '2026-09-26' }));

const today = '2026-09-26' as DateString;
const FILE = path.join(__dirname, '..', '..', '..', 'private', 'daylio_export_2026_09_26.csv');
const BROKEN = /NaN|undefined|outlook\.|lookback\.|lowMood\.|review\.|backup\.|reminders\.|lock\.|privacy\.|about\.|streak\./;

async function use(db: Database) {
  mockDb = db;
  // A screen of the previous step may still be mounted and re-renders on these.
  await act(async () => {
    resetBacktest();
    useDataVersion.getState().bump();
    useSettingsStore.getState().load();
    useSelectedDayStore.setState({ picked: null });
  });
}

/** The backtest takes a few hundred milliseconds alone and several seconds on a busy machine. */
const BACKTEST_WAIT = { timeout: 20_000 };
jest.setTimeout(60_000);

/** Renders and lets the backtest finish, so its state update lands inside act. */
async function show(element: React.ReactElement) {
  await render(element);
  await waitFor(() => expect(backtestIdle()).toBe(true), BACKTEST_WAIT);
}

describe('today with the outlook', () => {
  it('shows a future day of the sample year with its reasons and plans', async () => {
    const db = createTestDb();
    applySample(db, generateSample({ today }));
    await use(db);
    await show(<TodayScreen />);
    expect(screen.queryByText(BROKEN)).toBeNull();

    const tomorrow = screen.getAllByRole('button', { name: /^Sonntag, 27\. September/ })[0]!;
    await act(async () => fireEvent.press(tomorrow));
    expect(screen.getByText('AUSBLICK')).toBeTruthy();
    expect(screen.getByText('GEPLANT')).toBeTruthy();
    expect(screen.queryByText(BROKEN)).toBeNull();

    // Planning an activity writes at once.
    const before = listPlannedActivities(db, '2026-09-27', '2026-09-27').length;
    await act(async () => fireEvent.press(screen.getAllByRole('button', { name: /^Soziales/ })[0]!));
    await act(async () => fireEvent.press(screen.getByText('Familie')));
    expect(listPlannedActivities(db, '2026-09-27', '2026-09-27').length).toBe(before + 1);

    await show(<CalendarScreen />);
    expect(screen.queryByText(BROKEN)).toBeNull();
  });

  it('shows the quiet note after a long low stretch and hides it for two weeks', async () => {
    const db = createTestDb();
    const moods = listMoods(db);
    const low = moods.find((m) => m.level === 2)!;
    const good = moods.find((m) => m.level === 4)!;
    for (let i = 0; i < 40; i += 1) createEntry(db, { date: addDaysToDateString(today, -i), time: '20:30', mood_id: i < 8 ? low.id : good.id });
    await use(db);
    await show(<TodayScreen />);
    expect(screen.getByText('Reden hilft')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Ausblenden' })));
    expect(screen.queryByText('Reden hilft')).toBeNull();
    expect(useSettingsStore.getState().settings?.low_mood_dismissed_on).toBe(today);
  });

  it('reminds of a backup after 60 days without one', async () => {
    const db = createTestDb();
    const good = listMoods(db).find((m) => m.level === 4)!;
    createEntry(db, { date: addDaysToDateString(today, -61), time: '20:30', mood_id: good.id });
    await use(db);
    await show(<TodayScreen />);
    expect(screen.getByText('Zeit für eine Sicherung')).toBeTruthy();
    updateSettings(db, { last_export_at: new Date().toISOString() });
    await use(db);
    await show(<TodayScreen />);
    expect(screen.queryByText('Zeit für eine Sicherung')).toBeNull();
  });

  (existsSync(FILE) ? it : it.skip)('steps back on the real export (private/)', async () => {
    const db = createTestDb();
    applyDaylioImport(db, parseDaylioCsv(readFileSync(FILE, 'utf8')), { mode: 'merge' });
    await use(db);
    await show(<OutlookSettingsScreen />);
    await waitFor(() => expect(screen.getByText('Bisherige Treffsicherheit')).toBeTruthy(), BACKTEST_WAIT);
    expect(screen.getByText('Immer Gut')).toBeTruthy();
    expect(screen.queryByText(BROKEN)).toBeNull();
  });
});

describe('streak on "Heute"', () => {
  /** A diary with entries on these days, as offsets from today. */
  async function diary(offsets: number[]) {
    const db = createTestDb();
    const good = listMoods(db).find((m) => m.level === 4)!;
    for (const offset of offsets) createEntry(db, { date: addDaysToDateString(today, offset), time: '20:30', mood_id: good.id });
    await use(db);
    await show(<TodayScreen />);
    return db;
  }
  const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

  it('shows the days in a row next to the title and opens the achievements at the streak', async () => {
    await diary(range(-4, 0));
    const chip = screen.getByRole('button', { name: '5 Tage in Folge' });
    await act(async () => fireEvent.press(chip));
    expect(router.navigate).toHaveBeenCalledWith({ pathname: '/achievements', params: { focus: 'days' } });
    expect(screen.queryByText(BROKEN)).toBeNull();
  });

  it('hides the chip without a streak and on any other day', async () => {
    await diary([]);
    expect(screen.queryByRole('button', { name: /in Folge/ })).toBeNull();
    await diary(range(-4, 0));
    await act(async () => fireEvent.press(screen.getAllByRole('button', { name: /^Freitag, 25\. September/ })[0]!));
    expect(screen.queryByRole('button', { name: /in Folge/ })).toBeNull();
  });

  it('asks for yesterday while it is missing', async () => {
    await diary(range(-6, -2));
    expect(screen.getByText('Gestern fehlt noch')).toBeTruthy();
    expect(screen.getByText('Trag es heute nach, dann bleiben deine 5 Tage.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Serie gefährdet, gestern fehlt noch. 5 Tage in Folge' })).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Gestern nachtragen' })));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/entry/new', params: { date: '2026-09-25' } });
  });

  it('offers to fill in a short gap, oldest day first, until it is put away', async () => {
    const db = await diary(range(-10, -4));
    expect(screen.getByText('3 Tage fehlen')).toBeTruthy();
    expect(screen.getByText('Nachtragen holt deine 10 Tage zurück.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Serie unterbrochen. 0 Tage in Folge' })).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^23\. .* nachtragen$/ })));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/entry/new', params: { date: '2026-09-23' } });
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Später' })));
    expect(screen.queryByText('3 Tage fehlen')).toBeNull();
    expect(screen.queryByRole('button', { name: /in Folge/ })).toBeNull();
    expect(getSettings(db).streak_rescue_dismissed).toBe(today);
    expect(screen.queryByText(BROKEN)).toBeNull();
  });
});

describe('rating card on "Heute"', () => {
  /** One entry for each of the last `days` days, each written on its own day. */
  async function used(days: number) {
    const db = createTestDb();
    const good = listMoods(db).find((m) => m.level === 4)!;
    for (let i = 0; i < days; i += 1) {
      const date = addDaysToDateString(today, -i);
      const { id } = createEntry(db, { date, time: '20:30', mood_id: good.id });
      db.update(entries).set({ created_at: new Date(`${date}T20:30:00`).toISOString() }).where(eq(entries.id, id)).run();
    }
    resetReviewPrompt();
    await use(db);
    await show(<TodayScreen />);
    return db;
  }
  const save = () => act(async () => noteSaveForReview());

  it('asks after a save once entries were written on seven days, not on opening the app', async () => {
    await used(7);
    expect(screen.queryByText('Hilft dir Daylight?')).toBeNull();
    await save();
    expect(screen.getByText('Hilft dir Daylight?')).toBeTruthy();
    expect(screen.getByText('Eine Bewertung im Play Store hilft anderen, die App zu finden.')).toBeTruthy();
    expect(screen.queryByText(BROKEN)).toBeNull();
  });

  it('does not ask after six days of use', async () => {
    await used(6);
    await save();
    expect(screen.queryByText('Hilft dir Daylight?')).toBeNull();
  });

  it('waits while a celebration or the star message is up', async () => {
    await used(7);
    await act(async () => useOverlayStore.getState().request('stars'));
    await save();
    expect(screen.queryByText('Hilft dir Daylight?')).toBeNull();
    await act(async () => useOverlayStore.getState().release('stars'));
    expect(screen.getByText('Hilft dir Daylight?')).toBeTruthy();
  });

  it('"Nicht jetzt" puts it away for good', async () => {
    const db = await used(7);
    await save();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Nicht jetzt' })));
    expect(screen.queryByText('Hilft dir Daylight?')).toBeNull();
    expect(getSettings(db).review_prompt_done).toBe(true);
    await save();
    expect(screen.queryByText('Hilft dir Daylight?')).toBeNull();
  });

  it('"Bewerten" opens the store page and puts it away', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const db = await used(7);
    await save();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Bewerten' })));
    expect(open).toHaveBeenCalledWith(PLAY_STORE_URL);
    expect(getSettings(db).review_prompt_done).toBe(true);
    expect(screen.queryByText('Hilft dir Daylight?')).toBeNull();
    open.mockRestore();
  });

  it('can always be given from "Mehr", which counts as an answer', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const db = createTestDb();
    await use(db);
    await show(<SettingsScreen />);
    await act(async () => fireEvent.press(screen.getByText('Daylight bewerten')));
    expect(open).toHaveBeenCalledWith(PLAY_STORE_URL);
    expect(getSettings(db).review_prompt_done).toBe(true);
    open.mockRestore();
  });
});

describe('switch for the summaries under "Mehr"', () => {
  it('is on by default and turns them off and on again', async () => {
    const db = createTestDb();
    await use(db);
    await show(<SettingsScreen />);
    // The row under "Tagebuch" carries the same name; the switch is the one with a value.
    const toggle = screen.getByRole('switch', { name: 'Zusammenfassungen' });
    expect(toggle.props.value).toBe(true);
    expect(screen.getByRole('button', { name: 'Zusammenfassungen' })).toBeTruthy();
    await act(async () => fireEvent(toggle, 'valueChange', false));
    expect(getSettings(db).summaries_enabled).toBe(false);
    expect(screen.queryByRole('button', { name: 'Zusammenfassungen' })).toBeNull();
    await act(async () => fireEvent(screen.getByRole('switch', { name: 'Zusammenfassungen' }), 'valueChange', true));
    expect(getSettings(db).summaries_enabled).toBe(true);
  });
});

describe('several entries a day on "Heute"', () => {
  /** Entries on a day, as [offset from today, time, note]. */
  async function diary(rows: [number, string, string][]) {
    const db = createTestDb();
    const good = listMoods(db).find((m) => m.level === 4)!;
    for (const [offset, time, note] of rows) createEntry(db, { date: addDaysToDateString(today, offset), time, mood_id: good.id, note });
    await use(db);
    (router.push as jest.Mock).mockClear();
    await show(<TodayScreen />);
    return db;
  }
  const another = () => screen.queryByRole('button', { name: 'Weiterer Eintrag' });
  const notes = () => screen.getAllByText(/^Notiz /).map((node) => node.props.children as string);

  it('shows the mood picker on an empty day and no button for another entry', async () => {
    await diary([]);
    expect(screen.getByText('Na, wie war dein Tag? ☀️')).toBeTruthy();
    expect(another()).toBeNull();
  });

  it('shows the button instead of the picker once the day has an entry, and opens an empty editor', async () => {
    await diary([[0, '08:00', 'Notiz früh']]);
    expect(screen.queryByText('Na, wie war dein Tag? ☀️')).toBeNull();
    await act(async () => fireEvent.press(another()!));
    // No mood handed over: the new entry starts empty.
    expect(router.push).toHaveBeenCalledWith({ pathname: '/entry/new', params: { date: today } });
    expect(screen.queryByText(BROKEN)).toBeNull();
  });

  it('lists the entries of a day with the newest on top, whatever order they were written in', async () => {
    await diary([
      [0, '13:15', 'Notiz mittags'],
      [0, '21:40', 'Notiz abends'],
      [0, '07:05', 'Notiz morgens'],
    ]);
    expect(notes()).toEqual(['Notiz abends', 'Notiz mittags', 'Notiz morgens']);
    // The button stands above the first entry, so nobody has to scroll past all of them.
    const page = JSON.stringify(screen.toJSON());
    expect(page.indexOf('Weiterer Eintrag')).toBeGreaterThan(-1);
    expect(page.indexOf('Weiterer Eintrag')).toBeLessThan(page.indexOf('Notiz abends'));
  });

  it('offers another entry on a past day too, for that day, and none on a day ahead', async () => {
    await diary([[-1, '20:30', 'Notiz gestern']]);
    await act(async () => fireEvent.press(screen.getAllByRole('button', { name: /^Freitag, 25\. September/ })[0]!));
    await act(async () => fireEvent.press(another()!));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/entry/new', params: { date: '2026-09-25' } });
    await act(async () => fireEvent.press(screen.getAllByRole('button', { name: /^Sonntag, 27\. September/ })[0]!));
    expect(another()).toBeNull();
  });
});

describe('reminder times under "Mehr"', () => {
  async function page(times: string[]) {
    const db = createTestDb();
    updateSettings(db, { reminder_enabled: true, reminder_times: times });
    await use(db);
    await show(<RemindersScreen />);
    return db;
  }

  it('shows one time without a way to remove it, and a way to add one', async () => {
    await page(['20:30']);
    expect(screen.getByRole('button', { name: 'Uhrzeit 20:30 ändern' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /entfernen$/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Uhrzeit hinzufügen' })).toBeTruthy();
    expect(screen.getByText('Entfällt, wenn der Tag schon einen Eintrag hat')).toBeTruthy();
  });

  it('lists several times in order, each to change and to remove, and removes one', async () => {
    const db = await page(['21:00', '09:00', '14:00']);
    expect(screen.getAllByRole('button', { name: /^Uhrzeit \d\d:\d\d ändern$/ }).map((node) => node.props.accessibilityLabel)).toEqual([
      'Uhrzeit 09:00 ändern',
      'Uhrzeit 14:00 ändern',
      'Uhrzeit 21:00 ändern',
    ]);
    expect(screen.getByText('Jede Uhrzeit fragt nach einem eigenen Eintrag. Ein Eintrag zählt für die nächstgelegene, die dann entfällt')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Uhrzeit 21:00 entfernen' })));
    expect(getSettings(db)).toMatchObject({ reminder_times: ['09:00', '14:00'], reminder_time: '14:00' });
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Uhrzeit 09:00 entfernen' })));
    expect(getSettings(db).reminder_times).toEqual(['14:00']);
    // The last one stays.
    expect(screen.queryByRole('button', { name: /entfernen$/ })).toBeNull();
    expect(screen.queryByText(BROKEN)).toBeNull();
  });

  it('offers no further time once there are five', async () => {
    await page(['06:00', '09:00', '12:00', '15:00', '18:00']);
    expect(screen.queryByRole('button', { name: 'Uhrzeit hinzufügen' })).toBeNull();
    expect(screen.getAllByRole('button', { name: /entfernen$/ })).toHaveLength(5);
  });
});

describe('pages under "Mehr"', () => {
  it('render without missing texts', async () => {
    await use(createTestDb());
    for (const Page of [OutlookSettingsScreen, RemindersScreen, LockSettingsScreen, PrivacyScreen, AboutScreen]) {
      await show(<Page />);
      expect(screen.queryByText(BROKEN)).toBeNull();
    }
    await show(<RemindersScreen />);
    expect(screen.getByText('Tägliche Erinnerung')).toBeTruthy();
    expect(screen.getByText('20:30')).toBeTruthy();
  });
});
