import { createEntry } from '@/db/repositories/entries';
import { setPhotos } from '@/db/repositories/photos';
import { createTestDb } from '@/db/testDb';

import { writeBackupZip } from '../files';
import { readImportBytes } from '../pending';
import { buildExport } from '../serialize';

/** Where the native writer is missing (Expo Go, iOS, a desktop build), the same ZIP comes from JavaScript. */
const mockWritten = new Map<string, Uint8Array>();
jest.mock('expo-file-system', () => ({
  File: class {
    target: string;
    constructor(target: string) {
      this.target = target;
    }
    write(bytes: Uint8Array) {
      mockWritten.set(this.target, bytes);
    }
  },
  Directory: class {},
  Paths: {},
}));
jest.mock('expo-sharing', () => ({}));
jest.mock('expo-document-picker', () => ({}));
jest.mock('@/modules/daylight-backup', () => ({ __esModule: true, default: null }));
jest.mock('@/lib/photos/fileStore', () => {
  const photos: Record<string, Uint8Array> = { 'photo-a.jpg': new Uint8Array([0xff, 0xd8, 0xff, 7]) };
  return {
    photoUri: (name: string) => `file:///photos/${name}`,
    filePhotoStore: { has: (name: string) => name in photos, read: (name: string) => photos[name], write: () => undefined },
  };
});

it('writes the ZIP the import reads, leaving out a photo that is gone', async () => {
  const db = createTestDb();
  const entry = createEntry(db, { date: '2026-09-01', time: '20:30', mood_id: 2, note: 'Ein guter Tag' });
  setPhotos(db, entry.id, ['photo-a.jpg', 'photo-gone.jpg']);
  const json = JSON.stringify(buildExport(db, '1.0.0', '2026-09-02T08:00:00.000Z'), null, 2);
  await writeBackupZip('content://folder/daylight-backup.zip', json, ['photo-a.jpg', 'photo-gone.jpg']);
  const pending = readImportBytes('daylight-backup.zip', mockWritten.get('content://folder/daylight-backup.zip')!);
  expect(pending.kind === 'json' && pending.payload.entries.map((item) => item.note)).toEqual(['Ein guter Tag']);
  expect(pending.kind === 'json' && [...(pending.photos?.entries() ?? [])]).toEqual([['photo-a.jpg', new Uint8Array([0xff, 0xd8, 0xff, 7])]]);
});
