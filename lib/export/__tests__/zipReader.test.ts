import { strFromU8, strToU8, Zip, ZipDeflate, ZipPassThrough, zipSync } from 'fflate';

import { createTestDb } from '@/db/testDb';
import { daylioPhotoName, memoryPhotoStore } from '@/lib/photos/store';

import { applyPendingImport, photosToWrite, readImportSource, usePendingImport, writePendingPhotos } from '../pending';
import { memorySource, openZip, selectFiles, sourceIsZip, ZipReadError, type ByteSource } from '../zipReader';

/** Counts which bytes were read, to show that opening and `get` touch only what they need. */
function countingSource(bytes: Uint8Array): ByteSource & { reads: [number, number][]; total: () => number } {
  const reads: [number, number][] = [];
  return {
    size: bytes.length,
    reads,
    total: () => reads.reduce((sum, [, length]) => sum + length, 0),
    read: (offset, length) => {
      reads.push([offset, length]);
      return bytes.subarray(offset, offset + length);
    },
  };
}

const bigPhoto = (seed: number) => Uint8Array.from({ length: 200_000 }, (_, i) => (i * 31 + seed) % 251);

describe('openZip', () => {
  it('reads stored and compressed entries, drops a leading "/" and leaves folders out', () => {
    const bytes = zipSync({
      '/backup.daylio': [strToU8('hallo '.repeat(100)), { level: 9 }],
      'assets/photos/2026/12/aa11': [bigPhoto(1), { level: 0 }],
      'empty/': new Uint8Array(0),
    });
    const files = openZip(memorySource(bytes));
    expect([...files.keys()].sort()).toEqual(['assets/photos/2026/12/aa11', 'backup.daylio']);
    expect(strFromU8(files.get('backup.daylio')!)).toBe('hallo '.repeat(100));
    expect(files.get('assets/photos/2026/12/aa11')).toEqual(bigPhoto(1));
    expect(files.get('missing')).toBeUndefined();
    expect(files.has('backup.daylio')).toBe(true);
    expect(files.size).toBe(2);
  });

  it('reads only the directory when opened and only the asked entry on get', () => {
    const bytes = zipSync({ 'backup.daylio': strToU8('{}'), 'a.jpg': [bigPhoto(1), { level: 0 }], 'b.jpg': [bigPhoto(2), { level: 0 }] });
    const source = countingSource(bytes);
    const files = openZip(source);
    expect(source.total()).toBeLessThan(70_000);
    const afterOpen = source.total();
    files.get('backup.daylio');
    expect(source.total() - afterOpen).toBeLessThan(100);
    files.get('a.jpg');
    expect(source.total() - afterOpen).toBeLessThan(200_200);
  });

  it('reads a streamed archive whose local headers carry no sizes', () => {
    const chunks: Uint8Array[] = [];
    const zip = new Zip((error, chunk) => {
      if (error) throw error;
      chunks.push(chunk);
    });
    const json = new ZipDeflate('daylight.json', { level: 6 });
    zip.add(json);
    json.push(strToU8('{"x":1}'), true);
    const photo = new ZipPassThrough('photos/photo-a.jpg');
    zip.add(photo);
    photo.push(bigPhoto(3), true);
    zip.end();
    const bytes = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
    let at = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, at);
      at += chunk.length;
    }
    const files = openZip(memorySource(bytes));
    expect(strFromU8(files.get('daylight.json')!)).toBe('{"x":1}');
    expect(files.get('photos/photo-a.jpg')).toEqual(bigPhoto(3));
  });

  it('says so for a file that is no ZIP or is cut off', () => {
    expect(() => openZip(memorySource(strToU8('date,mood\n')))).toThrow(ZipReadError);
    const bytes = zipSync({ 'a.txt': strToU8('a') });
    expect(() => openZip(memorySource(bytes.subarray(0, bytes.length - 5)))).toThrow(ZipReadError);
    expect(sourceIsZip(memorySource(bytes))).toBe(true);
    expect(sourceIsZip(memorySource(strToU8('PK')))).toBe(false);
  });
});

