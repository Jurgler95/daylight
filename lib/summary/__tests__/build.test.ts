import { NO_SLEEP_DETAILS } from '@/db/repositories/health';
import type { HealthDay } from '@/db/schema';
import { addDaysToDateString, type DateString } from '@/lib/dates';
import { buildDays } from '@/lib/insights/days';
import type { Links } from '@/lib/insights/links';

import { buildSummary, MIN_GRID_PHOTOS, summaryLinks, yearShowsLinks, type MonthSummary, type SummaryEntry, type SummarySource, type YearSummary } from '../build';
import { parseSummaryKey } from '../period';

const d = (value: string) => value as DateString;
let nextId = 1;

function e(date: string, level: number, patch: Partial<SummaryEntry> = {}): SummaryEntry {
  return { id: nextId++, date, time: '20:00', level, activity_ids: [], note_title: null, note: null, photos: [], ...patch };
}

/** `levels.length` consecutive days from `start`, one entry each; `patch` adds to the i-th. */
function days(start: string, levels: number[], patch: (i: number) => Partial<SummaryEntry> = () => ({})): SummaryEntry[] {
  return levels.map((level, i) => e(addDaysToDateString(d(start), i), level, patch(i)));
}

const times = (n: number, level: number) => Array.from({ length: n }, () => level);

function source(entries: SummaryEntry[], patch: Partial<SummarySource> = {}): SummarySource {
  return {
    entries: [...entries].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)),
    turningPoints: [],
    experiments: [],
    health: null,
    scales: [],
    moodActivityIds: new Set(),
    hiddenDays: new Set(),
    streaksEnabled: true,
    today: d('2026-12-05'),
    ...patch,
  };
}

const month = (s: SummarySource, key = '2026-11') => buildSummary(s, parseSummaryKey(key)!) as MonthSummary;
const year = (s: SummarySource, key = '2026') => buildSummary(s, parseSummaryKey(key)!) as YearSummary;
const history = days('2026-09-01', times(30, 3));

