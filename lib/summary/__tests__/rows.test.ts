import type { LinkFinding } from '@/lib/insights/links';

import type { MonthSummary, SummaryDay, YearSummary } from '../build';
import { monthPeriod, yearPeriod } from '../period';
import { summaryRows } from '../rows';

/** The flat list behind the summary screen: one row per section, per day and per chapter. */
const day = (date: string) => ({ date }) as SummaryDay;
const finding = { factor: { kind: 'activity', id: 1 }, lag: 0, direction: 'up', days: 20 } as unknown as LinkFinding;

const month = {
  kind: 'month',
  period: monthPeriod(2026, 11),
  timeline: [day('2026-11-03'), day('2026-11-20')],
  sections: ['title', 'band', 'timeline', 'comparison', 'photos'],
} as unknown as MonthSummary;

const year = {
  kind: 'year',
  period: yearPeriod(2026),
  chapters: [{ month: '2026-03-01' }, { month: '2026-04-01' }],
  timeline: [day('2026-03-08'), day('2026-03-21'), day('2026-04-02')],
  sections: ['title', 'pixels', 'chapters', 'milestones', 'words', 'closing'],
} as unknown as YearSummary;

describe('summaryRows', () => {
  it('turns the timeline of a month into a heading and a row per day, and ends with the closing card', () => {
    expect(summaryRows(month, []).map((row) => row.key)).toEqual(['title', 'band', 'timeline', 'day:2026-11-03', 'day:2026-11-20', 'comparison', 'photos', 'closing']);
  });

  it('puts the days of a year under the chapter of their month', () => {
    expect(summaryRows(year, null).map((row) => row.key)).toEqual([
      'title',
      'pixels',
      'chapter:2026-03-01',
      'day:2026-03-08',
      'day:2026-03-21',
      'chapter:2026-04-01',
      'day:2026-04-02',
      'milestones',
      'words',
      'closing',
    ]);
  });

  it('adds the links after the milestones once they are there', () => {
    expect(summaryRows(year, [finding]).map((row) => row.key)).toEqual([
      'title',
      'pixels',
      'chapter:2026-03-01',
      'day:2026-03-08',
      'day:2026-03-21',
      'chapter:2026-04-01',
      'day:2026-04-02',
      'milestones',
      'links',
      'words',
      'closing',
    ]);
    const short = { ...year, sections: ['title', 'pixels', 'closing'] } as YearSummary;
    expect(summaryRows(short, [finding]).map((row) => row.key)).toEqual(['title', 'pixels', 'links', 'closing']);
    expect(summaryRows(short, []).map((row) => row.key)).toEqual(['title', 'pixels', 'closing']);
  });
});
