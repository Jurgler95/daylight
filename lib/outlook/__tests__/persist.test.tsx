import { act, renderHook, waitFor } from '@testing-library/react-native';
import Constants from 'expo-constants';

import type { Database } from '@/db';
import { createTestDb } from '@/db/testDb';
import type { DateString } from '@/lib/dates';
import { generateSample } from '@/lib/dev/generateSample';
import { applySample } from '@/lib/dev/sample';
import { useDataVersion } from '@/lib/store/dataVersion';

import { clearResults, readResult, setResultStorage, signatureKey, writeResult, type ResultStorage } from '../persist';
import { backtestIdle, resetBacktest, useOutlook } from '../useOutlook';

let mockDb: Database | null = null;
jest.mock('@/db/client', () => ({ getDb: () => mockDb, DATABASE_NAME: 'test.db' }));

const today = '2026-09-26' as DateString;

/** A storage in memory that counts its writes, standing in for the cache file. */
function memoryStorage(): ResultStorage & { text: string | null; writes: number } {
  const storage = {
    text: null as string | null,
    writes: 0,
    read: () => storage.text,
    write: (text: string) => {
      storage.text = text;
      storage.writes += 1;
    },
  };
  return storage;
}

afterEach(() => {
  setResultStorage(null);
  clearResults();
});

describe('stored outlook results', () => {
  it('come back for the same signature only, and the file holds no diary text', () => {
    const storage = memoryStorage();
    setResultStorage(storage);
    clearResults();
    writeResult('backtest', '2026-09-25:4:1,2|2026-09-26:3:', { origins: 1 }, 1);
    expect(readResult('backtest', '2026-09-25:4:1,2|2026-09-26:3:')).toEqual({ origins: 1 });
    expect(readResult('backtest', '2026-09-25:4:1,2|2026-09-26:4:')).toBeNull();
    expect(readResult('tomorrow', '2026-09-25:4:1,2|2026-09-26:3:')).toBeNull();
    expect(storage.text).not.toContain('2026-09-25');
    expect(signatureKey('a')).not.toBe(signatureKey('b'));
  });

  it('keep only the newest few per kind, as many as the caller asks for', () => {
    setResultStorage(memoryStorage());
    clearResults();
    for (const n of [1, 2, 3]) writeResult('tomorrow', `s${n}`, n, 2);
    writeResult('backtest', 'a', 'a', 1);
    writeResult('backtest', 'b', 'b', 1);
    expect([1, 2, 3].map((n) => readResult('tomorrow', `s${n}`))).toEqual([null, 2, 3]);
    expect([readResult('backtest', 'a'), readResult('backtest', 'b')]).toEqual([null, 'b']);
  });

  it('are not used after an app update, even for the same diary', () => {
    setResultStorage(memoryStorage());
    clearResults();
    const config = Constants.expoConfig!;
    const before = config.version;
    try {
      config.version = '1.2.2';
      writeResult('backtest', 'same diary', 'old model', 1);
      expect(readResult('backtest', 'same diary')).toBe('old model');
      config.version = '1.2.3';
      expect(readResult('backtest', 'same diary')).toBeNull();
    } finally {
      config.version = before;
    }
  });

  it('are gone after clearing, on disk too', () => {
    const storage = memoryStorage();
    setResultStorage(storage);
    writeResult('backtest', 'x', 1, 1);
    clearResults();
    expect(readResult('backtest', 'x')).toBeNull();
    expect(storage.text).toBe('{}');
  });

  it('let the outlook skip the backtest on the next start with the same diary', async () => {
    const storage = memoryStorage();
    setResultStorage(storage);
    mockDb = createTestDb();
    applySample(mockDb, generateSample({ seed: 42, today, days: 120 }));
    await act(async () => useDataVersion.getState().bump());

    // First start: computed in slices, then written.
    const first = await renderHook(() => useOutlook(today));
    await waitFor(() => expect(first.result.current.outlook).not.toBeNull(), { timeout: 15000 });
    const computed = first.result.current.outlook;
    await first.unmount();
    expect(storage.writes).toBeGreaterThan(0);

    // Next start: nothing in memory, the file as the first start left it.
    const saved = storage.text;
    await act(async () => resetBacktest());
    storage.text = saved;
    setResultStorage(storage);
    const second = await renderHook(() => useOutlook(today));
    expect(backtestIdle()).toBe(true);
    expect(second.result.current.outlook).toEqual(computed);
    await second.unmount();
  }, 30000);
});
