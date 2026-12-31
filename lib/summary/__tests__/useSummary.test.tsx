import { act, renderHook, waitFor } from '@testing-library/react-native';

import type { Database } from '@/db';
import { addTemplate, createActivity, createEntry, createGroup, listActivities, listMoods, listSummaryHiddenDays, updateActivity } from '@/db/repositories';
import { createTestDb } from '@/db/testDb';
import { addDaysToDateString, type DateString } from '@/lib/dates';
import { resetLinks } from '@/lib/insights/useLinks';
import { mutate } from '@/lib/store/dataVersion';
import { useSettingsStore } from '@/lib/store/settingsStore';

import * as build from '../build';
import { hideFromSummaries, markSummarySeen, showInSummaries } from '../stored';
import { readSummary, readSummarySource, useSummary, useSummaryForCard, useSummaryList } from '../useSummary';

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

  afterEach(() => jest.useRealTimers());

  it('shows the frame first and the summary after the first render', async () => {
    // Fake timers: the model waits for a timeout, which a busy machine could otherwise run inside act.
    jest.useFakeTimers();
    const { result } = await renderHook(() => useSummary('2026-11', today));
    expect(result.current).toMatchObject({ status: 'loading', period: { key: '2026-11' } });
    expect(builds()).toBe(0);
    await act(async () => jest.runOnlyPendingTimers());
    if (result.current.status !== 'ready') throw new Error('not ready');
    expect(result.current.summary.kind).toBe('month');
    expect(result.current.links).toEqual([]);
    expect(builds()).toBe(1);
  });

  it('tells which activities a template made, and no longer once one has another icon', () => {
    const db = mockDb!;
    addTemplate(db, 'food', ['cooked', 'coffee']);
    const [cooked, coffee] = listActivities(db);
    updateActivity(db, coffee!.id, { icon: 'star-outline' });
    mutate(() => undefined);
    const { templateActivityIds } = readSummarySource(today, { streaksEnabled: true, healthEnabled: false });
    expect(templateActivityIds).toEqual(new Set([cooked!.id]));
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

  it('keeps the last summary after a write until the new one is there, instead of the frame', async () => {
    const seen: string[] = [];
    const { result } = await renderHook(() => {
      const state = useSummary('2026-11', today);
      seen.push(state.status);
      return state;
    });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const before = result.current;
    seen.length = 0;
    await act(async () => hideFromSummaries('2026-11-02'));
    await waitFor(() => expect(builds()).toBe(2));
    await waitFor(() => expect(result.current).not.toBe(before));
    expect(result.current.status).toBe('ready');
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((status) => status === 'ready')).toBe(true);
  });

  it('shows the frame again for another summary', async () => {
    const { result, rerender } = await renderHook(({ key }: { key: string }) => useSummary(key, today), { initialProps: { key: '2026-11' } });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    jest.useFakeTimers();
    await rerender({ key: '2026-10' });
    expect(result.current).toMatchObject({ status: 'loading', period: { key: '2026-10' } });
    await act(async () => jest.runOnlyPendingTimers());
    expect(result.current.status).toBe('ready');
  });

  it('reads the hidden days from their table and works out again when one is hidden or shown', async () => {
    const timeline = (state: ReturnType<typeof useSummary>) => (state.status === 'ready' && state.summary.kind === 'month' ? state.summary.timeline.map((day) => day.date) : []);
    const { result } = await renderHook(() => useSummary('2026-11', today));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const first = timeline(result.current)[0]!;
    expect(first).toBeDefined();
    await act(async () => hideFromSummaries(first));
    await waitFor(() => expect(builds()).toBe(2));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(timeline(result.current)).not.toContain(first);
    expect(listSummaryHiddenDays(mockDb!)).toEqual([first]);
    await act(async () => showInSummaries(first));
    await waitFor(() => expect(builds()).toBe(3));
    await waitFor(() => expect(timeline(result.current)).toContain(first));
    expect(listSummaryHiddenDays(mockDb!)).toEqual([]);
  });

  it('reports a key that is no summary', async () => {
    const { result } = await renderHook(() => useSummary('2026-12', today));
    await waitFor(() => expect(result.current.status).toBe('missing'));
    const bad = await renderHook(() => useSummary('nope', today));
    await waitFor(() => expect(bad.result.current).toEqual({ status: 'missing', period: null }));
    expect(builds()).toBe(0);
  });
});