describe('selectFiles', () => {
  it('renames lazily: nothing of a photo is read before it is asked for', () => {
    const bytes = zipSync({ 'photos/a.jpg': [bigPhoto(1), { level: 0 }], 'daylight.json': strToU8('{}') });
    const source = countingSource(bytes);
    const photos = selectFiles(openZip(source), (name) => (name.startsWith('photos/') ? name.slice(7) : null));
    const afterOpen = source.total();
    expect([...photos.keys()]).toEqual(['a.jpg']);
    expect(source.total()).toBe(afterOpen);
    expect(photos.get('a.jpg')).toEqual(bigPhoto(1));
  });

  it('works on a plain map too', () => {
    const photos = selectFiles(new Map([['photos/a.jpg', new Uint8Array([1])]]), (name) => name.slice(7));
    expect([...photos.entries()]).toEqual([['a.jpg', new Uint8Array([1])]]);
  });
});

describe('a large Daylio backup', () => {
  /** Two entries with a 200 KB photo each, the photos stored like Daylio does. */
  function backup(): Uint8Array {
    const json = {
      version: 15,
      customMoods: [{ id: 1, custom_name: '', mood_group_id: 1 }],
      tag_groups: [],
      tags: [],
      assets: [
        { id: 1, checksum: 'aa11', type: 1 },
        { id: 2, checksum: 'bb22', type: 1 },
      ],
      dayEntries: [
        { id: 1, year: 2026, month: 0, day: 5, hour: 8, minute: 0, mood: 1, tags: [], assets: [1] },
        { id: 2, year: 2026, month: 0, day: 6, hour: 8, minute: 0, mood: 1, tags: [], assets: [2] },
      ],
    };
    return zipSync({
      'backup.daylio': strToU8(Buffer.from(JSON.stringify(json), 'utf8').toString('base64')),
      '/assets/photos/2026/0/aa11': [bigPhoto(1), { level: 0 }],
      '/assets/photos/2026/0/bb22': [bigPhoto(2), { level: 0 }],
    });
  }

  it('is previewed without reading the photos, which the import then writes one by one', () => {
    const source = countingSource(backup());
    const file = readImportSource('backup.daylio', source);
    expect(source.total()).toBeLessThan(70_000);
    expect(file.kind === 'csv' && file.parsed.entries.map((entry) => entry.photos)).toEqual([[daylioPhotoName('aa11')], [daylioPhotoName('bb22')]]);

    const db = createTestDb();
    const store = memoryPhotoStore();
    expect(applyPendingImport(db, file, { mode: 'merge', store })).toBe(2);
    expect(store.files.get(daylioPhotoName('aa11'))).toEqual(bigPhoto(1));
    expect(store.files.get(daylioPhotoName('bb22'))).toEqual(bigPhoto(2));
  });

  it('lets go of the picked file once another one or none takes its place', () => {
    const dispose = jest.fn();
    const file = { ...readImportSource('backup.daylio', memorySource(backup())), dispose };
    usePendingImport.getState().set(file);
    usePendingImport.getState().set(file);
    expect(dispose).not.toHaveBeenCalled();
    usePendingImport.getState().set(null);
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('writes the photos ahead with progress, so the import then only adds the entries', async () => {
    const file = readImportSource('backup.daylio', memorySource(backup()));
    const store = memoryPhotoStore({ [daylioPhotoName('aa11')]: bigPhoto(1) });
    expect(photosToWrite(file, store)).toEqual([daylioPhotoName('bb22')]);
    const progress: [number, number][] = [];
    expect(await writePendingPhotos(file, store, { onProgress: (done, total) => progress.push([done, total]), frameMs: 0 })).toBe(true);
    expect(progress).toEqual([
      [0, 1],
      [1, 1],
    ]);
    expect(store.files.get(daylioPhotoName('bb22'))).toEqual(bigPhoto(2));
    expect(photosToWrite(file, store)).toEqual([]);
    expect(applyPendingImport(createTestDb(), file, { mode: 'merge', store })).toBe(2);
  });

  it('reads no photo a second time when the import saves the entries', async () => {
    const source = countingSource(backup());
    const file = readImportSource('backup.daylio', source);
    const store = memoryPhotoStore();
    await writePendingPhotos(file, store, { frameMs: 0 });
    const afterPhotos = source.total();
    expect(applyPendingImport(createTestDb(), file, { mode: 'merge', store })).toBe(2);
    expect(source.total() - afterPhotos).toBeLessThan(1_000);
  });

  it('stops at the next photo once cancelled', async () => {
    const file = readImportSource('backup.daylio', memorySource(backup()));
    const store = memoryPhotoStore();
    let cancel = false;
    const done = await writePendingPhotos(file, store, {
      frameMs: 0,
      onProgress: (written) => {
        if (written === 1) cancel = true;
      },
      cancelled: () => cancel,
    });
    expect(done).toBe(false);
    expect(store.files.size).toBe(1);
  });
});
