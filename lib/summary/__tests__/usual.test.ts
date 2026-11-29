import { addDaysToDateString, type DateString } from '@/lib/dates';
import i18n from '@/lib/i18n';
import { buildDays } from '@/lib/insights/days';
import { usualRanges } from '@/lib/insights/usual';

import { buildSummary, type MonthSummary, type SummaryEntry, type SummarySource, type YearSummary } from '../build';
import { parseSummaryKey } from '../period';
import { chapterDetail, comparisonLines, overviewFigures, overviewSplit, phaseLines } from '../texts';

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
    expect(summary.usual).toEqual({ above: 3, below: 1, days: 30 });
    expect(summary.comparison).toMatchObject({ comparison: 'slightlyHigher', previousUsual: { above: 2, below: 4 } });
    expect(comparisonLines(t, summary.comparison!, summary.usual)).toEqual([
      { title: 'Im Schnitt etwas höher als im Oktober', detail: expect.stringMatching(/^Stimmung im Schnitt [\d,]+, im Oktober [\d,]+$/) },
      { title: 'Außerhalb deines üblichen Bereichs', detail: '3 Tage darüber, 1 darunter, im Oktober 2 und 4' },
    ]);
  });

  it('puts the days above and below right next to the mean in the overview', () => {
    const summary = month(source([...history, ...days('2026-10-01', 31), ...days('2026-11-01', 30, { 3: 4, 10: 5, 24: 2 })]));
    expect(overviewFigures(t, summary).map((figure) => [figure.key, figure.value])).toEqual([
      ['mean', expect.any(String)],
      ['above', '2'],
      ['below', '1'],
      ['days', '30'],
      ['entries', '30'],
    ]);
  });

  it('shows its own counts without a month before, without a comparison', () => {
    const summary = month(source([...days('2026-11-01', 30, { 5: 4, 20: 2, 21: 2 })]));
    expect(summary.usual).toEqual({ above: 1, below: 2, days: 30 });
    expect(summary.comparison).toBeNull();
    expect(overviewFigures(t, summary).map((figure) => figure.key)).toEqual(['mean', 'above', 'below', 'days', 'entries']);
  });

  it('counts nothing without a usual range and makes nothing up', () => {
    const summary = month(source(days('2026-11-01', 10, { 2: 5 })));
    expect(summary.usual).toBeNull();
    expect(summary.comparison).toBeNull();
    expect(overviewFigures(t, summary).map((figure) => figure.key)).toEqual(['mean', 'days', 'entries']);
  });

  it('still counts hidden days', () => {
    const november = days('2026-11-01', 30, { 3: 4, 10: 4 });
    const summary = month(source([...history, ...days('2026-10-01', 31), ...november], { hiddenDays: new Set(['2026-11-04']) }));
    expect(summary.usual).toEqual({ above: 2, below: 0, days: 30 });
  });

  it('counts entries and photos in the line below the figures with their own plural', async () => {
    const withPhotos = (count: number) => days('2026-11-01', 30).map((entry, i) => ({ ...entry, photos: i < count ? [`p${i}.jpg`] : [] }));
    const one = month(source([...history, ...days('2026-10-01', 31), ...withPhotos(1)]));
    expect(overviewSplit(t, one).facts).toBe('30 Einträge · 1 Foto');
    const single = month(source([...history, ...days('2026-10-01', 31), ...withPhotos(0).slice(0, 1)]));
    expect(overviewFigures(t, single).map((figure) => figure.key)).toContain('entries');
    expect(overviewSplit(t, single).facts).toBe('1 Eintrag');
    try {
      await i18n.changeLanguage('pl');
      expect(overviewSplit(t, month(source([...history, ...days('2026-10-01', 31), ...withPhotos(7)]))).facts).toBe('30 wpisów · 7 zdjęć');
      expect(overviewSplit(t, month(source([...history, ...days('2026-10-01', 31), ...withPhotos(3)]))).facts).toBe('30 wpisów · 3 zdjęcia');
      await i18n.changeLanguage('tr');
      expect(overviewSplit(t, one).facts).toBe('30 kayıt · 1 fotoğraf');
    } finally {
      await i18n.changeLanguage('de');
    }
  });

  it('takes the usual ranges handed in and gives the same result', () => {
    const entries = [...history, ...days('2026-10-01', 31, { 3: 2 }), ...days('2026-11-01', 30, { 7: 4 })];
    const allDays = buildDays(entries);
    const handed = month(source(entries, { allDays, ranges: usualRanges(allDays) }));
    expect(handed).toEqual(month(source(entries)));
  });
});

