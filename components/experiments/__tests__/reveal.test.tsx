import { act, fireEvent, render, screen } from '@testing-library/react-native';

import '@/lib/i18n';
import type { Database } from '@/db';
import { createEntry, createExperiment, getExperiment, listMoods, setExperimentDays } from '@/db/repositories';
import { createTestDb } from '@/db/testDb';
import { addDaysToDateString, type DateString } from '@/lib/dates';
import { haptics } from '@/lib/haptics';
import { useLockStore } from '@/lib/lock/store';
import { useDataVersion } from '@/lib/store/dataVersion';
import { useOverlayStore } from '@/lib/store/overlays';
import { useSettingsStore } from '@/lib/store/settingsStore';

import ExperimentDetailScreen from '../../../app/experiments/[id]';
import { FILL_MS, REVEAL_DELAY_MS, REVEAL_MS } from '../ExperimentReveal';

/** The celebration on the first look at a self-experiment that reached its last day: once, seen by somebody, skippable. */
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
let mockReduced = false;
jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: () => mockReduced }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native-keyboard-controller', () => ({ KeyboardAwareScrollView: require('react-native').ScrollView }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => () => null);
let mockParams: Record<string, string> = {};
let mockFocused = true;
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
  usePathname: () => '/',
  useIsFocused: () => mockFocused,
}));
let mockDb: Database | null = null;
jest.mock('@/db/client', () => ({ getDb: () => mockDb, DATABASE_NAME: 'test.db' }));
jest.mock('@/lib/dates/useToday', () => ({ useToday: () => '2026-09-26' }));

const today = '2026-09-26' as DateString;
const COMPARISON = /^Im Selbstversuch lag deine Stimmung/;
let db: Database;
let celebrate: jest.SpyInstance;
let confirm: jest.SpyInstance;

const day = (from: string, offset: number) => addDaysToDateString(from as DateString, offset);
const seen = (id: number) => getExperiment(db, id)!.result_seen;
const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

/** Ran for 28 days and ended yesterday, created on its first day. */
function finished({ checkIn = false, diary = true } = {}) {
  const created = createExperiment(db, { title: 'Kein Kaffee', start_date: '2026-08-29', days: 28, check_in: checkIn }, '2026-08-29' as DateString);
  if (diary) {
    const moods = listMoods(db);
    for (let i = 0; i < 56; i += 1) createEntry(db, { date: day('2026-08-01', i), time: '20:00', mood_id: moods[1 + (i % 3)]!.id });
  }
  useDataVersion.getState().bump();
  return created;
}

async function open(id: number) {
  mockParams = { id: String(id) };
  const view = await render(<ExperimentDetailScreen />);
  await pass(REVEAL_DELAY_MS);
  return view;
}

