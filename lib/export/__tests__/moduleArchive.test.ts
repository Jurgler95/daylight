import { readFileSync } from 'node:fs';
import path from 'node:path';

import { listEntryDetails } from '@/db/repositories';
import { createTestDb } from '@/db/testDb';
import { memoryPhotoStore } from '@/lib/photos/store';

import { applyPendingImport, readImportBytes } from '../pending';

/**
 * `fixtures/module-backup.zip.base64` was written on the emulator by `modules/daylight-backup` (the
 * JSON deflated with a data descriptor, the photos stored), from sample data: three entries, two
 * small photos. Kept as base64 text: F-Droid's scanner refuses ZIP archives in the source.
 * Whatever changes on either side, the import must still read what the module writes.
 */
const bytes = new Uint8Array(Buffer.from(readFileSync(path.join(__dirname, 'fixtures', 'module-backup.zip.base64'), 'utf8'), 'base64'));

describe('backup ZIP written by the native module', () => {
  it('is read by the import and restores entries and photos', () => {
    const file = readImportBytes('daylight-export-2026-12-08.zip', bytes);
    expect(file.kind).toBe('json');
    if (file.kind !== 'json') return;
    expect(file.payload.entries.map((entry) => entry.note)).toEqual(['Spaziergang im Nebel', 'Sonniger Tag', null]);
    expect([...(file.photos?.keys() ?? [])].sort()).toEqual(['fixture-sky.jpg', 'fixture-sun.jpg']);

    const db = createTestDb();
    const store = memoryPhotoStore();
    expect(applyPendingImport(db, file, { mode: 'replace', store })).toBe(3);
    expect(listEntryDetails(db).flatMap((entry) => entry.photos).sort()).toEqual(['fixture-sky.jpg', 'fixture-sun.jpg']);
    const sun = store.files.get('fixture-sun.jpg');
    // A JPEG, byte for byte as it went in.
    expect(sun?.slice(0, 3)).toEqual(new Uint8Array([0xff, 0xd8, 0xff]));
    expect(sun?.length).toBe(637);
  });
});
