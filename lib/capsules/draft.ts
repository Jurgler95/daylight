import { isReplyTarget, type ReplyTarget } from '@/db/repositories/capsules';
import type { Database } from '@/db/types';
import { isDateString, type DateString } from '@/lib/dates';
import type { DraftStorage } from '@/lib/entry/savedDrafts';
import { isPhotoName } from '@/lib/photos/store';

import { CAPSULE_MONTHS, cleanItems, openOnProblem, type CapsuleTerm } from './rules';

/**
 * Letters not sealed yet, kept on the device like the drafts of the entry editor
 * (`lib/entry/savedDrafts.ts`), but without an age limit: a letter may take weeks. One small JSON
 * text holds the draft of a new letter and one per answered letter. It is not in the database, so
 * no backup ever holds it. Its photos lie in the photo folder already and are spared by every
 * cleanup (`keptPhotoNames`). Whatever cannot be read is dropped silently, never shown in an error.
 */

/** A new letter, or the answer to one, named like a `ReplyTarget`: after a replace its id alone may mean another letter. */
export type CapsuleDraftKey = 'new' | `reply:${number}@${string}`;

export interface CapsuleDraft {
  body: string;
  predictions: string[];
  questions: string[];
  /** File names in display order. */
  photos: string[];
  /** The choice, not the day it leads to; null while it is missing. */
  term: CapsuleTerm | null;
  /** Whether the time was picked by hand; missing in drafts from 1.7.1. */
  term_chosen?: boolean;
  /** The answered letter; null for a new one and once that letter is gone. */
  reply_to: ReplyTarget | null;
}

const VERSION = 1;

export function capsuleDraftKey(target?: ReplyTarget | null): CapsuleDraftKey {
  return target ? `reply:${target.id}@${target.created_at}` : 'new';
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isDraftKey = (key: string): key is CapsuleDraftKey => key === 'new' || /^reply:[1-9]\d*@./.test(key);
const texts = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);

function parseTerm(value: unknown): CapsuleTerm | null {
  if (!isRecord(value)) return null;
  if (value.kind === 'months') {
    const months = CAPSULE_MONTHS.find((choice) => choice === value.months);
    return months ? { kind: 'months', months } : null;
  }
  return value.kind === 'date' && typeof value.date === 'string' && isDateString(value.date) ? { kind: 'date', date: value.date } : null;
}

function parseTarget(value: unknown): ReplyTarget | null {
  if (!isRecord(value) || typeof value.id !== 'number' || typeof value.created_at !== 'string') return null;
  return { id: value.id, created_at: value.created_at };
}

/** Forgiving field by field: a broken choice of time must not cost the text or the photos. */
function parseDraft(value: unknown): CapsuleDraft | null {
  if (!isRecord(value) || typeof value.body !== 'string') return null;
  return {
    body: value.body,
    predictions: texts(value.predictions),
    questions: texts(value.questions),
    photos: [...new Set(texts(value.photos).filter(isPhotoName))],
    term: parseTerm(value.term),
    ...(typeof value.term_chosen === 'boolean' ? { term_chosen: value.term_chosen } : {}),
    reply_to: parseTarget(value.reply_to),
  };
}

type Drafts = Map<CapsuleDraftKey, CapsuleDraft>;

function readAll(storage: DraftStorage): Drafts {
  const drafts: Drafts = new Map();
  try {
    const parsed: unknown = JSON.parse(storage.read() ?? 'null');
    if (!isRecord(parsed) || parsed.version !== VERSION || !isRecord(parsed.drafts)) return drafts;
    for (const [key, value] of Object.entries(parsed.drafts)) {
      const draft = isDraftKey(key) ? parseDraft(value) : null;
      if (draft) drafts.set(key as CapsuleDraftKey, draft);
    }
  } catch {
    // Unreadable counts as none.
  }
  return drafts;
}

/** Never throws: a draft that cannot be written only means one less safety net. */
function writeAll(storage: DraftStorage, drafts: Drafts): void {
  try {
    if (drafts.size === 0) storage.remove();
    else storage.write(JSON.stringify({ version: VERSION, drafts: Object.fromEntries(drafts) }));
  } catch {
    // Nothing to do: the screen keeps working on what it holds.
  }
}

/** Nothing written and nothing picked; the time alone is not worth keeping. */
export function isEmptyCapsuleDraft(draft: CapsuleDraft): boolean {
  return draft.body.trim() === '' && cleanItems(draft.predictions).length === 0 && cleanItems(draft.questions).length === 0 && draft.photos.length === 0;
}

/** Keeps the draft; an empty one is removed instead. */
export function writeCapsuleDraft(storage: DraftStorage, key: CapsuleDraftKey, draft: CapsuleDraft): void {
  if (isEmptyCapsuleDraft(draft)) return removeCapsuleDraft(storage, key);
  writeAll(storage, readAll(storage).set(key, draft));
}

/** After sealing and on "Verwerfen". */
export function removeCapsuleDraft(storage: DraftStorage, key: CapsuleDraftKey): void {
  const drafts = readAll(storage);
  if (drafts.delete(key)) writeAll(storage, drafts);
}

/** "Alle Daten löschen". */
export function removeAllCapsuleDrafts(storage: DraftStorage): void {
  writeAll(storage, new Map());
}

/**
 * The unsealed letters for the list, a new one first. Only which letter each one answers, nothing of
 * its content. All of them without a letter to answer are one and the same draft to the reader: the
 * one that opens as a new letter (`openCapsuleDraft`), so at most one of them is named.
 */
export function listCapsuleDrafts(storage: DraftStorage, db: Database): { key: CapsuleDraftKey; reply_to: number | null }[] {
  const drafts = [...readAll(storage)].map(([key, draft]) => ({ key, reply_to: draft.reply_to && isReplyTarget(db, draft.reply_to) ? draft.reply_to.id : null }));
  const plain = drafts.find((draft) => draft.key === 'new') ?? drafts.find((draft) => draft.reply_to === null);
  return [...(plain ? [plain] : []), ...drafts.filter((draft) => draft !== plain && draft.reply_to !== null)];
}

/** Photos of every unsealed letter: in no row yet, so each cleanup must leave them. */
export function capsuleDraftPhotos(storage: DraftStorage): Set<string> {
  return new Set([...readAll(storage).values()].flatMap((draft) => draft.photos));
}

/**
 * The draft to go on with when the writing screen opens, or null. Photos whose file is gone are left
 * out, and a fixed date that is too near by now (or too far) counts as not chosen. An answer whose
 * letter is gone, or whose id means another letter by now, becomes a plain new letter. No screen
 * leads to its own key any more then, so opening a new letter picks it up from there.
 */
export function openCapsuleDraft(storage: DraftStorage, db: Database, key: CapsuleDraftKey, today: DateString, hasPhoto: (name: string) => boolean): CapsuleDraft | null {
  const drafts = readAll(storage);
  const answers = (draft: CapsuleDraft) => draft.reply_to !== null && isReplyTarget(db, draft.reply_to);
  if (key === 'new' && !drafts.has('new')) {
    const orphan = [...drafts].find(([, draft]) => !answers(draft));
    if (orphan) {
      drafts.delete(orphan[0]);
      drafts.set('new', { ...orphan[1], reply_to: null });
      writeAll(storage, drafts);
    }
  }
  const draft = drafts.get(key);
  if (!draft) return null;
  return {
    ...draft,
    photos: draft.photos.filter(hasPhoto),
    term: draft.term?.kind === 'date' && openOnProblem(draft.term.date, today) ? null : draft.term,
    reply_to: answers(draft) ? draft.reply_to : null,
  };
}
