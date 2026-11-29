import { act, renderHook } from '@testing-library/react-native';

import type { Database } from '@/db';
import { createEntry, getSettings, listMoods } from '@/db/repositories';
import { createTestDb } from '@/db/testDb';
import { addDaysToDateString, today } from '@/lib/dates';
import { useDataVersion } from '@/lib/store/dataVersion';
import { useSettingsStore } from '@/lib/store/settingsStore';

import { parseSeen, seenOf } from '../news';
import { useAchievements } from '../useAchievements';
import { useStarNews } from '../useStarNews';

/** The star message against a real database, with "Serie und Erfolge" on and off. */
let mockDb: Database | null = null;
jest.mock('@/db/client', () => ({ getDb: () => mockDb, DATABASE_NAME: 'test.db' }));
jest.mock('expo-router', () => ({ usePathname: () => '/' }));

/** A diary with a week of entries whose stars were announced up to the first day, so the rest is news. */
async function setup() {
  const db = createTestDb();
  const mood = listMoods(db)[0]!.id;
  mockDb = db;
  createEntry(db, { date: addDaysToDateString(today(), -7), time: '20:30', mood_id: mood });
  useDataVersion.getState().bump();
  useSettingsStore.getState().load();
  const { result, unmount } = await renderHook(() => useAchievements(today()));
  useSettingsStore.getState().update({ achievements_seen: JSON.stringify(seenOf(result.current)) });
  await unmount();
  for (let offset = -6; offset <= 0; offset++) createEntry(db, { date: addDaysToDateString(today(), offset), time: '20:30', mood_id: mood });
  useDataVersion.getState().bump();
  return db;
}

describe('useStarNews', () => {
  it('announces new stars while switched on', async () => {
    await setup();
    const { result } = await renderHook(() => useStarNews());
    expect(result.current.news).not.toBeNull();
  });

  it('switched off: announces nothing and counts the stars as seen, so switching back on stays quiet', async () => {
    const db = await setup();
    useSettingsStore.getState().update({ streaks_enabled: false });
    const { result, rerender } = await renderHook(() => useStarNews());
    expect(result.current.news).toBeNull();
    const { result: achievements, unmount } = await renderHook(() => useAchievements(today()));
    await unmount();
    expect(parseSeen(getSettings(db).achievements_seen)).toEqual(parseSeen(JSON.stringify(seenOf(achievements.current))));

    await act(async () => useSettingsStore.getState().update({ streaks_enabled: true }));
    await rerender({});
    expect(result.current.news).toBeNull();
  });
});
