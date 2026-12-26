import BetterSqlite3 from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { listExperiments } from '../repositories/experiments';
import * as schema from '../schema';

/** The update from a version without `ended_early`: a "no" that ended an experiment sets it, nothing else does. */
const FOLDER = path.join(__dirname, '..', '..', 'drizzle');
const TAG = '0031_green_morgan_stark';

it('works out from the "no" which experiments ended early', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'daylight-migrations-'));
  try {
    cpSync(FOLDER, dir, { recursive: true });
    const journalFile = path.join(dir, 'meta', '_journal.json');
    const journal = JSON.parse(readFileSync(journalFile, 'utf8')) as { entries: { tag: string }[] };
    const index = journal.entries.findIndex((entry) => entry.tag === TAG);
    expect(index).toBeGreaterThan(0);
    writeFileSync(journalFile, JSON.stringify({ ...journal, entries: journal.entries.slice(0, index) }));
    const sqlite = new BetterSqlite3(':memory:');
    const db = drizzle(sqlite, { schema });
    migrate(db, { migrationsFolder: dir });

    const add = sqlite.prepare('INSERT INTO experiments (id, title, start_date, end_date, check_in) VALUES (?, ?, ?, ?, 1)');
    const answer = sqlite.prepare('INSERT INTO experiment_days (experiment_id, date, kept) VALUES (?, ?, ?)');
    add.run(1, 'finished', '2026-11-01', '2026-11-28');
    answer.run(1, '2026-11-28', 1);
    add.run(2, 'no on the day after the end', '2026-11-02', '2026-11-12');
    answer.run(2, '2026-11-13', 0);
    add.run(3, 'no on the start day', '2026-11-03', '2026-11-03');
    answer.run(3, '2026-11-03', 0);
    add.run(4, 'without answers', '2026-11-04', '2026-12-01');

    migrate(db, { migrationsFolder: FOLDER });
    expect(listExperiments(db).map((row) => [row.title, row.ended_early])).toEqual([
      ['finished', false],
      ['no on the day after the end', true],
      ['no on the start day', true],
      ['without answers', false],
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
