import { addDaysToDateString, type DateString } from '@/lib/dates';
import i18n from '@/lib/i18n';
import type { ScaleFacts } from '@/lib/insights/scales';

import { buildSummary, type MonthSummary, type SummaryEntry, type SummarySource, type YearSummary } from '../build';
import { parseSummaryKey } from '../period';
import { durationLines } from '../texts';

/** Minutes of a duration scale added up over a month or a year, with the typical and the longest day. */

const d = (value: string) => value as DateString;
const t = i18n.t.bind(i18n);
let nextId = 1;

const sport: ScaleFacts = { id: 1, name: 'Sport', min: 0, max: 0, kind: 'duration' };
const energy: ScaleFacts = { id: 2, name: 'Energie', min: 1, max: 5, kind: 'rating' };

/** One entry a day from `start`; `minutes[i]` is the sport of the i-th day, null for none. */
function days(start: string, minutes: (number | null)[]): SummaryEntry[] {
  return minutes.map((value, i) => ({
    id: nextId++,
    date: addDaysToDateString(d(start), i),
    time: '20:00',
    level: 3,
    activity_ids: [],
    note_title: null,
    note: null,
    photos: [],
    scales: value === null ? [{ scale_id: energy.id, value: 3 }] : [{ scale_id: sport.id, value }, { scale_id: energy.id, value: 3 }],
  }));
}

function source(entries: SummaryEntry[], patch: Partial<SummarySource> = {}): SummarySource {
  return {
    entries: [...entries].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)),
    turningPoints: [],
    experiments: [],
    health: null,
    scales: [sport, energy],
    moodActivityIds: new Set(),
    hiddenDays: new Set(),
    streaksEnabled: true,
    today: d('2026-12-05'),
    ...patch,
  };
}

const month = (s: SummarySource, key = '2026-11') => buildSummary(s, parseSummaryKey(key)!) as MonthSummary;
const year = (s: SummarySource, key = '2026') => buildSummary(s, parseSummaryKey(key)!) as YearSummary;

afterEach(async () => {
  await i18n.changeLanguage('de');
});

describe('durations in a summary', () => {
  it('adds up the minutes of a month, with the typical and the longest day and the month before', () => {
    // Two entries on 1 November add up to 90 minutes; a zero is no day of sport.
    const november = days('2026-11-01', [30, null, 60, 0, 180, 45]);
    const extra = { ...november[0]!, id: nextId++, time: '08:00', scales: [{ scale_id: sport.id, value: 60 }] };
    const summary = month(source([...days('2026-10-10', [60, 60]), ...november, extra]));
    expect(summary.sections).toEqual(['overview', 'durations']);
    expect(summary.durations).toEqual([
      { scaleId: sport.id, total: 375, days: 4, median: 75, longest: { date: '2026-11-05', minutes: 180 }, previous: { from: '2026-10-01', total: 120, days: 2 } },
    ]);
    expect(durationLines(t, summary)).toEqual([
      { scaleId: sport.id, detail: '6 h 15 min an 4 Tagen. An einem typischen Tag 1 h 15 min, am längsten 3 h am 5. Nov. Im Oktober 2 h an 2 Tagen' },
    ]);
  });

  it('leaves the section out without minutes, and rating scales out of it', () => {
    const summary = month(source(days('2026-11-01', [null, 0, null])));
    expect(summary.durations).toEqual([]);
    expect(summary.sections).not.toContain('durations');
  });

  it('counts a hidden day in the total but never names it as the longest', () => {
    const summary = month(source(days('2026-11-01', [30, 200, 40]), { hiddenDays: new Set(['2026-11-02']) }));
    expect(summary.durations[0]).toMatchObject({ total: 270, days: 3, longest: { date: '2026-11-03', minutes: 40 } });
  });

  it('says only the total for a single day', () => {
    const summary = month(source(days('2026-11-10', [50])));
    expect(summary.durations[0]).toMatchObject({ days: 1, longest: null, previous: null });
    expect(durationLines(t, summary)[0]!.detail).toBe('50 min an 1 Tag');
  });

  it('compares a finished year with the year before, a year "bisher" with nothing', () => {
    const entries = [...days('2025-03-01', [60, 60, 60]), ...days('2026-03-01', [30, 30])];
    const soFar = year(source(entries));
    expect(soFar.soFar).toBe(true);
    expect(soFar.durations[0]).toMatchObject({ total: 60, days: 2, previous: null });
    const done = year(source(entries, { today: d('2027-01-05') }));
    expect(done.durations[0]!.previous).toEqual({ from: '2025-01-01', total: 180, days: 3 });
    expect(done.sections.slice(0, 3)).toEqual(['overview', 'durations', 'chapters']);
  });

  it('keeps an archived duration scale for older periods', () => {
    const summary = month(source(days('2026-11-01', [30, 30]), { scales: [energy], durationScales: [sport] }));
    expect(summary.durations.map((x) => x.scaleId)).toEqual([sport.id]);
  });

  it('has the words in every language', async () => {
    const summary = month(source([...days('2026-10-01', [60]), ...days('2026-11-01', [30, 90])]));
    for (const language of ['en', 'es', 'fr', 'pt', 'it', 'nl', 'pl', 'tr', 'id']) {
      await i18n.changeLanguage(language);
      const [line] = durationLines(t, summary);
      expect(line!.detail).not.toMatch(/summary\.|\{\{|undefined/);
      expect(line!.detail).toContain('2 h');
    }
  });
});