describe('month', () => {
  it('drops every section without enough data', () => {
    const summary = month(source(days('2026-11-03', times(5, 3))));
    expect(summary.sections).toEqual(['overview']);
    expect(summary.stats).toEqual({ days: 5, entries: 5, photos: 0, mean: 3 });
    expect(summary.band).toHaveLength(30);
    expect(summary.band.filter((day) => day.level !== null)).toHaveLength(5);
    expect(summary.timeline).toEqual([]);
    expect(summary.comparison).toBeNull();
    expect(summary.topActivities).toEqual([]);
    expect(summary.goodDayActivity).toBeNull();
    expect(summary.words).toEqual([]);
    expect(summary.photos).toEqual([]);
  });

  it('has a band of 29 days in February of a leap year', () => {
    const summary = month(source(days('2028-02-25', times(5, 3)), { today: d('2028-03-02') }), '2028-02');
    expect(summary.band).toHaveLength(29);
    expect(summary.band[28]).toEqual({ date: '2028-02-29', level: 3 });
  });

  it('fills every section from a full month', () => {
    const sport = 7;
    const glad = 8;
    const november = days(
      '2026-11-01',
      Array.from({ length: 30 }, (_, i) => (i % 2 ? 5 : 3)),
      (i) => ({
        activity_ids: i % 2 ? [sport, glad] : i % 3 ? [] : [sport],
        note: i < 8 ? `Spaziergang ${i}` : null,
        photos: i < 5 ? [`p${i}.jpg`] : [],
      }),
    );
    const summary = month(
      source([...days('2026-10-01', times(31, 3)), ...november], {
        moodActivityIds: new Set([glad]),
        turningPoints: [{ id: 3, date: '2026-11-12', title: 'Umzug' }],
        experiments: [{ id: 4, title: 'Kein Kaffee', start_date: '2026-10-20', end_date: '2026-11-16' }],
      }),
    );
    expect(summary.sections).toEqual(['overview', 'shaped', 'timeline', 'photos', 'milestones']);
    expect(summary.comparison).toMatchObject({ unit: 'month', previous: '2026-10-01', previousMean: 3, comparison: 'higher' });
    // The tag that describes the mood is never among the most common activities.
    expect(summary.topActivities).toEqual([{ activityId: sport, days: 20 }]);
    expect(summary.goodDayActivity?.activityId).toBe(sport);
    expect(summary.words).toEqual([{ word: 'Spaziergang', days: 8 }]);
    expect(summary.photos).toHaveLength(5);
    expect(summary.turningPoints).toEqual([{ id: 3, date: '2026-11-12', title: 'Umzug' }]);
    expect(summary.experiments.map((x) => x.id)).toEqual([4]);
    const first = summary.timeline[0]!;
    expect(first.entryIds).toHaveLength(1);
    expect(first.note === null || first.note.length <= 160).toBe(true);
    expect(summary.timeline.find((day) => day.date === '2026-11-12')?.turningPoint).toEqual({ id: 3, title: 'Umzug' });
  });

  it('leaves a turning point on a hidden day out of the milestones', () => {
    const november = days('2026-11-01', times(10, 3));
    const summary = month(source([...days('2026-10-01', times(31, 3)), ...november], { turningPoints: [{ id: 3, date: '2026-11-04', title: 'Umzug' }], hiddenDays: new Set(['2026-11-04']) }));
    expect(summary.turningPoints).toEqual([]);
    expect(summary.sections).not.toContain('milestones');
  });

  it('says how the month compares only with enough days on both sides, and carefully', () => {
    const compare = (previous: number[], current: number[]) =>
      month(source([...days('2026-10-01', previous), ...days('2026-11-01', current)])).comparison?.comparison ?? null;
    expect(compare(times(4, 3), times(10, 3))).toBeNull();
    expect(compare(times(10, 3), times(10, 3))).toBe('similar');
    expect(compare(times(10, 3), [...times(7, 3), ...times(3, 4)])).toBe('slightlyHigher');
    expect(compare(times(10, 3), times(10, 2))).toBe('lower');
  });

  it('needs four photos for the grid and a word on three days', () => {
    const few = month(source(days('2026-11-01', times(6, 3), (i) => ({ photos: i < MIN_GRID_PHOTOS - 1 ? [`p${i}.jpg`] : [], note: i < 2 ? 'Garten' : null }))));
    expect(few.photos).toEqual([]);
    expect(few.words).toEqual([]);
    expect(few.stats.photos).toBe(MIN_GRID_PHOTOS - 1);
  });

  it('keeps hidden days out of the timeline, the photos and the words, but counts them', () => {
    const november = days('2026-11-01', [1, 3, 3, 3, 3, 3, 3, 3], (i) => ({ photos: i < 4 ? [`p${i}.jpg`] : [], note: i < 3 ? 'Klinik' : null }));
    const shown = month(source([...history, ...november]));
    expect(shown.timeline.map((day) => day.date)).toContain('2026-11-01');
    expect(shown.photos).toHaveLength(4);
    expect(shown.words.map((w) => w.word)).toEqual(['Klinik']);
    const hidden = month(source([...history, ...november], { hiddenDays: new Set(['2026-11-01']) }));
    expect(hidden.timeline.map((day) => day.date)).not.toContain('2026-11-01');
    expect(hidden.photos).toEqual([]);
    expect(hidden.words).toEqual([]);
    expect(hidden.stats.days).toBe(8);
    expect(hidden.band[0]!.level).toBe(1);
  });

  it('notes the return to the usual range after a hard day', () => {
    const summary = month(source([...history, ...days('2026-11-01', [1, 2, 3, 3, 3])]));
    expect(summary.timeline[0]).toMatchObject({ date: '2026-11-01', position: 'below', recovered: true });
  });

  it('cuts a long note at a word and says so', () => {
    const long = 'Heute war ein langer Tag mit vielen Wegen '.repeat(10);
    const summary = month(source([...history, ...days('2026-11-01', [5, 3, 3, 3, 3], (i) => ({ note: i === 0 ? long : null }))]));
    const day = summary.timeline[0]!;
    expect(day.noteCut).toBe(true);
    expect(day.note!.length).toBeLessThanOrEqual(160);
    expect(long.startsWith(day.note!)).toBe(true);
    expect(day.note!.endsWith(' ')).toBe(false);
  });
});