describe('year', () => {
  it('compares with the year before, the days above and below of both included', () => {
    const before = days('2025-01-01', 365, { 40: 4, 41: 4, 100: 2 });
    const summary = year(source([...before, ...days('2026-01-01', 300, { 10: 5, 20: 2, 30: 2 })], { today: d('2027-01-02') }));
    expect(summary.usual).toEqual({ above: 1, below: 2, days: 300 });
    expect(summary.comparison).toMatchObject({ unit: 'year', previous: '2025-01-01', comparison: 'similar', previousUsual: { above: 2, below: 1 } });
    expect(comparisonLines(t, summary.comparison!, summary.usual)).toEqual([
      { title: 'Im Schnitt ähnlich wie 2025', detail: expect.stringMatching(/^Stimmung im Schnitt [\d,]+, 2025 [\d,]+$/) },
      { title: 'Außerhalb deines üblichen Bereichs', detail: '1 Tag darüber, 2 darunter, 2025 2 und 1' },
    ]);
  });

  it('compares the days above and below by share when a year "bisher" is much shorter than the year before', () => {
    // 365 days before with 73 above (20 %) and 37 below (10 %); this year 100 days with 10 above and 5 below.
    const odd = (count: number, level: number, every: number, from = 0) => Object.fromEntries(Array.from({ length: count }, (_, i) => [from + i * every, level]));
    const before = days('2025-01-01', 365, { ...odd(73, 4, 5), ...odd(37, 2, 5, 2) });
    const summary = year(source([...before, ...days('2026-01-01', 100, { ...odd(10, 4, 10), ...odd(5, 2, 10, 3) })], { today: d('2026-04-10') }));
    expect(summary.usual).toMatchObject({ days: 100 });
    expect(summary.comparison?.previousUsual).toMatchObject({ days: 365 });
    const { above, below } = summary.usual!;
    const previous = summary.comparison!.previousUsual!;
    const percent = (part: number, whole: number) => `${Math.round((part / whole) * 100)} %`;
    expect(comparisonLines(t, summary.comparison!, summary.usual)[1]).toEqual({
      title: 'Außerhalb deines üblichen Bereichs',
      detail: `${percent(above, 100)} der Tage darüber, ${percent(below, 100)} darunter, 2025 ${percent(previous.above, 365)} und ${percent(previous.below, 365)}`,
    });
  });

  it('keeps the counts while both periods have about as many days', () => {
    const before = days('2025-01-01', 365, { 40: 4, 41: 4, 100: 2 });
    const summary = year(source([...before, ...days('2026-01-01', 300, { 10: 5 })], { today: d('2027-01-02') }));
    expect(comparisonLines(t, summary.comparison!, summary.usual)[1]!.detail).toMatch(/^1 Tag darüber, \d+ darunter, 2025 2 und 1$/);
  });

  it('compares no year with fewer than 30 days before it', () => {
    const summary = year(source([...days('2025-12-10', 22), ...days('2026-01-01', 300)], { today: d('2027-01-02') }));
    expect(summary.comparison).toBeNull();
  });

  // "Ok" all year; March has four days above, July three below and one above.
  const diary = () => days('2026-01-01', 334, { 65: 4, 66: 4, 70: 5, 75: 4, 185: 2, 190: 2, 195: 1, 200: 4 });

  it('counts the days above and below per chapter', () => {
    const summary = year(source(diary()));
    const march = summary.chapters.find((chapter) => chapter.month === '2026-03-01')!;
    const july = summary.chapters.find((chapter) => chapter.month === '2026-07-01')!;
    expect(march.usual).toEqual({ above: 4, below: 0, days: 31 });
    expect(july.usual).toEqual({ above: 1, below: 3, days: 31 });
    expect(summary.chapters.find((chapter) => chapter.month === '2026-05-01')!.usual).toEqual({ above: 0, below: 0, days: 31 });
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
