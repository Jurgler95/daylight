import { and, asc, eq, inArray, isNotNull, isNull } from 'drizzle-orm';

import { ANSWER_MAX_LENGTH, capsuleProblem, capsuleState, cleanItems, newYearGreeting, type CapsuleContent } from '@/lib/capsules/rules';
import type { DateString } from '@/lib/dates';
import { isPhotoName } from '@/lib/photos/store';

import {
  CAPSULE_OUTCOMES,
  timeCapsuleItems,
  timeCapsulePhotos,
  timeCapsules,
  type CapsuleItemKind,
  type CapsuleOutcome,
  type TimeCapsuleItemRow,
  type TimeCapsulePhotoRow,
  type TimeCapsuleRow,
} from '../schema';
import { RepositoryError, type Database } from '../types';
import { now as nowTimestamp, optionalText } from '../validate';
import { updateSettings } from './settings';

/**
 * Letters to oneself. A letter that was not opened gives out no content, not even how much there is:
 * it is a `ClosedCapsule`, read without its text from the database. No error message here carries
 * content either. Photo files are handled by `lib/photos`, like those of entries.
 */

interface CapsuleDates {
  id: number;
  written_on: DateString;
  open_on: DateString;
  /** Tells a letter from another one that got the same id after a replace (`ReplyTarget`). */
  created_at: string;
}

export interface ClosedCapsule extends CapsuleDates {
  opened_at: null;
  deferred: boolean;
}

export interface CapsulePrediction {
  id: number;
  text: string;
  outcome: CapsuleOutcome | null;
}

export interface CapsuleQuestion {
  id: number;
  text: string;
  answer: string | null;
}

export interface OpenedCapsule extends CapsuleDates {
  opened_at: string;
  body: string;
  /** The letter this one answers, null when there is none or it was deleted. */
  reply_to: number | null;
  predictions: CapsulePrediction[];
  questions: CapsuleQuestion[];
  /** File names in display order. */
  photos: string[];
}

export type Capsule = ClosedCapsule | OpenedCapsule;

/** How a letter stands, opened or not, without anything written in it. */
export interface CapsuleHead extends CapsuleDates {
  opened_at: string | null;
  deferred: boolean;
}

/** The letter an answer belongs to. `created_at` tells whether the id still means the same letter. */
export interface ReplyTarget {
  id: number;
  created_at: string;
}

export interface NewCapsule extends CapsuleContent {
  /** Dropped when that letter is gone or its id now belongs to another one. */
  reply_to?: ReplyTarget | null;
}

const HEAD = {
  id: timeCapsules.id,
  written_on: timeCapsules.written_on,
  open_on: timeCapsules.open_on,
  created_at: timeCapsules.created_at,
  deferred: timeCapsules.deferred,
};

function readClosed(db: Database, id?: number): ClosedCapsule[] {
  return db
    .select(HEAD)
    .from(timeCapsules)
    .where(and(isNull(timeCapsules.opened_at), id === undefined ? undefined : eq(timeCapsules.id, id)))
    .all()
    .map((row) => ({ ...row, written_on: row.written_on as DateString, open_on: row.open_on as DateString, opened_at: null }));
}

function readOpened(db: Database, id?: number): OpenedCapsule[] {
  const isOpened = and(isNotNull(timeCapsules.opened_at), id === undefined ? undefined : eq(timeCapsules.id, id));
  const rows = db.select().from(timeCapsules).where(isOpened).all();
  if (rows.length === 0) return [];
  const ids = db.select({ id: timeCapsules.id }).from(timeCapsules).where(isOpened);
  const items = db.select().from(timeCapsuleItems).where(inArray(timeCapsuleItems.capsule_id, ids)).orderBy(asc(timeCapsuleItems.sort_order), asc(timeCapsuleItems.id)).all();
  const photos = db.select().from(timeCapsulePhotos).where(inArray(timeCapsulePhotos.capsule_id, ids)).orderBy(asc(timeCapsulePhotos.sort_order), asc(timeCapsulePhotos.id)).all();
  return rows.map((row) => {
    const own = items.filter((item) => item.capsule_id === row.id);
    return {
      id: row.id,
      written_on: row.written_on as DateString,
      open_on: row.open_on as DateString,
      created_at: row.created_at,
      opened_at: row.opened_at!,
      body: row.body,
      reply_to: row.reply_to,
      predictions: own.filter((item) => item.kind === 'prediction').map(({ id, text, outcome }) => ({ id, text, outcome })),
      questions: own.filter((item) => item.kind === 'question').map(({ id, text, answer }) => ({ id, text, answer })),
      photos: photos.filter((photo) => photo.capsule_id === row.id).map((photo) => photo.file_name),
    };
  });
}

