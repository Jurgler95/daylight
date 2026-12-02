import { carriedScaleValues, createEntry, createScale, listMoods, updateScale } from '../repositories';
import { createTestDb } from '../testDb';

/** "Letzten Wert übernehmen": what a new entry on a day starts with. */
describe('carried scale values', () => {
  function setup() {
    const db = createTestDb();
    const mood = listMoods(db)[2]!.id;
    const weight = createScale(db, { name: 'Gewicht', kind: 'number', unit: 'kg', decimals: 1 });
    const job = createScale(db, { name: 'Zufriedenheit im Job', min: 1, max: 5 });
    const stress = createScale(db, { name: 'Stress', min: 1, max: 5 });
    updateScale(db, weight.id, { carry_over: true });
    updateScale(db, job.id, { carry_over: true });
    return { db, mood, weight, job, stress };
  }

  it('takes the latest value before the day, however long ago, only for scales set to carry over', () => {
    const { db, mood, weight, job, stress } = setup();
    createEntry(db, { date: '2026-09-01', time: '08:00', mood_id: mood, scales: [{ scale_id: weight.id, value: 80.2 }] });
    createEntry(db, { date: '2026-09-10', time: '07:00', mood_id: mood, scales: [{ scale_id: weight.id, value: 79.5 }, { scale_id: stress.id, value: 4 }] });
    createEntry(db, { date: '2026-09-10', time: '21:00', mood_id: mood, scales: [{ scale_id: weight.id, value: 79.9 }, { scale_id: job.id, value: 3 }] });
    // A later day does not count for an earlier one.
    createEntry(db, { date: '2026-09-25', time: '08:00', mood_id: mood, scales: [{ scale_id: weight.id, value: 78 }] });

    expect(carriedScaleValues(db, '2026-09-20')).toEqual({ [weight.id]: 79.9, [job.id]: 3 });
    expect(carriedScaleValues(db, '2026-09-05')).toEqual({ [weight.id]: 80.2 });
    expect(carriedScaleValues(db, '2026-08-01')).toEqual({});
  });

  it('carries nothing into a day that already holds a value for the scale', () => {
    const { db, mood, weight, job } = setup();
    createEntry(db, { date: '2026-09-19', time: '08:00', mood_id: mood, scales: [{ scale_id: weight.id, value: 80 }, { scale_id: job.id, value: 4 }] });
    createEntry(db, { date: '2026-09-20', time: '08:00', mood_id: mood, scales: [{ scale_id: job.id, value: 2 }] });

    expect(carriedScaleValues(db, '2026-09-20')).toEqual({ [weight.id]: 80 });
  });

  it('never carries a duration over, even marked (say from a backup), and leaves out scales switched off or archived', () => {
    const { db, mood, weight, job } = setup();
    const sport = createScale(db, { name: 'Sport', kind: 'duration' });
    updateScale(db, sport.id, { carry_over: true });
    createEntry(db, { date: '2026-09-19', time: '08:00', mood_id: mood, scales: [{ scale_id: weight.id, value: 80 }, { scale_id: job.id, value: 4 }, { scale_id: sport.id, value: 45 }] });
    expect(carriedScaleValues(db, '2026-09-20')).toEqual({ [weight.id]: 80, [job.id]: 4 });

    updateScale(db, weight.id, { carry_over: false });
    updateScale(db, job.id, { archived: true });
    expect(carriedScaleValues(db, '2026-09-20')).toEqual({});
  });
});
