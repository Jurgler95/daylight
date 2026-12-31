import { addTemplate, listActivities, listGroups } from '@/db/repositories';
import { createTestDb } from '@/db/testDb';
import type { MoodLevel } from '@/db/schema';
import { addDaysToDateString, type DateString } from '@/lib/dates';
import type { InsightDay } from '@/lib/insights/days';
import { buildLinks } from '@/lib/insights/links';

/** The same numbers on every run (mulberry32). */
function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DAYS = 180;
const START = '2026-01-01' as DateString;

it('keeps the link of headaches with worse days next to the activities about energy', () => {
  const db = createTestDb();
  addTemplate(db, 'body', ['headache']);
  addTemplate(db, 'energy', ['exhausted', 'energetic']);
  const groups = new Map(listGroups(db).map((group) => [group.id, group]));
  const all = listActivities(db);
  const id = (name: string) => all.find((activity) => activity.name === name)!.id;

  // Headaches drain energy, and the energy is what lowers the mood.
  const next = random(7);
  const normal = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
  const allDays = Array.from({ length: DAYS }, (_, i) => {
    const headache = next() < 0.15;
    const drained = (headache ? 1.3 : 0) + normal();
    const mean = Math.max(1, Math.min(5, Math.round(3.6 - 0.7 * drained + 0.6 * normal())));
    const activities = new Set<number>();
    if (headache) activities.add(id('Kopfschmerzen'));
    if (drained > 1) activities.add(id('Erschöpft'));
    if (drained < -1) activities.add(id('Voller Energie'));
    return { date: addDaysToDateString(START, i), mean, level: mean as MoodLevel, count: 1, activities, scales: new Map() } as unknown as InsightDay;
  });
  const levelOfHeadache = (marked: boolean) =>
    buildLinks({
      allDays,
      activities: all.map((activity) => ({ id: activity.id, describesMood: marked && groups.get(activity.group_id)!.describes_mood })),
      scales: [],
      health: [],
      today: addDaysToDateString(START, DAYS - 1),
    }).findings.find(({ factor, lag }) => factor.kind === 'activity' && factor.id === id('Kopfschmerzen') && lag === 0)?.level;

  expect(levelOfHeadache(true)).toBe('stable');
  // Without the mark of the energy group the headaches would be explained away.
  expect(levelOfHeadache(false)).toBeUndefined();
});
