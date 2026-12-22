import { clearCapsules, deleteCapsule, openCapsule, sealCapsule } from '@/db/repositories/capsules';
import { createTestDb } from '@/db/testDb';
import type { Database } from '@/db/types';
import type { DateString } from '@/lib/dates';
import { memoryDraftStorage } from '@/lib/entry/savedDrafts';

import { capsuleDraftKey, listCapsuleDrafts } from '../draft';
import { createDraftKeeper, startCapsuleDraft } from '../useCapsuleDraft';

jest.mock('@/db/client', () => ({ getDb: () => null, DATABASE_NAME: 'test.db' }));

const WRITTEN = '2025-12-20' as DateString;
const TODAY = '2026-12-22' as DateString;
const all = () => true;

/** A letter written a year ago and opened today. */
function readLetter(db: Database, created = '2025-12-20T10:00:00.000Z') {
  const letter = sealCapsule(db, { body: 'Alt', open_on: '2026-12-20', predictions: [], questions: [], photos: [] }, WRITTEN, created);
  return openCapsule(db, letter.id, TODAY);
}

describe('writing a letter', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('goes on after a restart, and ends with sealing', () => {
    const db = createTestDb();
    const storage = memoryDraftStorage();
    const start = startCapsuleDraft(storage, db, null, TODAY, all);
    expect(start).toMatchObject({ resumed: false, key: 'new', draft: { body: '', term: { kind: 'months', months: 3 } } });
    const keeper = createDraftKeeper(storage, start);
    keeper.update(() => ({ body: 'Liebes Ich', predictions: ['Umgezogen'] }));
    expect(storage.text).toBeNull();
    jest.runAllTimers();
    // A new process knows nothing but the file.
    const again = startCapsuleDraft(storage, db, null, TODAY, all);
    expect(again).toMatchObject({ resumed: true, draft: { body: 'Liebes Ich', predictions: ['Umgezogen'] } });

    const second = createDraftKeeper(storage, again);
    second.update(() => ({ body: 'Liebes Ich, noch etwas' }));
    second.finish();
    second.flush();
    jest.runAllTimers();
    expect(storage.text).toBeNull();
  });

  it('keeps a photo at once, for the cleanup spares only what is written down', () => {
    const db = createTestDb();
    const storage = memoryDraftStorage();
    createDraftKeeper(storage, startCapsuleDraft(storage, db, null, TODAY, all)).update(() => ({ photos: ['photo-a-000001.jpg'] }), true);
    expect(startCapsuleDraft(storage, db, null, TODAY, all).draft.photos).toEqual(['photo-a-000001.jpg']);
  });

  it('turns an answer into a new letter once its letter is deleted', () => {
    const db = createTestDb();
    const storage = memoryDraftStorage();
    const letter = readLetter(db);
    const start = startCapsuleDraft(storage, db, letter.id, TODAY, all);
    expect(start.draft).toMatchObject({ reply_to: { id: letter.id }, term: { kind: 'months', months: 12 } });
    const keeper = createDraftKeeper(storage, start);
    keeper.update(() => ({ body: 'Meine Antwort' }), true);
    expect(listCapsuleDrafts(storage, db)).toEqual([{ key: capsuleDraftKey(letter), reply_to: letter.id }]);

    deleteCapsule(db, letter.id);
    expect(listCapsuleDrafts(storage, db)).toEqual([{ key: capsuleDraftKey(letter), reply_to: null }]);
    expect(startCapsuleDraft(storage, db, null, TODAY, all)).toMatchObject({ key: 'new', draft: { body: 'Meine Antwort', reply_to: null } });
  });

  it('does not answer another letter that took the same id', () => {
    const db = createTestDb();
    const storage = memoryDraftStorage();
    const letter = readLetter(db);
    createDraftKeeper(storage, startCapsuleDraft(storage, db, letter.id, TODAY, all)).update(() => ({ body: 'Meine Antwort' }), true);
    // As a restored backup does it: everything goes, other letters come under the same ids.
    clearCapsules(db);
    db.run('DELETE FROM sqlite_sequence');
    const other = readLetter(db, '2025-11-11T08:00:00.000Z');
    expect(other.id).toBe(letter.id);
    expect(listCapsuleDrafts(storage, db)).toEqual([{ key: capsuleDraftKey(letter), reply_to: null }]);
    expect(startCapsuleDraft(storage, db, other.id, TODAY, all)).toMatchObject({ resumed: false, draft: { body: '', reply_to: { created_at: other.created_at } } });
    expect(startCapsuleDraft(storage, db, null, TODAY, all).draft).toMatchObject({ body: 'Meine Antwort', reply_to: null });
  });

  it('goes on with an answer whose letter an undone import has closed again', () => {
    const db = createTestDb();
    const storage = memoryDraftStorage();
    const letter = readLetter(db);
    createDraftKeeper(storage, startCapsuleDraft(storage, db, letter.id, TODAY, all)).update(() => ({ body: 'Meine Antwort' }), true);
    db.run('UPDATE time_capsules SET opened_at = NULL');
    expect(startCapsuleDraft(storage, db, letter.id, TODAY, all)).toMatchObject({ resumed: true, draft: { body: 'Meine Antwort', reply_to: { id: letter.id } } });
  });

  it('answers only a letter that was read', () => {
    const db = createTestDb();
    const sealed = sealCapsule(db, { body: 'Zu', open_on: '2027-12-01', predictions: [], questions: [], photos: [] }, TODAY);
    expect(startCapsuleDraft(memoryDraftStorage(), db, sealed.id, TODAY, all)).toMatchObject({ key: 'new', draft: { reply_to: null } });
  });

  it('takes over the day the card of the new year promises, also with a letter begun before', () => {
    const db = createTestDb();
    const storage = memoryDraftStorage();
    createDraftKeeper(storage, startCapsuleDraft(storage, db, null, TODAY, all)).update(() => ({ body: 'Vorsätze' }), true);
    const later = '2026-12-28' as DateString;
    expect(startCapsuleDraft(storage, db, null, later, all).draft.term).toEqual({ kind: 'months', months: 3 });
    expect(startCapsuleDraft(storage, db, null, later, all, true).draft).toMatchObject({ body: 'Vorsätze', term: { kind: 'date', date: '2028-01-01' } });
  });

  it('leaves a time picked by hand alone even where it equals the suggestion', () => {
    const db = createTestDb();
    const storage = memoryDraftStorage();
    const later = '2026-12-28' as DateString;
    const keeper = createDraftKeeper(storage, startCapsuleDraft(storage, db, null, later, all, true));
    keeper.update(() => ({ body: 'Vorsätze', term: { kind: 'months', months: 3 }, term_chosen: true }), true);
    expect(startCapsuleDraft(storage, db, null, later, all, true).draft.term).toEqual({ kind: 'months', months: 3 });
  });

  it('leaves a time chosen by hand alone when coming from that card', () => {
    const db = createTestDb();
    const later = '2026-12-28' as DateString;
    for (const term of [{ kind: 'date', date: '2030-05-01' as DateString }, { kind: 'months', months: 24 }] as const) {
      const storage = memoryDraftStorage();
      createDraftKeeper(storage, startCapsuleDraft(storage, db, null, TODAY, all)).update(() => ({ body: 'Zum Geburtstag', term, term_chosen: true }), true);
      expect(startCapsuleDraft(storage, db, null, later, all, true).draft.term).toEqual(term);
    }
  });

  it('keeps the new year day of December as a day of its own in February', () => {
    const db = createTestDb();
    const storage = memoryDraftStorage();
    const start = startCapsuleDraft(storage, db, null, '2026-12-28' as DateString, all);
    expect(start.draft.term).toEqual({ kind: 'date', date: '2028-01-01' });
    createDraftKeeper(storage, start).update(() => ({ body: 'Vorsätze' }), true);
    expect(startCapsuleDraft(storage, db, null, '2027-02-10' as DateString, all).draft.term).toEqual({ kind: 'date', date: '2028-01-01' });
  });
});
