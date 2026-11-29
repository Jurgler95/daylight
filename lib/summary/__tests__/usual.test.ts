import { addDaysToDateString, type DateString } from '@/lib/dates';
import i18n from '@/lib/i18n';
import { buildDays } from '@/lib/insights/days';
import { usualRanges } from '@/lib/insights/usual';

import { buildSummary, type MonthSummary, type SummaryEntry, type SummarySource, type YearSummary } from '../build';
import { parseSummaryKey } from '../period';
import { chapterDetail, comparisonHeading, comparisonLines, phaseLines } from '../texts';

/** Days above and below the usual range next to the mean (AGENTS.md: never the mean alone). */

const d = (value: string) => value as DateString;
const t = i18n.t.bind(i18n);
let nextId = 1;

/** One entry a day from `start`, level 3 unless `odd` names another level for the i-th day. */
function days(start: string, count: number, odd: Record<number, number> = {}): SummaryEntry[] {
  return Array.from({ length: count }, (_, i) => ({
    id: nextId++,
    date: addDaysToDateString(d(start), i),
    time: '20:00',
    level: odd[i] ?? 3,
    activity_ids: [],
    note_title: null,
    note: null,
    photos: [],
  }));
}

function source(entries: SummaryEntry[], patch: Partial<SummarySource> = {}): SummarySource {
  return {
    entries,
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
/** Two months at "Ok" make "Ok" the usual range. */
const history = days('2026-08-01', 61);

describe('month', () => {
  it('counts the days above and below the usual range in the month and the month before', () => {
    const october = days('2026-10-01', 31, { 2: 4, 9: 4, 4: 2, 11: 2, 18: 2, 25: 2 });
    const november = days('2026-11-01', 30, { 3: 4, 10: 5, 17: 4, 24: 2 });
    const summary = month(source([...history, ...october, ...november]));
    expect(summary.comparison).toMatchObject({ comparison: 'slightlyHigher', usual: { above: 3, below: 1 }, previousUsual: { above: 2, below: 4 } });
    expect(comparisonHeading(t, summary.comparison!)).toBe('Im Vergleich zum Vormonat');
    expect(comparisonLines(t, summary.comparison!)[1]).toEqual({
      title: 'Außerhalb deines üblichen Bereichs',
      detail: '3 Tage darüber, 1 darunter, im Oktober 2 und 4',
    });
  });

  it('shows its own counts without a month before, without the comparing part', () => {
    const summary = month(source([...days('2026-11-01', 30, { 5: 4, 20: 2, 21: 2 })]));
    expect(summary.sections).toContain('comparison');
    expect(summary.comparison).toMatchObject({ previousMean: null, comparison: null, usual: { above: 1, below: 2 }, previousUsual: null });
    expect(comparisonHeading(t, summary.comparison!)).toBe('Dein üblicher Bereich');
    expect(comparisonLines(t, summary.comparison!)).toEqual([{ title: 'Außerhalb deines üblichen Bereichs', detail: '1 Tag darüber, 2 darunter' }]);
  });

  it('counts nothing without a usual range and makes nothing up', () => {
    const summary = month(source(days('2026-11-01', 10, { 2: 5 })));
    expect(summary.comparison).toBeNull();
    expect(summary.sections).not.toContain('comparison');
  });

  it('still counts hidden days', () => {
    const november = days('2026-11-01', 30, { 3: 4, 10: 4 });
    const summary = month(source([...history, ...days('2026-10-01', 31), ...november], { hiddenDays: new Set(['2026-11-04']) }));
    expect(summary.comparison?.usual).toEqual({ above: 2, below: 0 });
  });

  it('takes the usual ranges handed in and gives the same result', () => {
    const entries = [...history, ...days('2026-10-01', 31, { 3: 2 }), ...days('2026-11-01', 30, { 7: 4 })];
    const allDays = buildDays(entries);
    const handed = month(source(entries, { allDays, ranges: usualRanges(allDays) }));
    expect(handed).toEqual(month(source(entries)));
  });
});

describe('year', () => {
  // "Ok" all year; March has four days above, July three below and one above.
  const diary = () => days('2026-01-01', 334, { 65: 4, 66: 4, 70: 5, 75: 4, 185: 2, 190: 2, 195: 1, 200: 4 });

  it('counts the days above and below per chapter', () => {
    const summary = year(source(diary()));
    const march = summary.chapters.find((chapter) => chapter.month === '2026-03-01')!;
    const july = summary.chapters.find((chapter) => chapter.month === '2026-07-01')!;
    expect(march.usual).toEqual({ above: 4, below: 0 });
    expect(july.usual).toEqual({ above: 1, below: 3 });
    expect(summary.chapters.find((chapter) => chapter.month === '2026-05-01')!.usual).toEqual({ above: 0, below: 0 });
    expect(chapterDetail(t, march, 'Ok')).toBe('31 Tage, im Schnitt Ok · 4 darüber, 0 darunter');
    expect(chapterDetail(t, summary.chapters[4]!, 'Ok')).toBe('31 Tage, im Schnitt Ok · Alle Tage im üblichen Bereich');
  });

  it('names the months with the most days above and below the usual range', () => {
    const summary = year(source(diary()));
    expect(summary.mostAbove).toEqual({ month: '2026-03-01', days: 4 });
    expect(summary.mostBelow).toEqual({ month: '2026-07-01', days: 3 });
    expect(summary.sections).toContain('phases');
    const lines = phaseLines(t, summary).filter((line) => line.kind === 'above' || line.kind === 'below');
    expect(lines).toEqual([
      { kind: 'above', title: 'Die meisten Tage über deinem üblichen Bereich', detail: 'März, 4 Tage' },
      { kind: 'below', title: 'Die meisten Tage unter deinem üblichen Bereich', detail: 'Juli, 3 Tage' },
    ]);
  });

  it('leaves out a side without a single day, and both without a usual range', () => {
    const flat = year(source(days('2026-01-01', 334, { 65: 4 })));
    expect(flat.mostAbove).toEqual({ month: '2026-03-01', days: 1 });
    expect(flat.mostBelow).toBeNull();
    expect(phaseLines(t, flat).map((line) => line.kind)).not.toContain('below');
    const short = year(source(days('2026-01-01', 10, { 3: 5 })), '2026');
    expect(short.chapters[0]!.usual).toBeNull();
    expect([short.mostAbove, short.mostBelow]).toEqual([null, null]);
  });
});
