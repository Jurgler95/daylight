import { addDaysToDateString, type DateString } from '@/lib/dates';

import {
  availableFrom,
  availableSummaries,
  countEntryDays,
  isSoFar,
  MIN_MONTH_DAYS,
  MIN_YEAR_DAYS,
  parseSummaryKey,
  periodEnd,
  seenKeyOf,
  summaryForCard,
} from '../period';

const d = (value: string) => value as DateString;
/** `n` consecutive days from `start`. */
const daysFrom = (start: string, n: number) => Array.from({ length: n }, (_, i) => addDaysToDateString(d(start), i));
const keys = (dates: string[], today: string) => availableSummaries(dates, d(today)).map((period) => period.key);

describe('parseSummaryKey', () => {
  it('reads months and years with their first and last day', () => {
    expect(parseSummaryKey('2026-11')).toMatchObject({ kind: 'month', year: 2026, month: 11, from: '2026-11-01', to: '2026-11-30' });
    expect(parseSummaryKey('2026-12')).toMatchObject({ from: '2026-12-01', to: '2026-12-31' });
    expect(parseSummaryKey('2026-01')).toMatchObject({ from: '2026-01-01', to: '2026-01-31' });
    expect(parseSummaryKey('2026')).toMatchObject({ kind: 'year', year: 2026, month: null, from: '2026-01-01', to: '2026-12-31' });
  });

  it('knows leap years, also the century rules', () => {
    expect(parseSummaryKey('2028-02')?.to).toBe('2028-02-29');
    expect(parseSummaryKey('2026-02')?.to).toBe('2026-02-28');
    expect(parseSummaryKey('2000-02')?.to).toBe('2000-02-29');
    expect(parseSummaryKey('2100-02')?.to).toBe('2100-02-28');
  });

  it('rejects anything else', () => {
    for (const key of ['2026-13', '2026-00', '2026-1', '26', '2026-11-01', '', 'abcd']) expect(parseSummaryKey(key)).toBeNull();
  });
});

describe('availability', () => {
  it('opens a month on the first of the next month, across the turn of the year', () => {
    expect(availableFrom(parseSummaryKey('2026-11')!)).toBe('2026-12-01');
    expect(availableFrom(parseSummaryKey('2026-12')!)).toBe('2027-01-01');
    expect(availableFrom(parseSummaryKey('2028-02')!)).toBe('2028-03-01');
    const november = daysFrom('2026-11-10', MIN_MONTH_DAYS);
    expect(keys(november, '2026-11-30')).toEqual([]);
    expect(keys(november, '2026-12-01')).toEqual(['2026-11']);
  });

  it('needs five days with an entry in a month, several entries on one day count once', () => {
    const four = daysFrom('2026-10-01', MIN_MONTH_DAYS - 1);
    expect(keys([...four, ...four], '2026-12-01')).toEqual([]);
    expect(keys([...four, '2026-10-20'], '2026-12-01')).toEqual(['2026-10']);
  });

  it('counts the leap day in February', () => {
    expect(keys(['2028-02-25', '2028-02-26', '2028-02-27', '2028-02-28', '2028-02-29'], '2028-03-01')).toEqual(['2028-02']);
  });

  it('opens a year on 20 December "bisher" and from 1 January without it', () => {
    const year = parseSummaryKey('2026')!;
    const dates = daysFrom('2026-03-01', MIN_YEAR_DAYS);
    expect(keys(dates, '2026-12-19')).not.toContain('2026');
    expect(keys(dates, '2026-12-20')).toContain('2026');
    expect(isSoFar(year, d('2026-12-20'))).toBe(true);
    expect(isSoFar(year, d('2026-12-31'))).toBe(true);
    expect(isSoFar(year, d('2027-01-01'))).toBe(false);
    expect(periodEnd(year, d('2026-12-20'))).toBe('2026-12-20');
    expect(periodEnd(year, d('2027-03-01'))).toBe('2026-12-31');
  });

  it('needs thirty days with an entry in a year', () => {
    expect(keys(daysFrom('2026-03-01', MIN_YEAR_DAYS - 1), '2027-01-01')).not.toContain('2026');
  });

  it('does not count days after today, which only an import makes', () => {
    const counts = countEntryDays([...daysFrom('2026-12-15', 10)], d('2026-12-20'));
    expect(counts.get('2026-12')).toBe(6);
    expect(counts.get('2026')).toBe(6);
  });

  it('lists years first, then months, newest first, and leaves empty months out', () => {
    const dates = [...daysFrom('2025-06-01', 40), ...daysFrom('2026-01-03', 6), ...daysFrom('2026-03-03', 30)];
    expect(keys(dates, '2026-04-02')).toEqual(['2025', '2026-03', '2026-01', '2025-07', '2025-06']);
  });
});

describe('summaryForCard', () => {
  const autumn = [...daysFrom('2026-10-01', 31), ...daysFrom('2026-11-01', 30)];

  it('offers the month from the 1st to the 14th of the next month', () => {
    expect(summaryForCard(autumn, d('2026-12-01'), null)?.key).toBe('2026-11');
    expect(summaryForCard(autumn, d('2026-12-14'), null)?.key).toBe('2026-11');
    expect(summaryForCard(autumn, d('2026-12-15'), null)).toBeNull();
    expect(summaryForCard(autumn, d('2026-11-30'), null)).toBeNull();
  });

  it('goes once opened or put away', () => {
    expect(summaryForCard(autumn, d('2026-12-03'), '2026-11')).toBeNull();
    expect(summaryForCard(autumn, d('2026-12-03'), '2026-10')?.key).toBe('2026-11');
  });

  it('offers the year from 20 December to 14 January, and the year wins over December', () => {
    const dates = [...autumn, ...daysFrom('2026-12-01', 25)];
    expect(summaryForCard(dates, d('2026-12-19'), null)).toBeNull();
    expect(summaryForCard(dates, d('2026-12-20'), null)?.key).toBe('2026');
    expect(summaryForCard(dates, d('2027-01-05'), null)?.key).toBe('2026');
    expect(summaryForCard(dates, d('2027-01-05'), '2026')).toBeNull();
    expect(summaryForCard(dates, d('2027-01-15'), null)).toBeNull();
  });

  it('offers the finished year again in January when "bisher" was seen in December (E15)', () => {
    const dates = [...autumn, ...daysFrom('2026-12-01', 25)];
    const year = parseSummaryKey('2026')!;
    expect(seenKeyOf(year, d('2026-12-22'))).toBe('2026~');
    expect(seenKeyOf(year, d('2027-01-03'))).toBe('2026');
    expect(summaryForCard(dates, d('2026-12-22'), '2026~')).toBeNull();
    expect(summaryForCard(dates, d('2027-01-03'), '2026~')?.key).toBe('2026');
    expect(summaryForCard(dates, d('2027-01-03'), '2026')).toBeNull();
  });

  it('offers December in January when the year has too few days', () => {
    expect(summaryForCard(daysFrom('2026-12-01', 10), d('2027-01-02'), null)?.key).toBe('2026-12');
  });

  it('offers nothing for a month with too few days', () => {
    expect(summaryForCard(daysFrom('2026-11-01', MIN_MONTH_DAYS - 1), d('2026-12-02'), null)).toBeNull();
  });
});