/** Every letter by the day it opens, earliest first, never with content: read after every write, for the list, the calendar, "Heute" and the reminders. */
export function listCapsuleHeads(db: Database): CapsuleHead[] {
  return db
    .select({ ...HEAD, opened_at: timeCapsules.opened_at })
    .from(timeCapsules)
    .orderBy(asc(timeCapsules.open_on), asc(timeCapsules.id))
    .all()
    .map((row) => ({ ...row, written_on: row.written_on as DateString, open_on: row.open_on as DateString }));
}

/** The same with the content of the opened ones. */
export function listCapsules(db: Database): Capsule[] {
  return [...readClosed(db), ...readOpened(db)].sort((a, b) => a.open_on.localeCompare(b.open_on) || a.id - b.id);
}

export function getCapsule(db: Database, id: number): Capsule | undefined {
  return readClosed(db, id)[0] ?? readOpened(db, id)[0];
}

/** False until the first letter was sealed; that one suggests a shorter time (`defaultTerm`). */
export function hasCapsules(db: Database): boolean {
  return db.select({ id: timeCapsules.id }).from(timeCapsules).limit(1).get() !== undefined;
}

function found(db: Database, id: number): Capsule {
  const capsule = getCapsule(db, id);
  if (!capsule) throw new RepositoryError(`capsule ${id} not found`);
  return capsule;
}

/** Whether the answered letter is still there and still the same one. */
export function isReplyTarget(db: Database, target: ReplyTarget): boolean {
  return getCapsule(db, target.id)?.created_at === target.created_at;
}

/**
 * Seals a letter with its predictions, questions and photos in one transaction. Around the new year
 * this also settles the card of that year; `settings` is written directly then, so a caller in the
 * app reloads the settings store afterwards.
 */
export function sealCapsule(db: Database, input: NewCapsule, today: DateString, now: string = nowTimestamp()): ClosedCapsule {
  const problem = capsuleProblem(input, today);
  if (problem) throw new RepositoryError(`capsule: ${problem}`);
  if (!input.photos.every(isPhotoName)) throw new RepositoryError('capsule: invalid photo name');
  if (new Set(input.photos).size !== input.photos.length) throw new RepositoryError('capsule: photo given twice');
  return db.transaction((tx) => {
    if (input.photos.length) {
      const taken = tx.select({ id: timeCapsulePhotos.id }).from(timeCapsulePhotos).where(inArray(timeCapsulePhotos.file_name, [...input.photos])).get();
      if (taken) throw new RepositoryError('capsule: photo belongs to another capsule');
    }
    const reply_to = input.reply_to && isReplyTarget(tx, input.reply_to) ? input.reply_to.id : null;
    const { id } = tx
      .insert(timeCapsules)
      .values({ body: input.body.trim(), written_on: today, open_on: input.open_on, reply_to, created_at: now, updated_at: now })
      .returning({ id: timeCapsules.id })
      .get();
    const itemsOf = (kind: CapsuleItemKind, texts: readonly string[]) => cleanItems(texts).map((text, sort_order) => ({ capsule_id: id, kind, text, sort_order }));
    const items = [...itemsOf('prediction', input.predictions), ...itemsOf('question', input.questions)];
    if (items.length) tx.insert(timeCapsuleItems).values(items).run();
    if (input.photos.length) tx.insert(timeCapsulePhotos).values(input.photos.map((file_name, sort_order) => ({ capsule_id: id, file_name, sort_order }))).run();
    const greeting = newYearGreeting(today);
    if (greeting) updateSettings(tx, { capsule_new_year_done: greeting.year });
    return readClosed(tx, id)[0]!;
  });
}

