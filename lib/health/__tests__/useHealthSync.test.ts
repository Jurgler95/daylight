import type { Database } from '@/db';
import { createEntry } from '@/db/repositories/entries';
import { countHealthDays } from '@/db/repositories/health';
import { updateSettings } from '@/db/repositories/settings';
import { createTestDb } from '@/db/testDb';
import { addDaysToDateString } from '@/lib/dates';
import { useDataVersion } from '@/lib/store/dataVersion';
import { useSettingsStore } from '@/lib/store/settingsStore';

import { HEALTH_REFRESH_MS, runHealthSync } from '../useHealthSync';

/** A backfill of a year re-reads the screens a few times, not once for every month. */
let mockDb: Database | null = null;
jest.mock('@/db/client', () => ({ getDb: () => mockDb, DATABASE_NAME: 'test.db' }));
jest.mock('../client', () => ({
  grantedTypes: async () => new Set(['Steps']),
  readHealthDays: async (from: string, to: string) => {
    const { addDaysToDateString: next } = jest.requireActual('@/lib/dates') as typeof import('@/lib/dates');
    const days = [];
    for (let day = from; day <= to; day = next(day as never, 1)) days.push({ date: day, steps: 5000, sleep_minutes: null, resting_hr: null, exercise_minutes: null });
    return days;
  },
}));

describe('runHealthSync', () => {
  beforeEach(() => {
    mockDb = createTestDb();
    updateSettings(mockDb, { health_enabled: true });
    useSettingsStore.getState().load();
  });

  afterEach(() => jest.restoreAllMocks());

  it('re-reads the screens at most every few seconds during a long backfill, and once at the end', async () => {
    // A diary of more than a year: the backfill reads about fourteen months.
    createEntry(mockDb!, { date: addDaysToDateString(new Date().toISOString().slice(0, 10) as never, -400), time: '20:00', mood_id: 3 });
    // Every month takes a second to read.
    let clock = 1_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => (clock += 1000));
    const bumps: number[] = [];
    const unsubscribe = useDataVersion.subscribe(() => bumps.push(clock));
    try {
      expect(await runHealthSync(true)).toBe('done');
    } finally {
      unsubscribe();
    }
    expect(countHealthDays(mockDb!)).toBeGreaterThan(400);
    expect(bumps.length).toBeGreaterThanOrEqual(2);
    expect(bumps.length).toBeLessThan(8);
    for (let i = 1; i < bumps.length - 1; i++) expect(bumps[i]! - bumps[i - 1]!).toBeGreaterThanOrEqual(HEALTH_REFRESH_MS);
    // The settings the screens show are those of the finished sync.
    expect(useSettingsStore.getState().settings?.health_last_sync_at).toBeTruthy();
  });
});
