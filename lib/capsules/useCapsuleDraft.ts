import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { getDb } from '@/db';
import { getCapsule, hasCapsules } from '@/db/repositories/capsules';
import type { Database } from '@/db/types';
import type { DateString } from '@/lib/dates';
import { debounce, DRAFT_SAVE_DELAY_MS, type DraftStorage } from '@/lib/entry/savedDrafts';
import { filePhotoStore } from '@/lib/photos/fileStore';

import { capsuleDraftKey, openCapsuleDraft, removeCapsuleDraft, writeCapsuleDraft, type CapsuleDraft, type CapsuleDraftKey } from './draft';
import { capsuleDraftStorage } from './draftFile';
import { defaultTerm, newYearGreeting, replyTerm } from './rules';

export interface DraftStart {
  key: CapsuleDraftKey;
  draft: CapsuleDraft;
  /** Goes on with a kept draft instead of an empty sheet. */
  resumed: boolean;
}

/**
 * Nothing chosen by hand: no time at all (its date has come too close), or still the suggested one.
 * A draft from 1.7.1 does not say, there the time itself has to match the suggestion.
 */
function isSuggested({ term, term_chosen: chosen }: CapsuleDraft, isFirst: boolean): boolean {
  if (term !== null && chosen !== undefined) return !chosen;
  return term === null || (term.kind === 'months' && term.months === (isFirst ? 3 : 12));
}

/**
 * What the writing screen opens on: the kept draft, or an empty sheet with the time that fits.
 * `forNewYear`: it comes from the card that promises the new year's day. A kept draft of a new letter
 * takes it over as long as its time is still the one suggested at first, a time chosen since stays.
 */
export function startCapsuleDraft(
  storage: DraftStorage,
  db: Database,
  replyTo: number | null,
  today: DateString,
  hasPhoto: (name: string) => boolean,
  forNewYear = false,
): DraftStart {
  const answered = replyTo === null ? undefined : getCapsule(db, replyTo);
  // Undoing an import can close a letter again whose answer was begun: that one goes on all the same.
  if (answered && answered.opened_at === null) {
    const begun = capsuleDraftKey(answered);
    const kept = openCapsuleDraft(storage, db, begun, today, hasPhoto);
    if (kept) return { key: begun, draft: kept, resumed: true };
  }
  // A new answer needs a letter that was read; anything else is a new letter.
  const target = answered && answered.opened_at !== null ? answered : null;
  const key = capsuleDraftKey(target);
  const kept = openCapsuleDraft(storage, db, key, today, hasPhoto);
  const greeting = forNewYear ? newYearGreeting(today) : null;
  if (kept) return { key, draft: greeting && isSuggested(kept, !hasCapsules(db)) ? { ...kept, term: { kind: 'date', date: greeting.openOn }, term_chosen: false } : kept, resumed: true };
  return {
    key,
    resumed: false,
    draft: {
      body: '',
      predictions: [],
      questions: [],
      photos: [],
      term: target ? replyTerm(target, today) : defaultTerm(today, !hasCapsules(db)),
      term_chosen: false,
      reply_to: target ? { id: target.id, created_at: target.created_at } : null,
    },
  };
}

/**
 * Holds the letter being written and keeps it on the device: shortly after the last change, at once
 * for a photo (until then nothing protects its file from the cleanup) and when the screen goes.
 * After `finish` nothing is written any more, so a sealed letter never comes back as a draft.
 */
export function createDraftKeeper(storage: DraftStorage, start: DraftStart) {
  let current = start.draft;
  let finished = false;
  const write = () => {
    if (!finished) writeCapsuleDraft(storage, start.key, current);
  };
  const later = debounce(write, DRAFT_SAVE_DELAY_MS);
  return {
    get: () => current,
    update: (change: (draft: CapsuleDraft) => Partial<CapsuleDraft>, now = false): CapsuleDraft => {
      current = { ...current, ...change(current) };
      if (now) {
        later.cancel();
        write();
      } else later.schedule();
      return current;
    },
    flush: () => later.flush(),
    finish: () => {
      finished = true;
      later.cancel();
      removeCapsuleDraft(storage, start.key);
    },
  };
}

export function useCapsuleDraft(replyTo: number | null, today: DateString, forNewYear = false) {
  const [start] = useState(() => startCapsuleDraft(capsuleDraftStorage, getDb(), replyTo, today, (name) => filePhotoStore.has(name), forNewYear));
  const [keeper] = useState(() => createDraftKeeper(capsuleDraftStorage, start));
  const [draft, setDraft] = useState(start.draft);

  useEffect(() => {
    // Android may end the app any time once it is in the background.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') keeper.flush();
    });
    return () => {
      subscription.remove();
      keeper.flush();
    };
  }, [keeper]);

  return {
    draft,
    resumed: start.resumed,
    /** The newest state, for whatever comes back later than the last render (the photo picker). */
    current: keeper.get,
    update: (change: Partial<CapsuleDraft>) => setDraft(keeper.update(() => change)),
    updatePhotos: (change: (photos: string[]) => string[]) => setDraft(keeper.update((latest) => ({ photos: change(latest.photos) }), true)),
    finish: keeper.finish,
  };
}