/** Breaks the seal, never before its day. A letter that is already open comes back unchanged. */
export function openCapsule(db: Database, id: number, today: DateString, now: string = nowTimestamp()): OpenedCapsule {
  return db.transaction((tx) => {
    const capsule = found(tx, id);
    if (capsule.opened_at !== null) return capsule;
    if (capsuleState(capsule, today) !== 'due') throw new RepositoryError(`capsule ${id} is still sealed`);
    tx.update(timeCapsules).set({ opened_at: now, updated_at: now }).where(eq(timeCapsules.id, id)).run();
    return readOpened(tx, id)[0]!;
  });
}

/** "Später lesen", for a letter that is there; does nothing when it was opened or put away before. */
export function deferCapsule(db: Database, id: number, today: DateString, now: string = nowTimestamp()): void {
  db.transaction((tx) => {
    const capsule = found(tx, id);
    if (capsule.opened_at !== null || capsule.deferred) return;
    // Put away early, it would never be announced on its day.
    if (capsuleState(capsule, today) !== 'due') throw new RepositoryError(`capsule ${id} is still sealed`);
    tx.update(timeCapsules).set({ deferred: true, updated_at: now }).where(eq(timeCapsules.id, id)).run();
  });
}

/** Writes to one item of an opened letter; anything else is refused. */
function updateItem(db: Database, itemId: number, kind: CapsuleItemKind, patch: Partial<Pick<TimeCapsuleItemRow, 'outcome' | 'answer'>>, now: string): void {
  db.transaction((tx) => {
    const item = tx
      .select({ capsule_id: timeCapsuleItems.capsule_id })
      .from(timeCapsuleItems)
      .innerJoin(timeCapsules, eq(timeCapsules.id, timeCapsuleItems.capsule_id))
      .where(and(eq(timeCapsuleItems.id, itemId), eq(timeCapsuleItems.kind, kind), isNotNull(timeCapsules.opened_at)))
      .get();
    if (!item) throw new RepositoryError(`no ${kind} ${itemId} in an opened capsule`);
    tx.update(timeCapsuleItems).set(patch).where(eq(timeCapsuleItems.id, itemId)).run();
    tx.update(timeCapsules).set({ updated_at: now }).where(eq(timeCapsules.id, item.capsule_id)).run();
  });
}

/** How a prediction turned out; null takes the answer back. */
export function setOutcome(db: Database, itemId: number, outcome: CapsuleOutcome | null, now: string = nowTimestamp()): void {
  if (outcome !== null && !CAPSULE_OUTCOMES.includes(outcome)) throw new RepositoryError('capsule: unknown outcome');
  updateItem(db, itemId, 'prediction', { outcome }, now);
}

/** The answer to a question, trimmed; an empty one takes it back. */
export function setAnswer(db: Database, itemId: number, answer: string, now: string = nowTimestamp()): void {
  const clean = optionalText(answer.trim());
  if (clean && clean.length > ANSWER_MAX_LENGTH) throw new RepositoryError('capsule: answer too long');
  updateItem(db, itemId, 'question', { answer: clean }, now);
}

/** Always allowed. Its photo files go with the next `sweepPhotos`, answers to it stay without the link. */
export function deleteCapsule(db: Database, id: number): void {
  db.delete(timeCapsules).where(eq(timeCapsules.id, id)).run();
}

/** Removes every letter. Its own step because `clearJournal` keeps them (a CSV only describes entries). */
export function clearCapsules(db: Database): void {
  db.delete(timeCapsulePhotos).run();
  db.delete(timeCapsuleItems).run();
  db.delete(timeCapsules).run();
}

export interface CapsuleRows {
  capsules: TimeCapsuleRow[];
  items: TimeCapsuleItemRow[];
  photos: TimeCapsulePhotoRow[];
}

/** The raw rows, sealed content included. Only for backup, undo and merging, never for a screen. */
export function readCapsuleRows(db: Database): CapsuleRows {
  return {
    capsules: db.select().from(timeCapsules).orderBy(asc(timeCapsules.id)).all(),
    items: db.select().from(timeCapsuleItems).orderBy(asc(timeCapsuleItems.id)).all(),
    photos: db.select().from(timeCapsulePhotos).orderBy(asc(timeCapsulePhotos.id)).all(),
  };
}