beforeEach(() => {
  jest.useFakeTimers();
  mockReduced = false;
  mockFocused = true;
  db = createTestDb();
  mockDb = db;
  useLockStore.setState({ locked: false, leftAt: null });
  useOverlayStore.setState({ waiting: [], dialogOpen: false, celebration: null });
  useDataVersion.getState().bump();
  useSettingsStore.getState().load();
  celebrate = jest.spyOn(haptics, 'celebrate').mockImplementation(() => undefined);
  confirm = jest.spyOn(haptics, 'confirm').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('the first look at a finished self-experiment', () => {
  it('celebrates the days first and then shows the comparison, once only', async () => {
    const { id } = finished();
    const view = await open(id);
    expect(screen.getByText('28 Tage geschafft')).toBeTruthy();
    expect(screen.queryByText(COMPARISON)).toBeNull();
    // Kept as seen from the start: leaving in the middle does not bring it back.
    expect(seen(id)).toBe(true);
    await pass(FILL_MS);
    expect(celebrate).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(COMPARISON)).toBeNull();
    await pass(REVEAL_MS - FILL_MS);
    expect(screen.getByText(COMPARISON)).toBeTruthy();
    expect(screen.getByText('28 Tage geschafft')).toBeTruthy();
    expect(screen.queryByTestId('skip-reveal')).toBeNull();

    await act(async () => view.unmount());
    await open(id);
    expect(screen.queryByText('28 Tage geschafft')).toBeNull();
    expect(screen.getByText(COMPARISON)).toBeTruthy();
    expect(celebrate).toHaveBeenCalledTimes(1);
  });

  it('names the days answered with yes, and leaves them out without any', async () => {
    const { id } = finished({ checkIn: true });
    for (let i = 0; i < 27; i += 1) setExperimentDays(db, day('2026-08-29', i), { [id]: true }, day('2026-08-29', i));
    useDataVersion.getState().bump();
    const view = await open(id);
    expect(screen.getByText('An 27 Tagen mit Ja beantwortet')).toBeTruthy();
    await act(async () => view.unmount());

    db = createTestDb();
    mockDb = db;
    useDataVersion.getState().bump();
    await open(finished({ checkIn: true }).id);
    expect(screen.getByText('28 Tage geschafft')).toBeTruthy();
    expect(screen.queryByText(/mit Ja beantwortet/)).toBeNull();
  });

  it('ends with a tap, without the vibration that was still to come', async () => {
    const { id } = finished();
    await open(id);
    await act(async () => fireEvent.press(screen.getByTestId('skip-reveal', { includeHiddenElements: true })));
    expect(screen.getByText(COMPARISON)).toBeTruthy();
    await pass(REVEAL_MS);
    expect(celebrate).not.toHaveBeenCalled();
  });

  it('shows everything at once with reduced motion', async () => {
    mockReduced = true;
    const { id } = finished();
    await open(id);
    expect(screen.getByText('28 Tage geschafft')).toBeTruthy();
    expect(screen.getByText(COMPARISON)).toBeTruthy();
    expect(confirm).toHaveBeenCalledTimes(1);
    await pass(REVEAL_MS);
    expect(celebrate).not.toHaveBeenCalled();
    expect(seen(id)).toBe(true);
  });

  it('waits behind the app lock, and until a delayed lock had its chance to close', async () => {
    useLockStore.setState({ locked: true });
    const { id } = finished();
    await open(id);
    await pass(REVEAL_MS * 2);
    expect(seen(id)).toBe(false);
    expect(celebrate).not.toHaveBeenCalled();
    await act(async () => useLockStore.setState({ locked: false, leftAt: 1 }));
    await pass(REVEAL_MS * 2);
    expect(seen(id)).toBe(false);
    await act(async () => useLockStore.setState({ leftAt: null }));
    await pass(REVEAL_DELAY_MS);
    expect(seen(id)).toBe(true);
    await pass(REVEAL_MS);
    expect(celebrate).toHaveBeenCalledTimes(1);
    expect(screen.getByText(COMPARISON)).toBeTruthy();
  });

  it.each([
    ['a sheet left open on "Heute"', { waiting: ['whatsNew' as const] }, { waiting: [] }],
    ['the question about a started entry', { dialogOpen: true }, { dialogOpen: false }],
  ])('waits below %s and follows once it is gone', async (_, over, gone) => {
    useOverlayStore.setState(over);
    const { id } = finished();
    await open(id);
    await pass(REVEAL_MS * 2);
    expect(seen(id)).toBe(false);
    expect(celebrate).not.toHaveBeenCalled();
    await act(async () => useOverlayStore.setState(gone));
    // Answering it may lead to another screen: nothing is spent right away.
    expect(seen(id)).toBe(false);
    await pass(REVEAL_DELAY_MS);
    expect(seen(id)).toBe(true);
    await pass(REVEAL_MS);
    expect(celebrate).toHaveBeenCalledTimes(1);
    expect(screen.getByText(COMPARISON)).toBeTruthy();
  });

  it('starts with a tap on the page should a cover never report that it is gone', async () => {
    useOverlayStore.setState({ dialogOpen: true });
    const { id } = finished();
    await open(id);
    await act(async () => fireEvent.press(screen.getByTestId('skip-reveal', { includeHiddenElements: true })));
    expect(seen(id)).toBe(true);
    await pass(REVEAL_MS);
    expect(screen.getByText(COMPARISON)).toBeTruthy();
  });

  it('waits below another screen', async () => {
    mockFocused = false;
    const { id } = finished();
    await open(id);
    await pass(REVEAL_MS);
    expect(seen(id)).toBe(false);
  });

  it('honours the days with too few entries for a comparison', async () => {
    const { id } = finished({ diary: false });
    await open(id);
    await pass(REVEAL_MS);
    expect(screen.getByText('28 Tage geschafft')).toBeTruthy();
    expect(screen.getByText(/^Vor dem Beginn gibt es keine Einträge/)).toBeTruthy();
  });

  it('stays quiet for one a "no" ended early', async () => {
    const { id } = finished({ checkIn: true });
    setExperimentDays(db, '2026-09-10' as DateString, { [id]: false }, '2026-09-10' as DateString);
    useDataVersion.getState().bump();
    await open(id);
    expect(screen.getByText('Nach 12 Tagen beendet. Auch das sagt etwas aus.')).toBeTruthy();
    expect(screen.queryByText(/geschafft/)).toBeNull();
    expect(seen(id)).toBe(true);
    await pass(REVEAL_MS);
    expect(celebrate).not.toHaveBeenCalled();
  });
});
