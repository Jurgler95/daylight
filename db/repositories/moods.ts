import { and, asc, count, eq, max, ne } from 'drizzle-orm';

import { isStandardMood, moodIconForLevel } from '@/lib/daylio/known';
import { fold } from '@/lib/search/fold';

import { entries, moods, type Mood } from '../schema';
import { LastMoodError, MoodTakenError, type Database } from '../types';
import { assertLevel, assertName } from '../validate';

export function listMoods(db: Database, options: { includeArchived?: boolean } = {}): Mood[] {
  return db
    .select()
    .from(moods)
    .where(options.includeArchived ? undefined : eq(moods.archived, false))
    .orderBy(asc(moods.sort_order), asc(moods.id))
    .all();
}

export function getMood(db: Database, id: number): Mood | undefined {
  return db.select().from(moods).where(eq(moods.id, id)).get();
}

/** New moods go to the end of the list and take the standard icon of their level unless given one. */
export function createMood(db: Database, input: { label: string; level: number; icon?: string; sort_order?: number }): Mood {
  const level = assertLevel(input.level);
  const last = db.select({ value: max(moods.sort_order) }).from(moods).get()?.value ?? -1;
  return db
    .insert(moods)
    .values({
      label: assertName(input.label, 'label'),
      level,
      icon: input.icon ?? moodIconForLevel(level),
      sort_order: input.sort_order ?? last + 1,
    })
    .returning()
    .get();
}

/**
 * Throws `MoodTakenError` when mood `id` with this name and level would mean the same as another
 * mood of that level, archived ones included: the same folded name, or both the app's own name of
 * the level in one of the languages that count (`standardLanguages`). `updateMood` checks this
 * itself; the page asks first, so a change of level is not confirmed and refused afterwards.
 */
export function assertMoodFree(db: Database, id: number, label: string, level: number): void {
  const standard = isStandardMood(label, level);
  const twin = db
    .select()
    .from(moods)
    .where(and(eq(moods.level, assertLevel(level)), ne(moods.id, id)))
    .all()
    .find((other) => fold(other.label.trim()) === fold(label.trim()) || (standard && isStandardMood(other.label, level)));
  if (twin) throw new MoodTakenError(twin.label, level);
}

/** Throws `MoodTakenError` for a name or level another mood stands for, and `LastMoodError` when archiving would leave nothing to pick in the editor. */
export function updateMood(db: Database, id: number, patch: Partial<Pick<Mood, 'label' | 'level' | 'icon' | 'sort_order' | 'archived'>>): Mood {
  const clean = { ...patch };
  if (clean.label !== undefined) clean.label = assertName(clean.label, 'label');
  if (clean.level !== undefined) clean.level = assertLevel(clean.level);
  const before = getMood(db, id);
  const label = clean.label ?? before?.label;
  const level = clean.level ?? before?.level;
  if (before && label !== undefined && level !== undefined && (label !== before.label || level !== before.level)) assertMoodFree(db, id, label, level);
  // Behind the moods of the new level, whose first one stands for it on widget and reminder.
  if (before && level !== before.level && clean.sort_order === undefined) {
    clean.sort_order = (db.select({ value: max(moods.sort_order) }).from(moods).get()?.value ?? -1) + 1;
  }
  if (clean.archived) {
    const others = db.select({ n: count() }).from(moods).where(and(eq(moods.archived, false), ne(moods.id, id))).get()?.n ?? 0;
    if (others === 0) throw new LastMoodError('at least one mood has to stay');
  }
  return db.update(moods).set(clean).where(eq(moods.id, id)).returning().get();
}

/** How many entries use each mood. Moods without any are absent. */
export function moodUsage(db: Database): Map<number, number> {
  const rows = db.select({ id: entries.mood_id, n: count() }).from(entries).groupBy(entries.mood_id).all();
  return new Map(rows.map((row) => [row.id, row.n]));
}
