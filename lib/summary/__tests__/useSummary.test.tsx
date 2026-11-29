import { act, renderHook, waitFor } from '@testing-library/react-native';

import type { Database } from '@/db';
import { createEntry, listMoods } from '@/db/repositories';
import { createTestDb } from '@/db/testDb';
import { addDaysToDateString, type DateString } from '@/lib/dates';
import { mutate } from '@/lib/store/dataVersion';

import * as build from '../build';
import { useSummary, useSummaryForCard, useSummaryList } from '../useSummary';

/** The bridge (E13): the model only after the first render, once per key and data version. */
let mockDb: Database | null = null;
jest.mock('@/db/client', () => ({ getDb: () => mockDb, DATABASE_NAME: 'test.db' }));
jest.mock('../build', () => {
  const actual = jest.requireActual('../build');
  return { ...actual, buildSummary: jest.fn(actual.buildSummary) };
});

const today = '2026-12-03' as DateString;
const builds = () => jest.mocked(build.buildSummary).mock.calls.length;

function diary(): Database {
  const db = createTestDb();
  const moods = new Map(listMoods(db).map((mood) => [mood.level, mood.id]));
  for (let i = 0; i < 40; i++) {
    createEntry(db, { date: addDaysToDateString('2026-10-25' as DateString, i), time: '20:00', mood_id: moods.get(i % 9 === 0 ? 5 : 3)!, note: i % 4 ? null : 'Wald' });
  }
  return db;
}

describe('useSummary', () => {
  beforeEach(() => {
    mockDb = diary();
    jest.mocked(build.buildSummary).mockClear();
    mutate(() => undefined);
  });

  it('shows the frame first and the summary after the first render', async () => {
    const { result } = await renderHook(() => useSummary('2026-11', today));
    expect(result.current).toMatchObject({ status: 'loading', period: { key: '2026-11' } });
    expect(builds()).toBe(0);
    await waitFor(() => expect(result.current.status).toBe('ready'));
    if (result.current.status !== 'ready') throw new Error('not ready');
    expect(result.current.summary.kind).toBe('month');
    expect(result.current.links).toEqual([]);
    expect(builds()).toBe(1);
  });

  it('gives a summary already worked out in this data version back at once, and works it out again after a write', async () => {
    const first = await renderHook(() => useSummary('2026-11', today));
    await waitFor(() => expect(first.result.current.status).toBe('ready'));
    const second = await renderHook(() => useSummary('2026-11', today));
    expect(second.result.current.status).toBe('ready');
    expect(builds()).toBe(1);
    await act(async () => mutate(() => undefined));
    await waitFor(() => expect(builds()).toBe(2));
  });

  it('works out again when the hidden days change', async () => {
    const { result, rerender } = await renderHook(({ hidden }: { hidden: ReadonlySet<string> }) => useSummary('2026-11', today, hidden), {
      initialProps: { hidden: new Set<string>() },
    });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await rerender({ hidden: new Set(['2026-11-01']) });
    await waitFor(() => expect(builds()).toBe(2));
  });

  it('reports a key that is no summary', async () => {
    const { result } = await renderHook(() => useSummary('2026-12', today));
    await waitFor(() => expect(result.current.status).toBe('missing'));
    const bad = await renderHook(() => useSummary('nope', today));
    await waitFor(() => expect(bad.result.current).toEqual({ status: 'missing', period: null }));
    expect(builds()).toBe(0);
  });
});

describe('list and card', () => {
  beforeEach(() => {
    mockDb = diary();
    jest.mocked(build.buildSummary).mockClear();
    mutate(() => undefined);
  });

  it('come from the entry days alone, without a model', async () => {
    const list = await renderHook(() => useSummaryList(today));
    expect(list.result.current.map((period) => period.key)).toEqual(['2026-11', '2026-10']);
    const card = await renderHook(() => useSummaryForCard(today, null));
    expect(card.result.current?.key).toBe('2026-11');
    expect(builds()).toBe(0);
  });
});