describe('year', () => {
  const diary = () => days('2026-01-01', Array.from({ length: 340 }, (_, i) => (i >= 100 && i < 110 ? 4 : i % 11 === 0 ? 5 : i % 17 === 0 ? 1 : 3)));

  it('is "bisher" until 31 December and counts only up to today', () => {
    const early = year(source(diary(), { today: d('2026-12-01') }));
    expect(early.soFar).toBe(true);
    expect(early.stats.days).toBe(335);
    const late = year(source(diary(), { today: d('2027-01-02') }));
    expect(late.soFar).toBe(false);
    expect(late.stats.days).toBe(340);
    expect(late.pixels).toHaveLength(12);
  });

  it('has a chapter per month with entries, the longest good phase and the best month', () => {
    const summary = year(source(diary(), { today: d('2027-01-02') }));
    expect(summary.chapters.map((chapter) => chapter.month.slice(5, 7))).toEqual(['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12']);
    expect(summary.timeline.every((day) => summary.chapters.some((chapter) => day.date.startsWith(chapter.month.slice(0, 7))))).toBe(true);
    // Ten days at "Gut" with a "Super" day on either side (days 99 and 110).
    expect(summary.bestPhase).toMatchObject({ start: '2026-04-10', days: 12, streakWord: true });
    expect(summary.bestMonth).not.toBeNull();
    expect(summary.sections).toEqual(['overview', 'chapters', 'phases', 'closing']);
  });

  it('names the good phase without the streak word when "Serie und Erfolge" is off', () => {
    expect(year(source(diary(), { today: d('2027-01-02'), streaksEnabled: false })).bestPhase?.streakWord).toBe(false);
  });

  it('shows health only when it is on and has enough values', () => {
    const health: HealthDay[] = Array.from({ length: 200 }, (_, i) => ({
      date: addDaysToDateString(d('2026-01-01'), i),
      steps: i < 31 ? 3000 : 6000 + (i > 150 ? 4000 : 0),
      sleep_minutes: 420,
      resting_hr: null,
      exercise_minutes: null,
      synced_at: '2026-08-01T00:00:00Z',
      restored: false, ...NO_SLEEP_DETAILS,
    }));
    expect(year(source(diary(), { today: d('2027-01-02') })).health).toBeNull();
    const summary = year(source(diary(), { today: d('2027-01-02'), health }));
    expect(summary.sections).toContain('health');
    const steps = summary.health!.find((metric) => metric.metric === 'steps')!;
    expect(steps.least?.month).toBe('2026-01-01');
    expect(steps.most?.month).toBe('2026-06-01');
    // The same sleep every month has no best and worst month.
    expect(summary.health!.find((metric) => metric.metric === 'sleep')).toMatchObject({ mean: 420, most: null, least: null });
    expect(year(source(diary(), { today: d('2027-01-02'), health: health.slice(0, 20) })).health).toBeNull();
  });

  it('lists turning points and experiments of the year, with a verdict once an experiment is over', () => {
    const summary = year(
      source(diary(), {
        today: d('2027-01-02'),
        turningPoints: [{ id: 1, date: '2026-05-01', title: 'Neue Stelle' }, { id: 2, date: '2025-05-01', title: 'Alt' }],
        experiments: [{ id: 9, title: 'Früher schlafen', start_date: '2026-07-01', end_date: '2026-07-28' }],
      }),
    );
    expect(summary.turningPoints.map((point) => point.id)).toEqual([1]);
    expect(summary.experiments).toHaveLength(1);
    expect(summary.experiments[0]!.verdict).not.toBeNull();
    expect(summary.sections).toContain('milestones');
  });

  it('takes words of the year from five days on, not from hidden days', () => {
    const entries = diary().map((entry, i) => (i < 5 ? { ...entry, note: 'Chor heute' } : entry));
    expect(year(source(entries, { today: d('2027-01-02') })).words).toEqual([{ word: 'Chor', days: 5 }]);
    expect(year(source(entries, { today: d('2027-01-02'), hiddenDays: new Set(['2026-01-01']) })).words).toEqual([]);
  });
});

