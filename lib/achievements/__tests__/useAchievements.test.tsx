import { renderHook } from '@testing-library/react-native';

import type { Database } from '@/db';
import { addTemplate, createActivity, listGroups } from '@/db/repositories';
import { createTestDb } from '@/db/testDb';
import { today } from '@/lib/dates';
import { useDataVersion } from '@/lib/store/dataVersion';
import { useSettingsStore } from '@/lib/store/settingsStore';

import { useAchievements } from '../useAchievements';

/** Own activities against a real database: what the hook hands over about templates and announced stars. */
let mockDb: Database | null = null;
jest.mock('@/db/client', () => ({ getDb: () => mockDb, DATABASE_NAME: 'test.db' }));

async function custom(): Promise<{ best: number; stars: number }> {
  useDataVersion.getState().bump();
  const { result, unmount } = await renderHook(() => useAchievements(today()));
  const { best, stars } = result.current.find((achievement) => achievement.key === 'custom')!;
  await unmount();
  return { best, stars };
}

describe('useAchievements', () => {
  it('leaves activities from a template out of the own ones, but keeps a star already announced', async () => {
    const db = createTestDb();
    mockDb = db;
    useSettingsStore.getState().load();
    addTemplate(db, 'food', ['cooked', 'coffee', 'tea', 'sweets', 'alcohol']);
    expect(await custom()).toEqual({ best: 0, stars: 0 });
    createActivity(db, { group_id: listGroups(db)[0]!.id, name: 'Töpfern' });
    expect(await custom()).toEqual({ best: 1, stars: 1 });
    useSettingsStore.getState().update({ achievements_seen: JSON.stringify({ custom: 2 }) });
    expect(await custom()).toEqual({ best: 5, stars: 2 });
  });
});
