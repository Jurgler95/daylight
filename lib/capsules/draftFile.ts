import { draftFileStorage } from '@/lib/entry/draftFile';

/** The unsealed letters (`draft.ts`), in a file of their own next to the entry drafts. */
export const capsuleDraftStorage = draftFileStorage('capsule-draft.json');