describe('what shaped the period (V2)', () => {
  const [a, b, c, d4, e, mood] = [1, 2, 3, 4, 5, 6];
  /** Ten days of November; `ids(i)` names the activities of the i-th day. */
  const november = (ids: (i: number) => number[], note: (i: number) => string | null = () => null) =>
    days('2026-11-01', times(10, 3), (i) => ({ activity_ids: ids(i), note: note(i) }));

  it('names the three most common activities, a tie going to the lower id', () => {
    // a on 6 days, b, c and d on 4 each, e on 2, the mood tag on all 10.
    const summary = month(source(november((i) => [mood, ...(i < 6 ? [a] : []), ...(i < 4 ? [d4, c, b] : []), ...(i < 2 ? [e] : [])]), { moodActivityIds: new Set([mood]) }));
    expect(summary.topActivities).toEqual([
      { activityId: a, days: 6 },
      { activityId: b, days: 4 },
      { activityId: c, days: 4 },
    ]);
    expect(summary.sections).toContain('shaped');
  });

  it('names fewer than three when fewer reach three days', () => {
    const summary = month(source(november((i) => [...(i < 5 ? [a] : []), ...(i < 3 ? [b] : []), ...(i < 2 ? [c] : [])])));
    expect(summary.topActivities.map((top) => top.activityId)).toEqual([a, b]);
  });

  it('leaves out the activities that describe the mood, also on their own', () => {
    const summary = month(source(november(() => [mood]), { moodActivityIds: new Set([mood]) }));
    expect(summary.topActivities).toEqual([]);
    expect(summary.sections).not.toContain('shaped');
  });

  it('counts no activity and no word of a hidden day', () => {
    const entries = november(
      (i) => (i < 3 ? [a] : []),
      (i) => (i < 3 ? 'Klinik' : null),
    );
    expect(month(source(entries)).topActivities).toEqual([{ activityId: a, days: 3 }]);
    const hidden = month(source(entries, { hiddenDays: new Set(['2026-11-02']) }));
    expect(hidden.topActivities).toEqual([]);
    expect(hidden.words).toEqual([]);
    expect(hidden.sections).not.toContain('shaped');
  });

  it('names the three most common words of a month, most days first and a tie in alphabetical order', () => {
    const note = (i: number) => [i < 5 ? 'Garten' : '', i < 3 ? 'Lesen Kino Chor' : '', i < 2 ? 'Meer' : ''].join(' ').trim() || null;
    const summary = month(source(november(() => [], note)));
    expect(summary.words).toEqual([
      { word: 'Garten', days: 5 },
      { word: 'Chor', days: 3 },
      { word: 'Kino', days: 3 },
    ]);
    expect(summary.sections).toContain('shaped');
  });

  it('names fewer than three words when fewer come up on three days', () => {
    const summary = month(source(november(() => [], (i) => (i < 4 ? 'Garten' : i < 6 ? 'Meer' : null))));
    expect(summary.words).toEqual([{ word: 'Garten', days: 4 }]);
  });

  it('names up to five words and three activities in a year, and compares with the year before', () => {
    const vocabulary = ['Chor', 'Garten', 'Kino', 'Lesen', 'Meer', 'Wald', 'Zug'];
    const entries = [
      ...days('2025-01-01', times(200, 3)),
      ...days('2026-01-01', times(200, 4), (i) => ({
        // The i-th word on 30 - 3i days: Chor most, Zug least.
        note: vocabulary.filter((_, k) => i < 30 - 3 * k).join(' ') || null,
        activity_ids: [a, ...(i < 50 ? [b] : []), ...(i < 40 ? [c] : []), ...(i < 30 ? [d4] : [])],
      })),
    ];
    const summary = year(source(entries, { today: d('2027-01-02') }));
    expect(summary.words.map((w) => w.word)).toEqual(['Chor', 'Garten', 'Kino', 'Lesen', 'Meer']);
    expect(summary.topActivities.map((top) => top.activityId)).toEqual([a, b, c]);
    // All four activities were introduced together on the first day of activity tracking.
    expect(summary.records).toEqual([]);
    expect(summary.sections.slice(0, 3)).toEqual(['overview', 'shaped', 'chapters']);
    expect(summary.comparison).toMatchObject({ unit: 'year', previous: '2025-01-01', previousMean: 3, comparison: 'higher' });
  });
});

