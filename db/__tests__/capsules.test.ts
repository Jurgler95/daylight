import { isWaiting } from '@/lib/capsules/rules';
import type { DateString } from '@/lib/dates';
import { memoryPhotoStore, sweepPhotos } from '@/lib/photos/store';

import {
  clearJournal,
  deferCapsule,
  deleteAllData,
  deleteCapsule,
  getCapsule,
  getSettings,
  hasCapsules,
  listCapsuleHeads,
  listCapsules,
  openCapsule,
  readCapsuleRows,
  sealCapsule,
  setAnswer,
  setOutcome,
  type NewCapsule,
} from '../repositories';
import { createTestDb } from '../testDb';

const day = (value: string) => value as DateString;
const TODAY = day('2026-12-09');
const OPEN_ON = day('2027-12-09');
const SEALED_AT = '2026-12-09T20:00:00.000Z';
const OPENED_AT = '2027-12-09T18:00:00.000Z';
const LATER = '2027-12-10T18:00:00.000Z';

const letter: NewCapsule = {
  body: '  Liebes Ich, Xylophon \n',
  open_on: OPEN_ON,
  predictions: [' Xylophon gelernt ', '', 'Umgezogen'],
  questions: ['Spielst du Xylophon?', ' '],
  photos: ['photo-b-000002.jpg', 'photo-a-000001.jpg'],
};
const plain = (patch: Partial<NewCapsule> = {}): NewCapsule => ({ body: 'Hallo', open_on: OPEN_ON, predictions: [], questions: [], photos: [], ...patch });

const updatedAt = (db: ReturnType<typeof createTestDb>, id: number) => readCapsuleRows(db).capsules.find((row) => row.id === id)?.updated_at;

