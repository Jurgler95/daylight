import { createEntry, createMood, listEntryDetails, listMoods, updateMood } from '@/db/repositories';
import { tidyStandards } from '@/db/repositories/standards';
import { createTestDb } from '@/db/testDb';
import { MoodTakenError, type Database } from '@/db/types';

/** No rename and no change of level may leave two moods that the clean-up on start folds into one. */
const byLevel = (db: Database, level: number) => listMoods(db).find((mood) => mood.level === level)!;
const taken = (write: () => unknown): string | null => {
  try {
    write();
    return null;
  } catch (error) {
    if (error instanceof MoodTakenError) return `${error.level}:${error.taken}`;
    throw error;
  }
};

describe('updateMood and moods that mean the same', () => {
  it('refuses the name of another mood of the level, folded, archived ones included', () => {
    const db = createTestDb();
    const custom = createMood(db, { label: 'Erschöpft', level: 2 });
    expect(taken(() => updateMood(db, byLevel(db, 2).id, { label: ' erschopft ' }))).toBe('2:Erschöpft');
    updateMood(db, custom.id, { archived: true });
    expect(taken(() => updateMood(db, byLevel(db, 2).id, { label: 'Erschöpft' }))).toBe('2:Erschöpft');
    expect(byLevel(db, 2).label).toBe('Schlecht');
    // On another level the same name is another mood.
    expect(taken(() => updateMood(db, byLevel(db, 3).id, { label: 'Erschöpft' }))).toBeNull();
  });

  it('refuses a standard name in another language that counts, next to the standard mood', () => {
    const db = createTestDb();
    const custom = createMood(db, { label: 'Prima', level: 4 });
    expect(taken(() => updateMood(db, custom.id, { label: 'Good' }))).toBe('4:Gut');
    expect(taken(() => updateMood(db, custom.id, { label: 'Toll' }))).toBeNull();
  });

  it('refuses a level where the name is taken and allows any other', () => {
    const db = createTestDb();
    const custom = createMood(db, { label: 'Good', level: 3 });
    expect(taken(() => updateMood(db, custom.id, { level: 4 }))).toBe('4:Gut');
    expect(listMoods(db).find((mood) => mood.id === custom.id)?.level).toBe(3);
    expect(taken(() => updateMood(db, custom.id, { level: 2 }))).toBeNull();
    // Name and level at once are judged together.
    expect(taken(() => updateMood(db, custom.id, { level: 4, label: 'Prima' }))).toBeNull();
  });

  it('allows its own name in another spelling, and leaves icon and archive alone where two were the same before', () => {
    const db = createTestDb();
    const gut = byLevel(db, 4);
    expect(updateMood(db, gut.id, { label: 'GUT' }).label).toBe('GUT');
    createMood(db, { label: 'Gut', level: 4 });
    expect(taken(() => updateMood(db, gut.id, { icon: 'emoticon', label: 'GUT', level: 4 }))).toBeNull();
    expect(taken(() => updateMood(db, gut.id, { archived: true }))).toBeNull();
  });

  it('puts a mood behind the ones of its new level, which keep standing for it', () => {
    const db = createTestDb();
    const [, gut, ok] = listMoods(db);
    updateMood(db, gut!.id, { level: 3 });
    expect(listMoods(db).filter((mood) => mood.level === 3).map((mood) => mood.id)).toEqual([ok!.id, gut!.id]);
    const { sort_order } = listMoods(db).at(-1)!;
    expect(updateMood(db, gut!.id, { level: 3, icon: 'emoticon' }).sort_order).toBe(sort_order);
  });

  it('what it allows survives the clean-up on start, and old entries follow the new level', () => {
    const db = createTestDb();
    const gut = byLevel(db, 4);
    const entry = createEntry(db, { date: '2026-03-01', time: '20:00', mood_id: gut.id });
    const custom = createMood(db, { label: 'Zufrieden', level: 4 });
    updateMood(db, gut.id, { level: 5 });
    updateMood(db, custom.id, { label: 'Gut' });
    const before = listMoods(db);
    tidyStandards(db, 'de');
    expect(listMoods(db)).toEqual(before);
    expect(listEntryDetails(db).find((row) => row.id === entry.id)).toMatchObject({ mood_id: gut.id, level: 5 });
  });
});
