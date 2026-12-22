import { deleteCapsule, sealCapsule } from '@/db/repositories/capsules';
import { createTestDb } from '@/db/testDb';
import type { DateString } from '@/lib/dates';
import { memoryDraftStorage } from '@/lib/entry/savedDrafts';
import { memoryPhotoStore, sweepPhotos } from '@/lib/photos/store';

import { capsuleDraftKey, capsuleDraftPhotos, openCapsuleDraft, removeAllCapsuleDrafts, removeCapsuleDraft, writeCapsuleDraft, type CapsuleDraft } from '../draft';

const TODAY = '2026-12-27' as DateString;
const all = () => true;
const draft = (patch: Partial<CapsuleDraft> = {}): CapsuleDraft => ({
  body: 'Liebes Ich',
  predictions: ['Umgezogen', ''],
  questions: ['Wie geht es dir?'],
  photos: ['photo-a-000001.jpg'],
  term: { kind: 'months', months: 12 },
  reply_to: null,
  ...patch,
});
const seal = (db: ReturnType<typeof createTestDb>, body: string, now = '2026-12-01T10:00:00.000Z') =>
  sealCapsule(db, { body, open_on: '2027-12-01', predictions: [], questions: [], photos: [] }, '2026-12-01' as DateString, now);

describe('drafts of letters', () => {
  it('come back as they were, the choice of time included, however old', () => {
    const db = createTestDb();
    const storage = memoryDraftStorage();
    writeCapsuleDraft(storage, 'new', draft());
    expect(openCapsuleDraft(storage, db, 'new', '2029-05-01' as DateString, all)).toEqual(draft());
    removeCapsuleDraft(storage, 'new');
    expect(storage.text).toBeNull();
  });

  it('keep a new letter and an answer apart, and an empty one is none', () => {
    const db = createTestDb();
    const storage = memoryDraftStorage();
    const letter = seal(db, 'Alt');
    const key = capsuleDraftKey(letter);
    writeCapsuleDraft(storage, 'new', draft());
    writeCapsuleDraft(storage, key, draft({ body: 'Antwort', photos: ['photo-b-000002.jpg'], reply_to: letter }));
    expect(openCapsuleDraft(storage, db, 'new', TODAY, all)?.body).toBe('Liebes Ich');
    expect(openCapsuleDraft(storage, db, key, TODAY, all)).toMatchObject({ body: 'Antwort', reply_to: { id: letter.id, created_at: letter.created_at } });
    expect(capsuleDraftPhotos(storage)).toEqual(new Set(['photo-a-000001.jpg', 'photo-b-000002.jpg']));

    writeCapsuleDraft(storage, 'new', draft({ body: ' ', predictions: [' '], questions: [], photos: [] }));
    expect(openCapsuleDraft(storage, db, 'new', TODAY, all)).toBeNull();
    expect(openCapsuleDraft(storage, db, key, TODAY, all)?.body).toBe('Antwort');
    removeAllCapsuleDrafts(storage);
    expect(storage.text).toBeNull();
  });

  it('mark a fixed date that came too near as missing, and leave out photos that are gone', () => {
    const db = createTestDb();
    const storage = memoryDraftStorage();
    const term = { kind: 'date', date: '2027-01-05' as DateString } as const;
    writeCapsuleDraft(storage, 'new', draft({ term }));
    expect(openCapsuleDraft(storage, db, 'new', TODAY, () => false)).toEqual(draft({ term, photos: [] }));
    expect(openCapsuleDraft(storage, db, 'new', '2026-12-30' as DateString, all)?.term).toBeNull();
  });

  it('make an answer a new letter once its letter is gone, and a new letter finds it', () => {
    const db = createTestDb();
    const storage = memoryDraftStorage();
    const letter = seal(db, 'Alt');
    const key = capsuleDraftKey(letter);
    writeCapsuleDraft(storage, key, draft({ body: 'Antwort', reply_to: letter }));
    // While the letter is there, a new one does not take its answer.
    expect(openCapsuleDraft(storage, db, 'new', TODAY, all)).toBeNull();
    deleteCapsule(db, letter.id);
    expect(openCapsuleDraft(storage, db, 'new', TODAY, all)).toEqual(draft({ body: 'Antwort' }));
    // Moved, not copied.
    expect(openCapsuleDraft(storage, db, key, TODAY, all)).toBeNull();
    expect(capsuleDraftPhotos(storage).size).toBe(1);
  });

  it('do not answer another letter that got the same id', () => {
    const db = createTestDb();
    const storage = memoryDraftStorage();
    const letter = seal(db, 'Alt');
    const gone = { id: letter.id, created_at: '2025-01-01T00:00:00.000Z' };
    writeCapsuleDraft(storage, capsuleDraftKey(gone), draft({ reply_to: gone }));
    // The letter here starts with an empty sheet, a new one finds the words.
    expect(openCapsuleDraft(storage, db, capsuleDraftKey(letter), TODAY, all)).toBeNull();
    expect(openCapsuleDraft(storage, db, 'new', TODAY, all)).toEqual(draft());
  });

  it('are dropped silently when unreadable, but a broken detail costs neither text nor photos', () => {
    const db = createTestDb();
    for (const text of ['{"version":1', '[]', 'null', '{"version":9,"drafts":{}}', '{"version":1,"drafts":{"new":{"body":3},"edit:1":{"body":"x"}}}']) {
      expect(openCapsuleDraft(memoryDraftStorage(text), db, 'new', TODAY, all)).toBeNull();
      expect(capsuleDraftPhotos(memoryDraftStorage(text)).size).toBe(0);
    }
    const damaged = JSON.stringify({ version: 1, drafts: { new: { body: 'Da', photos: ['photo-a-000001.jpg', '../x', 3], term: { kind: 'months', months: 5 } } } });
    expect(openCapsuleDraft(memoryDraftStorage(damaged), db, 'new', TODAY, all)).toEqual({ body: 'Da', predictions: [], questions: [], photos: ['photo-a-000001.jpg'], term: null, reply_to: null });
    const throwing = { read: () => { throw new Error('x'); }, write: () => { throw new Error('x'); }, remove: () => { throw new Error('x'); } };
    expect(() => writeCapsuleDraft(throwing, 'new', draft())).not.toThrow();
    expect(() => removeAllCapsuleDrafts(throwing)).not.toThrow();
  });

  it('spare their photos in a cleanup', () => {
    const storage = memoryDraftStorage();
    writeCapsuleDraft(storage, 'new', draft());
    const store = memoryPhotoStore({ 'photo-a-000001.jpg': new Uint8Array([1]), 'left.jpg': new Uint8Array([2]) });
    expect(sweepPhotos(createTestDb(), store, capsuleDraftPhotos(storage))).toBe(1);
    expect(store.list()).toEqual(['photo-a-000001.jpg']);
  });
});
