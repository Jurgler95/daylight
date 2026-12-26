import { act, fireEvent, render, screen } from '@testing-library/react-native';

import '@/lib/i18n';
import type { Database } from '@/db';
import { createEntry, createExperiment, getExperiment, listMoods, setExperimentDays } from '@/db/repositories';
import { createTestDb } from '@/db/testDb';
import { addDaysToDateString, type DateString } from '@/lib/dates';
import { useDataVersion } from '@/lib/store/dataVersion';

import { ExperimentDoneCard } from '../ExperimentDoneCard';

/** The card on "Heute" once an experiment is over. */
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => () => null);
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
let mockDb: Database | null = null;
jest.mock('@/db/client', () => ({ getDb: () => mockDb, DATABASE_NAME: 'test.db' }));

const today = '2026-09-26' as DateString;
let db: Database;

/** Created on `createdOn`, as if the app was used back then. */
function add(title: string, start: string, days: number, createdOn: string, checkIn = false) {
  const created = createExperiment(db, { title, start_date: start, days, check_in: checkIn }, createdOn as DateString);
  useDataVersion.getState().bump();
  return created;
}

beforeEach(() => {
  jest.clearAllMocks();
  db = createTestDb();
  mockDb = db;
  useDataVersion.getState().bump();
});

/** One entry on every day of the span, so both sides of a comparison have enough. */
function entries(from: string, days: number) {
  const mood = listMoods(db)[2]!.id;
  for (let i = 0; i < days; i += 1) createEntry(db, { date: addDaysToDateString(from as DateString, i), time: '20:00', mood_id: mood });
  useDataVersion.getState().bump();
}

describe('the card on "Heute"', () => {
  it('honours the days and points to the comparison, without saying how it turned out', async () => {
    const done = add('Kein Kaffee', '2026-08-26', 28, '2026-08-26');
    entries('2026-07-29', 56);
    await render(<ExperimentDoneCard today={today} />);
    expect(screen.getByText('28 Tage geschafft')).toBeTruthy();
    expect(screen.getByText('„Kein Kaffee“ ist fertig, dein Ergebnis wartet.')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByText('Vergleich ansehen')));
    expect(jest.requireMock('expo-router').router.push).toHaveBeenCalledWith({ pathname: '/experiments/[id]', params: { id: String(done.id) } });
  });

  it('honours the days but promises no result with too few entries', async () => {
    add('Kein Kaffee', '2026-08-26', 28, '2026-08-26');
    await render(<ExperimentDoneCard today={today} />);
    expect(screen.getByText('28 Tage geschafft')).toBeTruthy();
    expect(screen.getByText('„Kein Kaffee“ ist bis zum letzten Tag gelaufen.')).toBeTruthy();
    expect(screen.getByText('Ansehen')).toBeTruthy();
    expect(screen.queryByText(/Ergebnis|Vergleich/)).toBeNull();
  });

  it('stays away for one that was already over when it was created', async () => {
    add('Kein Kaffee', '2026-08-26', 28, today);
    await render(<ExperimentDoneCard today={today} />);
    expect(screen.queryByText(/geschafft/)).toBeNull();
  });

  it('shows only one card, for the one that ended last, and goes away when closed', async () => {
    const older = add('Früh schlafen', '2026-08-20', 28, '2026-08-20');
    const newer = add('Kein Kaffee', '2026-08-26', 28, '2026-08-26');
    await render(<ExperimentDoneCard today={today} />);
    expect(screen.getAllByText(/geschafft/)).toHaveLength(1);
    expect(screen.getByText(/^„Kein Kaffee“/)).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByText('Schließen')));
    expect(getExperiment(db, newer.id)!.result_seen).toBe(true);
    expect(screen.getByText(/^„Früh schlafen“/)).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByText('Schließen')));
    expect(getExperiment(db, older.id)!.result_seen).toBe(true);
    expect(screen.queryByText(/geschafft/)).toBeNull();
  });

  it('stays quiet for one a "no" ended, right away on its start day', async () => {
    const fresh = add('Kein Kaffee', today, 28, today, true);
    setExperimentDays(db, today, { [fresh.id]: false }, today);
    useDataVersion.getState().bump();
    await render(<ExperimentDoneCard today={today} />);
    expect(screen.getByText('„Kein Kaffee“ ist vorbei')).toBeTruthy();
    expect(screen.getByText('Nach 1 Tag beendet. Auch das sagt etwas aus.')).toBeTruthy();
    expect(screen.queryByText(/geschafft/)).toBeNull();
  });
});