describe('yearShowsLinks', () => {
  it('keeps the links to the running year and the one before, which lie in their two year window', () => {
    expect(yearShowsLinks(2026, d('2026-12-21'))).toBe(true);
    expect(yearShowsLinks(2026, d('2027-01-05'))).toBe(true);
    expect(yearShowsLinks(2025, d('2027-01-05'))).toBe(false);
    expect(yearShowsLinks(2024, d('2026-12-30'))).toBe(false);
  });
});

describe('summaryLinks', () => {
  it('takes the factors that go with better days, at most three, while the result is there', () => {
    const finding = (id: number, direction: 'up' | 'down') => ({ factor: { kind: 'activity' as const, id }, lag: 0 as const, direction, level: 'stable' as const, days: 20 });
    const links: Links = { days: 200, findings: [finding(1, 'up'), finding(2, 'down'), finding(3, 'up'), finding(4, 'up'), finding(5, 'up')], describing: [] };
    expect(summaryLinks(null)).toEqual([]);
    expect(summaryLinks(links).map((f) => (f.factor.kind === 'activity' ? f.factor.id : 0))).toEqual([1, 3, 4]);
  });
});

describe('speed (E13)', () => {
  it('builds a year of a three year diary with several entries a day in well under 100 ms', () => {
    const entries: SummaryEntry[] = [];
    for (let i = 0; i < 3 * 365; i++) {
      const date = addDaysToDateString(d('2024-01-01'), i);
      for (let k = 0; k < 3; k++) {
        entries.push(
          e(date, 1 + ((i * 7 + k * 3) % 5), {
            time: `${10 + k * 4}:00`,
            activity_ids: [i % 4, 4 + (i % 7), 11 + k],
            note: k === 0 ? `Notiz ${i % 50} mit Freunden im Park und etwas Arbeit am Projekt` : null,
            photos: k === 1 && i % 5 === 0 ? [`p${i}.jpg`] : [],
          }),
        );
      }
    }
    const health: HealthDay[] = Array.from({ length: 3 * 365 }, (_, i) => ({
      date: addDaysToDateString(d('2024-01-01'), i),
      steps: 4000 + ((i * 37) % 6000),
      sleep_minutes: 360 + ((i * 13) % 120),
      resting_hr: 60,
      exercise_minutes: 20,
      synced_at: '2026-12-31T00:00:00Z',
      restored: false, ...NO_SLEEP_DETAILS,
    }));
    const s = source(entries, {
      today: d('2026-12-30'),
      health,
      allDays: buildDays(entries),
      turningPoints: [{ id: 1, date: '2026-03-01', title: 'Umzug' }],
      experiments: [
        { id: 1, title: 'Eins', start_date: '2026-02-01', end_date: '2026-03-14' },
        { id: 2, title: 'Zwei', start_date: '2026-06-01', end_date: '2026-08-23' },
      ],
    });
    // Warm up the code paths once, as a screen opened before would have.
    buildSummary(s, parseSummaryKey('2025')!);
    // The fastest of five runs: a busy machine (other Jest workers) slows single runs, not all of them.
    const times: number[] = [];
    for (let run = 0; run < 5; run++) {
      const started = performance.now();
      const summary = buildSummary(s, parseSummaryKey('2026')!);
      times.push(performance.now() - started);
      expect(summary.kind).toBe('year');
    }
    expect(Math.min(...times)).toBeLessThan(100);
  });
});