describe('useSummary for a year', () => {
  beforeEach(() => {
    mockDb = diary();
    jest.mocked(build.buildSummary).mockClear();
    resetLinks();
    mutate(() => undefined);
  });

  it('adds the links of the running year once useLinks has them', async () => {
    const links: (unknown[] | null)[] = [];
    const { result } = await renderHook(() => {
      const state = useSummary('2026', '2026-12-21' as DateString);
      if (state.status === 'ready') links.push(state.links);
      return state;
    });
    await waitFor(() => expect(result.current.status === 'ready' && Array.isArray(result.current.links)).toBe(true));
    if (result.current.status !== 'ready') throw new Error('not ready');
    expect(result.current.summary.kind).toBe('year');
    // First the model alone, then the links join.
    expect(links[0]).toBeNull();
  });

  it('leaves the links out of an older year, whose window they do not cover', async () => {
    const links: (unknown[] | null)[] = [];
    const { result } = await renderHook(() => {
      const state = useSummary('2026', '2028-01-05' as DateString);
      if (state.status === 'ready') links.push(state.links);
      return state;
    });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    // Empty from the start: useLinks is never asked.
    expect(links.every((value) => Array.isArray(value) && value.length === 0)).toBe(true);
  });

  it('works the year out again when streaks or health are turned on or off', async () => {
    useSettingsStore.getState().load();
    const { result } = await renderHook(() => useSummary('2026', '2026-12-21' as DateString));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(builds()).toBe(1);
    await act(async () => useSettingsStore.getState().update({ streaks_enabled: false }));
    await waitFor(() => expect(builds()).toBe(2));
    await act(async () => useSettingsStore.getState().update({ health_enabled: true }));
    await waitFor(() => expect(builds()).toBe(3));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await act(async () => useSettingsStore.getState().update({ streaks_enabled: true, health_enabled: false }));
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
    const card = await renderHook(() => useSummaryForCard(today));
    expect(card.result.current?.key).toBe('2026-11');
    expect(builds()).toBe(0);
  });

  it('take the seen summary from the settings and leave the card out while the summaries are off', async () => {
    useSettingsStore.getState().load();
    const card = await renderHook(() => useSummaryForCard(today));
    expect(card.result.current?.key).toBe('2026-11');
    // An older summary opened from the list leaves the card alone.
    await act(async () => markSummarySeen('2026-10', today));
    expect(useSettingsStore.getState().settings?.summary_seen ?? null).toBeNull();
    expect(card.result.current?.key).toBe('2026-11');
    await act(async () => markSummarySeen('2026-11', today));
    expect(useSettingsStore.getState().settings?.summary_seen).toBe('2026-11');
    expect(card.result.current).toBeNull();
    await act(async () => markSummarySeen('2026-10', today));
    expect(useSettingsStore.getState().settings?.summary_seen).toBe('2026-11');
    expect(card.result.current).toBeNull();
    await act(async () => useSettingsStore.getState().update({ summary_seen: null, summaries_enabled: false }));
    expect(card.result.current).toBeNull();
    await act(async () => useSettingsStore.getState().update({ summaries_enabled: true }));
    expect(card.result.current?.key).toBe('2026-11');
  });
});

describe('the card of a year', () => {
  beforeEach(() => {
    mockDb = diary();
    mutate(() => undefined);
    useSettingsStore.getState().load();
  });
  afterEach(async () => {
    await act(async () => useSettingsStore.getState().update({ summary_seen: null }));
  });

  it('comes again for the finished year in January after "bisher" was opened in December (E15)', async () => {
    const december = await renderHook(() => useSummaryForCard('2026-12-21' as DateString));
    expect(december.result.current?.key).toBe('2026');
    await act(async () => markSummarySeen('2026', '2026-12-21' as DateString));
    expect(useSettingsStore.getState().settings?.summary_seen).toBe('2026~');
    expect(december.result.current).toBeNull();
    const january = await renderHook(() => useSummaryForCard('2027-01-03' as DateString));
    expect(january.result.current?.key).toBe('2026');
    await act(async () => markSummarySeen('2026', '2027-01-03' as DateString));
    expect(useSettingsStore.getState().settings?.summary_seen).toBe('2026');
    expect(january.result.current).toBeNull();
  });
});

describe('speed after a write (E13)', () => {
  it('reads a three year diary with several entries a day from the database and builds its year in time', () => {
    const db = createTestDb();
    const moods = new Map(listMoods(db).map((mood) => [mood.level, mood.id]));
    const group = createGroup(db, 'Alltag');
    const activities = Array.from({ length: 14 }, (_, i) => createActivity(db, { group_id: group.id, name: `Aktivität ${i}` }).id);
    const note = 'Heute mit Freunden im Park gewesen, danach etwas Arbeit am Projekt und abends lange gelesen. '.repeat(4);
    db.transaction((tx) => {
      for (let i = 0; i < 3 * 365; i++) {
        const date = addDaysToDateString('2024-01-01' as DateString, i);
        for (let k = 0; k < 3; k++) {
          createEntry(tx as unknown as Database, { date, time: `${10 + k * 4}:00`, mood_id: moods.get(1 + ((i * 7 + k * 3) % 5))!, note: k === 0 ? `${note}${i % 50}` : null, activity_ids: [activities[i % 4]!, activities[4 + (i % 7)]!, activities[11 + k]!] });
        }
      }
    });
    mockDb = db;
    const options = { streaksEnabled: true, healthEnabled: false };
    const end = '2026-12-30' as DateString;
    // Warm up the code paths once, as a screen opened before would have.
    readSummary('2025', end, options);
    // The fastest of five runs, each after a write: every cache is gone, the source is read again
    // from the database. A busy machine (other Jest workers) slows single runs, not all of them.
    const times: number[] = [];
    for (let run = 0; run < 5; run++) {
      mutate(() => undefined);
      const started = performance.now();
      const summary = readSummary('2026', end, options);
      times.push(performance.now() - started);
      expect(summary?.kind).toBe('year');
    }
    // About 40 ms here; the database read comes on top of the model, so a little more room than the 100 ms of the model alone.
    expect(Math.min(...times)).toBeLessThan(150);
  });
});
