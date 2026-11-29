import type { LinkFinding } from '@/lib/insights/links';

import type { MonthSection, Summary, SummaryDay, YearChapter, YearSection } from './build';

/**
 * The summary screen as one flat list (E13): every section is a row, and every day of the timeline
 * is a row of its own, so the list only ever mounts the days near the screen. Pure.
 */

/** Sections drawn as one row; the timeline and the chapters become rows of their own. */
export type BlockSection = Exclude<MonthSection, 'timeline'> | Exclude<YearSection, 'chapters' | 'closing'>;

export type SummaryRow =
  | { key: string; kind: 'section'; section: BlockSection }
  /** The heading above the days of a month. */
  | { key: string; kind: 'timeline' }
  | { key: string; kind: 'day'; day: SummaryDay }
  /** A month of the year: its colour and mean, followed by its days. */
  | { key: string; kind: 'chapter'; chapter: YearChapter }
  /** "Was gute Tage ausmacht", once `useLinks` has found something. */
  | { key: string; kind: 'links'; links: LinkFinding[] }
  /** The end of every summary, with the place for sharing it. */
  | { key: string; kind: 'closing' };

function dayRow(day: SummaryDay): SummaryRow {
  return { key: `day:${day.date}`, kind: 'day', day };
}

export function summaryRows(summary: Summary, links: readonly LinkFinding[] | null): SummaryRow[] {
  const rows: SummaryRow[] = [];
  if (summary.kind === 'month') {
    for (const section of summary.sections) {
      if (section === 'timeline') {
        rows.push({ key: 'timeline', kind: 'timeline' });
        rows.push(...summary.timeline.map(dayRow));
      } else rows.push({ key: section, kind: 'section', section });
    }
    rows.push({ key: 'closing', kind: 'closing' });
    return rows;
  }
  const daysByMonth = new Map<string, SummaryDay[]>();
  for (const day of summary.timeline) {
    const month = `${day.date.slice(0, 7)}-01`;
    const list = daysByMonth.get(month);
    if (list) list.push(day);
    else daysByMonth.set(month, [day]);
  }
  const withLinks = links && links.length > 0;
  for (const section of summary.sections) {
    if (section === 'chapters') {
      for (const chapter of summary.chapters) {
        rows.push({ key: `chapter:${chapter.month}`, kind: 'chapter', chapter });
        rows.push(...(daysByMonth.get(chapter.month) ?? []).map(dayRow));
      }
    } else if (section === 'closing') {
      rows.push({ key: 'closing', kind: 'closing' });
    } else {
      // The links join late, after the milestones: before the words or the health, else before the end.
      if (withLinks && (section === 'words' || section === 'health') && !rows.some((row) => row.kind === 'links')) {
        rows.push({ key: 'links', kind: 'links', links: [...links] });
      }
      rows.push({ key: section, kind: 'section', section });
    }
  }
  if (withLinks && !rows.some((row) => row.kind === 'links')) {
    const closing = rows.findIndex((row) => row.kind === 'closing');
    rows.splice(closing === -1 ? rows.length : closing, 0, { key: 'links', kind: 'links', links: [...links] });
  }
  return rows;
}