describe('personal year records', () => {
  const ordinary = days('2026-01-01', times(30, 3), () => ({ activity_ids: [1], note: 'Ein Tag', photos: ['a'] }));
  const standout = [
    e('2026-02-01', 5, { time: '21:00', note: 'Schön! '.repeat(30), photos: ['a', 'b'], activity_ids: [1, 2, 3, 4, 9] }),
    e('2026-02-01', 1, { time: '08:00', note_title: 'Am Morgen', photos: ['c'], activity_ids: [1, 2] }),
    e('2026-02-01', 3, { time: '12:00' }),
  ];

  it('groups unique records by day, counts all words and looks back across years for activities', () => {
    const s = year(source([e('2025-02-01', 3, { activity_ids: [4] }), ...ordinary, ...standout], { moodActivityIds: new Set([9]) }));
    expect(s.sections.indexOf('records')).toBe(s.sections.indexOf('chapters') - 1);
    expect(s.records).toHaveLength(1);
    expect(s.records[0]!.date).toBe('2026-02-01');
    expect(s.records[0]!.records).toMatchObject([
      { kind: 'words', value: 32, typical: 2 },
      { kind: 'photos', value: 3, typical: 1 },
      { kind: 'activities', value: 4, typical: 1 },
      { kind: 'entries', value: 3, typical: 1 },
      // No roller coaster beside it: from 1 to 5 is the same story. No "back" either: the diary itself paused.
      { kind: 'rise', from: 1, to: 5 },
      { kind: 'first', ids: [2, 3] },
    ]);
  });

  const kinds = (entries: SummaryEntry[], kind: string) =>
    year(source(entries)).records.flatMap((day) => day.records.filter((record) => record.kind === kind).map((record) => ({ ...record, date: day.date })));

  it('calls the widest spread the roller coaster, not the number of levels touched', () => {
    const wide = [e('2026-02-01', 1, { time: '08:00' }), e('2026-02-01', 5, { time: '12:00' }), e('2026-02-01', 3, { time: '20:00' })];
    const steps = [e('2026-02-03', 3, { time: '08:00' }), e('2026-02-03', 4, { time: '12:00' }), e('2026-02-03', 5, { time: '20:00' })];
    expect(kinds([...ordinary, ...wide, ...steps], 'moods')).toMatchObject([{ date: '2026-02-01', value: 4, from: 1, to: 5 }]);
    // Two days as wide: the one that touched more levels.
    const plain = [e('2026-02-05', 5, { time: '08:00' }), e('2026-02-05', 1, { time: '20:00' })];
    expect(kinds([...ordinary, ...wide, ...plain], 'moods')).toMatchObject([{ date: '2026-02-01' }]);
  });

  it('gives an equal lift to the quicker one', () => {
    const slow = [e('2026-02-01', 2, { time: '08:00' }), e('2026-02-01', 5, { time: '22:00' })];
    const quick = [e('2026-02-03', 2, { time: '08:00' }), e('2026-02-03', 5, { time: '11:00' })];
    expect(kinds([...ordinary, ...slow, ...quick], 'rise')).toMatchObject([{ date: '2026-02-03', from: 2, to: 5 }]);
  });

  it('names activities that come back together, but not after a silence of the diary or on a low day', () => {
    const daily = days('2026-01-01', times(120, 3), () => ({ activity_ids: [1] }));
    const at = (index: number) => daily[index]!.date;
    const withTrip = (level: number) =>
      daily.map((entry, i) => (i === 5 ? { ...entry, activity_ids: [1, 7, 8] } : i === 100 ? { ...entry, level, activity_ids: [1, 7, 8] } : entry));
    expect(kinds(withTrip(3), 'return')).toMatchObject([{ date: at(100), value: 95, ids: [7, 8] }]);
    expect(kinds(withTrip(1), 'return')).toEqual([]);
    // Nothing written for more than a month in between: the diary was away, not the activity.
    expect(kinds(withTrip(3).filter((_, i) => i < 20 || i > 60), 'return')).toEqual([]);
  });

  it('counts an activity as rare only by the days since it came up', () => {
    const daily = days('2026-01-01', times(120, 3), () => ({ activity_ids: [1] }));
    const late = (at: number[]) => daily.map((entry, i) => (at.includes(i) ? { ...entry, activity_ids: [1, 7, 8] } : entry));
    // Two of 120 days, known from the start.
    expect(kinds(late([2]), 'rare')).toMatchObject([{ ids: [7, 8] }]);
    // The same one day, but new ten days before the end.
    expect(kinds(late([110]), 'rare')).toEqual([]);
  });

  it('celebrates no activity on the two lowest levels, also where they are the norm, and names none twice', () => {
    const at = (usual: number, level: number) =>
      days('2026-01-01', times(120, usual), () => ({ activity_ids: [1] })).map((entry, i) => (i === 60 ? { ...entry, level, activity_ids: [1, 7, 8] } : entry));
    for (const kind of ['first', 'rare']) {
      expect(kinds(at(1, 1), kind)).toEqual([]);
      expect(kinds(at(2, 2), kind)).toEqual([]);
    }
    expect(kinds(at(3, 3), 'first')).toMatchObject([{ ids: [7, 8] }]);
    expect(kinds(at(3, 3), 'rare')).toEqual([]);
  });

  it('takes activities from a group template for no first time: that day only says when it was taken over', () => {
    const entries = days('2026-01-01', times(120, 3), () => ({ activity_ids: [1] })).map((entry, i) => (i >= 60 && i % 2 === 0 ? { ...entry, activity_ids: [1, 7, 8] } : i === 90 + 1 ? { ...entry, activity_ids: [1, 5, 6] } : entry));
    const first = (templateActivityIds?: ReadonlySet<number>) => year(source(entries, { templateActivityIds })).records.flatMap((day) => day.records.filter((record) => record.kind === 'first'));
    // Two days with two new ones each: a tie, so none. Without the template's, the user's own stand out.
    expect(first()).toEqual([]);
    expect(first(new Set([7, 8]))).toMatchObject([{ ids: [5, 6] }]);
    expect(first(new Set([5, 6, 7, 8]))).toEqual([]);
  });

  it('leaves out hidden days, ties, sparse data and ambiguous times', () => {
    expect(year(source([...ordinary, ...standout], { hiddenDays: new Set(['2026-02-01']) })).sections).not.toContain('records');
    const again = standout.map((entry) => ({ ...entry, date: '2026-02-02' }));
    const tied = year(source([...ordinary, ...standout, ...again]));
    expect(tied.records.flatMap((day) => day.records.map((r) => r.kind))).toEqual(['first']);
    const sameTime = [...history, e('2026-11-01', 1, { photos: ['a', 'b', 'c'] }), e('2026-11-01', 5)];
    // Which of the two came last is unknown, so no lift; that the day held both is certain.
    expect(year(source(sameTime)).records.flatMap((day) => day.records)).toMatchObject([{ kind: 'moods', from: 1, to: 5 }]);
  });

  it('requires 30 settled observations per metric and ignores hidden and unfinished readings', () => {
    const health: HealthDay[] = Array.from({ length: 31 }, (_, i) => ({
      date: addDaysToDateString(d('2026-01-01'), i), steps: i === 30 ? 30000 : i === 29 ? 15000 : 4000,
      sleep_minutes: i === 28 ? 590 : 430, resting_hr: i === 27 ? 75 : 60,
      exercise_minutes: null, synced_at: '', restored: false, ...NO_SLEEP_DETAILS,
    }));
    const records = year(source(ordinary, { health, today: d('2026-01-31') })).records;
    expect(records.map((day) => day.records[0])).toMatchObject([
      { kind: 'steps', value: 15000, date: '2026-01-30' },
      { kind: 'sleep', value: 590, typical: 430 },
      { kind: 'restingHr', value: 75, typical: 60 },
    ]);
    expect(year(source(ordinary, { health, hiddenDays: new Set(['2026-01-28', '2026-01-29']) })).records).toEqual([]);
  });
});