describe('time capsules', () => {
  it('seals a letter, gives nothing away before its day and opens it then', () => {
    const db = createTestDb();
    expect(hasCapsules(db)).toBe(false);
    const sealed = sealCapsule(db, letter, TODAY, SEALED_AT);
    expect(hasCapsules(db)).toBe(true);

    const closed = { id: sealed.id, written_on: TODAY, open_on: OPEN_ON, created_at: SEALED_AT, opened_at: null, deferred: false };
    // Exactly these fields: no text, no photos, no items, not even their number.
    expect(sealed).toEqual(closed);
    expect(getCapsule(db, sealed.id)).toEqual(closed);
    expect(listCapsules(db)).toEqual([closed]);

    let message = '';
    try {
      openCapsule(db, sealed.id, day('2027-12-08'), OPENED_AT);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toBe(`capsule ${sealed.id} is still sealed`);
    // On its day it is there, but still closed.
    expect(getCapsule(db, sealed.id)).toEqual(closed);

    const opened = openCapsule(db, sealed.id, OPEN_ON, OPENED_AT);
    expect(opened).toEqual({
      id: sealed.id,
      written_on: TODAY,
      open_on: OPEN_ON,
      created_at: SEALED_AT,
      opened_at: OPENED_AT,
      body: 'Liebes Ich, Xylophon',
      reply_to: null,
      predictions: [
        { id: expect.any(Number), text: 'Xylophon gelernt', outcome: null },
        { id: expect.any(Number), text: 'Umgezogen', outcome: null },
      ],
      questions: [{ id: expect.any(Number), text: 'Spielst du Xylophon?', answer: null }],
      photos: letter.photos,
    });
    expect(updatedAt(db, sealed.id)).toBe(OPENED_AT);
    // A second time changes nothing, and it stays open with the clock set back.
    expect(openCapsule(db, sealed.id, TODAY, LATER)).toEqual(opened);
    expect(updatedAt(db, sealed.id)).toBe(OPENED_AT);
    expect(listCapsules(db)).toEqual([opened]);
    // What is read after every write holds no content, not even of an opened one.
    const { body: _body, predictions: _p, questions: _q, photos: _f, reply_to: _r, ...head } = opened;
    expect(listCapsuleHeads(db)).toEqual([{ ...head, deferred: false }]);
  });

  it('refuses what the rules refuse and stores nothing then', () => {
    const db = createTestDb();
    const seal = (patch: Partial<NewCapsule>) => () => sealCapsule(db, plain(patch), TODAY);
    expect(seal({ body: ' ' })).toThrow('capsule: body');
    expect(seal({ open_on: '2026-12-15' })).toThrow('capsule: tooSoon');
    expect(seal({ open_on: '2036-12-10' })).toThrow('capsule: tooLate');
    expect(seal({ predictions: ['Xylophon'.repeat(30)] })).toThrow(/^capsule: itemTooLong$/);
    expect(seal({ photos: ['../geheim.jpg'] })).toThrow(/^capsule: invalid photo name$/);
    expect(seal({ photos: ['a.jpg', 'a.jpg'] })).toThrow('photo given twice');
    expect(hasCapsules(db)).toBe(false);

    sealCapsule(db, plain({ photos: ['a.jpg'] }), TODAY);
    expect(seal({ photos: ['a.jpg'] })).toThrow('belongs to another capsule');
    expect(readCapsuleRows(db).capsules).toHaveLength(1);
  });

  it('answers predictions and questions only once opened', () => {
    const db = createTestDb();
    const { id } = sealCapsule(db, letter, TODAY, SEALED_AT);
    const [prediction, , question] = readCapsuleRows(db).items;
    expect(() => setOutcome(db, prediction!.id, 'yes')).toThrow('in an opened capsule');
    expect(() => setAnswer(db, question!.id, 'Ja')).toThrow('in an opened capsule');

    openCapsule(db, id, OPEN_ON, OPENED_AT);
    setOutcome(db, prediction!.id, 'different', LATER);
    setAnswer(db, question!.id, ' Ja, jeden Tag ', LATER);
    expect(updatedAt(db, id)).toBe(LATER);
    expect(getCapsule(db, id)).toMatchObject({ predictions: [{ outcome: 'different' }, { outcome: null }], questions: [{ answer: 'Ja, jeden Tag' }] });

    setOutcome(db, prediction!.id, null);
    setAnswer(db, question!.id, '  ');
    expect(getCapsule(db, id)).toMatchObject({ predictions: [{ outcome: null }, { outcome: null }], questions: [{ answer: null }] });

    // Each kind has its own answer.
    expect(() => setOutcome(db, question!.id, 'yes')).toThrow();
    expect(() => setAnswer(db, prediction!.id, 'Ja')).toThrow();
    expect(() => setAnswer(db, question!.id, 'a'.repeat(2001))).toThrow(/^capsule: answer too long$/);
  });

  it('puts a letter that is there away for later, without opening it', () => {
    const db = createTestDb();
    const { id } = sealCapsule(db, plain(), TODAY, SEALED_AT);
    expect(() => deferCapsule(db, id, TODAY)).toThrow('still sealed');
    expect(isWaiting(getCapsule(db, id)!, day('2027-12-08'))).toBe(false);
    expect(isWaiting(getCapsule(db, id)!, OPEN_ON)).toBe(true);

    deferCapsule(db, id, OPEN_ON, OPENED_AT);
    expect(getCapsule(db, id)).toMatchObject({ opened_at: null, deferred: true });
    expect(updatedAt(db, id)).toBe(OPENED_AT);
    expect(isWaiting(getCapsule(db, id)!, OPEN_ON)).toBe(false);
    expect(openCapsule(db, id, OPEN_ON).body).toBe('Hallo');
  });

  it('links an answer only to the very letter it was written for', () => {
    const db = createTestDb();
    const first = sealCapsule(db, plain(), TODAY, SEALED_AT);
    const replyTo = (target: NewCapsule['reply_to']) => {
      const { id } = sealCapsule(db, plain({ reply_to: target }), TODAY);
      return readCapsuleRows(db).capsules.find((row) => row.id === id)!.reply_to;
    };
    expect(replyTo(first)).toBe(first.id);
    expect(replyTo({ id: first.id, created_at: LATER })).toBeNull();
    expect(replyTo({ id: 999, created_at: SEALED_AT })).toBeNull();

    // The answer outlives the letter it answers.
    deleteCapsule(db, first.id);
    expect(readCapsuleRows(db).capsules.map((row) => row.reply_to)).toEqual([null, null, null]);
  });

  it('settles the new year card when a letter is sealed around it', () => {
    const db = createTestDb();
    sealCapsule(db, plain(), TODAY);
    expect(getSettings(db).capsule_new_year_done).toBeNull();
    sealCapsule(db, plain({ open_on: '2028-01-01' }), day('2026-12-26'));
    expect(getSettings(db).capsule_new_year_done).toBe(2027);
  });

  it('keeps the photos of a sealed letter through the cleanup, until it is deleted', () => {
    const db = createTestDb();
    const { id } = sealCapsule(db, letter, TODAY);
    const store = memoryPhotoStore({ [letter.photos[0]!]: new Uint8Array([1]), [letter.photos[1]!]: new Uint8Array([2]), 'photo-left-000000.jpg': new Uint8Array([3]) });
    expect(sweepPhotos(db, store)).toBe(1);
    expect(store.list().sort()).toEqual([...letter.photos].sort());

    deleteCapsule(db, id);
    expect(readCapsuleRows(db)).toEqual({ capsules: [], items: [], photos: [] });
    expect(sweepPhotos(db, store)).toBe(2);
  });

  it('stay when the journal is cleared and go with all data', () => {
    const db = createTestDb();
    const first = sealCapsule(db, letter, TODAY);
    sealCapsule(db, plain({ reply_to: first }), TODAY);
    clearJournal(db);
    expect(listCapsules(db)).toHaveLength(2);
    deleteAllData(db);
    expect(readCapsuleRows(db)).toEqual({ capsules: [], items: [], photos: [] });
  });
});
