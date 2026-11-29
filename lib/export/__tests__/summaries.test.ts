import {
  createEntry,
  deleteEntry,
  listEntries,
  getSettings,
  hideSummaryDay,
  listMoods,
  listSummaryHiddenDays,
  showSummaryDay,
  updateSettings,
} from '@/db/repositories';
import { deleteAllData } from '@/db/repositories/maintenance';
import { createTestDb } from '@/db/testDb';

import { applyImport, buildExport, parseImport, previewImport } from '../index';

/** The summaries in the JSON backup: the switch and the hidden days travel, the summary last seen does not. */
function journal(hidden: string[], enabled = true) {
  const db = createTestDb();
  createEntry(db, { date: '2026-11-01', time: '20:00', mood_id: listMoods(db)[0]!.id });
  for (const date of hidden) hideSummaryDay(db, date);
  updateSettings(db, { summaries_enabled: enabled, summary_seen: '2026-10' });
  return db;
}

/** A backup from before the summaries: neither the switch nor the list. */
function olderBackup(db: ReturnType<typeof createTestDb>): string {
  const payload = buildExport(db, '1.1.4', 'X');
  const { summary_hidden_days: _h, ...rest } = payload;
  const { summaries_enabled: _e, ...settings } = rest.settings;
  return JSON.stringify({ ...rest, settings });
}

describe('repository of hidden days', () => {
  it('hides a day once, lists them by date and shows a day again', () => {
    const db = createTestDb();
    hideSummaryDay(db, '2026-11-12');
    hideSummaryDay(db, '2026-03-02');
    hideSummaryDay(db, '2026-11-12');
    expect(listSummaryHiddenDays(db)).toEqual(['2026-03-02', '2026-11-12']);
    showSummaryDay(db, '2026-11-12');
    showSummaryDay(db, '2026-01-01');
    expect(listSummaryHiddenDays(db)).toEqual(['2026-03-02']);
    expect(() => hideSummaryDay(db, '12.11.2026')).toThrow();
  });

  it('go with "Alle Daten löschen", and the switch is on again', () => {
    const db = journal(['2026-11-01'], false);
    deleteAllData(db);
    expect(listSummaryHiddenDays(db)).toEqual([]);
    expect(getSettings(db)).toMatchObject({ summaries_enabled: true, summary_seen: null });
  });

  it('a day stays hidden when its entries go', () => {
    const db = journal(['2026-11-01']);
    for (const entry of listEntries(db)) deleteEntry(db, entry.id);
    expect(listEntries(db)).toEqual([]);
    expect(listSummaryHiddenDays(db)).toEqual(['2026-11-01']);
  });
});

describe('summaries in the JSON backup', () => {
  it('export holds the switch and the hidden days, not the summary last seen', () => {
    const payload = buildExport(journal(['2026-11-01', '2026-02-14'], false), '1', 'X');
    expect(payload.settings.summaries_enabled).toBe(false);
    expect('summary_seen' in payload.settings).toBe(false);
    expect(payload.summary_hidden_days?.map((day) => day.date)).toEqual(['2026-02-14', '2026-11-01']);
    expect(payload.summary_hidden_days?.[0]?.created_at).toEqual(expect.any(String));
  });

  it('replace takes the list and the switch of the backup and keeps the summary seen here', () => {
    const backup = buildExport(journal(['2026-02-14', '2026-11-01'], false), '1', 'X');
    const db = journal(['2026-05-05']);
    updateSettings(db, { summary_seen: '2026-11' });
    applyImport(db, parseImport(JSON.stringify(backup)), 'replace');
    expect(listSummaryHiddenDays(db)).toEqual(['2026-02-14', '2026-11-01']);
    expect(getSettings(db)).toMatchObject({ summaries_enabled: false, summary_seen: '2026-11' });
    expect(buildExport(db, '1', 'X')).toEqual(backup);
  });

  it('replace with an empty list leaves no day hidden', () => {
    const backup = buildExport(journal([]), '1', 'X');
    expect(backup.summary_hidden_days).toEqual([]);
    const db = journal(['2026-05-05']);
    applyImport(db, parseImport(JSON.stringify(backup)), 'replace');
    expect(listSummaryHiddenDays(db)).toEqual([]);
  });

  it('merge keeps both lists and leaves the switch here as it is', () => {
    const backup = buildExport(journal(['2026-02-14', '2026-11-01'], true), '1', 'X');
    const db = journal(['2026-05-05', '2026-11-01'], false);
    applyImport(db, parseImport(JSON.stringify(backup)), 'merge');
    expect(listSummaryHiddenDays(db)).toEqual(['2026-02-14', '2026-05-05', '2026-11-01']);
    expect(getSettings(db)).toMatchObject({ summaries_enabled: false, summary_seen: '2026-10' });
  });

  it('an older backup without them leaves the switch and the list alone, in both ways', () => {
    for (const mode of ['replace', 'merge'] as const) {
      const older = olderBackup(journal(['2026-02-14'], true));
      const db = journal(['2026-05-05'], false);
      const payload = parseImport(older);
      expect(payload.summary_hidden_days).toBeUndefined();
      expect(payload.settings.summaries_enabled).toBeUndefined();
      applyImport(db, payload, mode);
      expect(listSummaryHiddenDays(db)).toEqual(['2026-05-05']);
      expect(getSettings(db).summaries_enabled).toBe(false);
    }
  });

  it('the preview reads a file with hidden days like any other', () => {
    const payload = parseImport(JSON.stringify(buildExport(journal(['2026-11-01']), '1', 'X')));
    expect(previewImport(createTestDb(), payload)).toMatchObject({ entries: 1, toAdd: 1 });
  });

  it('refuses a day twice in the list', () => {
    const payload = buildExport(journal(['2026-11-01']), '1', 'X');
    const twice = { ...payload, summary_hidden_days: [...payload.summary_hidden_days!, ...payload.summary_hidden_days!] };
    expect(() => parseImport(JSON.stringify(twice))).toThrow(/summary_hidden_days/);
  });
});
