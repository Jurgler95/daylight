import { addTemplate, listActivities, listGroups } from '@/db/repositories';
import { createTestDb } from '@/db/testDb';
import type { MoodLevel } from '@/db/schema';
import { addDaysToDateString, type DateString } from '@/lib/dates';
import type { InsightDay } from '@/lib/insights/days';
import { buildLinks } from '@/lib/insights/links';

import { templateActivityName, type TemplateActivityKey, type TemplateKey } from '../catalog';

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
/** Any will do: with the marks every seed gives the same, without them about nine in ten do (tried with 200). */
const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);

/**
 * A trigger that lowers the mood only through a state it brings on, taken over from two templates.
 * Returns the level of the trigger's link with the same day's mood for every seed.
 */
function levelsOfTrigger(from: [TemplateKey, TemplateActivityKey], through: [TemplateKey, TemplateActivityKey], marks: 'as taken over' | 'none') {
  const db = createTestDb();
  addTemplate(db, from[0], [from[1]]);
  addTemplate(db, through[0], [through[1]]);
  const describing = new Set(listGroups(db).filter((group) => group.describes_mood).map((group) => group.id));
  const all = listActivities(db);
  const [trigger, state] = [from[1], through[1]].map((key) => all.find((activity) => activity.name === templateActivityName(key))!.id) as [number, number];

  return SEEDS.map((seed) => {
    const next = random(seed);
    const allDays = Array.from({ length: DAYS }, (_, i) => {
      const activities = new Set<number>();
      if (next() < 0.25) activities.add(trigger);
      if (next() < (activities.has(trigger) ? 0.8 : 0.15)) activities.add(state);
      const mean = (activities.has(state) ? 2 : 4) + (next() < 0.3 ? 1 : 0) - (next() < 0.3 ? 1 : 0);
      return { date: addDaysToDateString(START, i), mean, level: mean as MoodLevel, count: 1, activities, scales: new Map() } as unknown as InsightDay;
    });
    return buildLinks({
      allDays,
      activities: all.map((activity) => ({ id: activity.id, describesMood: marks === 'as taken over' && describing.has(activity.group_id) })),
      scales: [],
      health: [],
      today: addDaysToDateString(START, DAYS - 1),
    }).findings.find(({ factor, lag }) => factor.kind === 'activity' && factor.id === trigger && lag === 0)?.level;
  });
}

it.each([
  ['headaches', 'energy', ['body', 'headache'], ['energy', 'exhausted']],
  ['a disrupted routine', 'overwhelm', ['senses', 'routineDisrupted'], ['overwhelm', 'shutdown']],
] as const)('keeps the link of %s with worse days next to the group %s', (_trigger, _group, from, through) => {
  expect(levelsOfTrigger([...from], [...through], 'as taken over')).toEqual(SEEDS.map(() => 'stable'));
  // Without the mark of its group the state explains the trigger away, but for a chance find.
  const lost = levelsOfTrigger([...from], [...through], 'none').filter((level) => level === undefined);
  expect(lost.length).toBeGreaterThan(SEEDS.length / 2);
});
