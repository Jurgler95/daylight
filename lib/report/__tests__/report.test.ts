import i18n from '@/lib/i18n';
import { listActivities, listGroups, listMoods, listScales } from '@/db/repositories';
import { listEntryDetails } from '@/db/repositories/entries';
import type { Activity, ActivityGroup, Mood, Scale } from '@/db/schema';
import { createTestDb } from '@/db/testDb';
import { buildCatalog, type Catalog } from '@/lib/catalog/catalog';
import { addDaysToDateString, formatRange, type DateString } from '@/lib/dates';
import { generateSample } from '@/lib/dev/generateSample';
import { applySample } from '@/lib/dev/sample';
import { setCurrentLanguage, LANGUAGES } from '@/lib/i18n/language';
import { buildDays } from '@/lib/insights/days';
import { usualRanges } from '@/lib/insights/usual';

import { CHART_WEEKS_FROM, chartColumns, renderReportHtml, type Translate } from '../html';
import { buildReport, defaultReportOptions, reportWindow, type ReportEntry, type ReportOptions, type ReportSource } from '../model';

const today = '2026-11-26' as DateString;
const stamp = { created_at: '', updated_at: '' };

function catalog(): Catalog {
  const moods = ([5, 4, 3, 2, 1] as const).map((level, index): Mood => ({ id: index + 1, label: ['Super', 'Gut', 'Ok', 'Schlecht', 'Lausig'][index]!, level, icon: 'x', sort_order: index, archived: false, ...stamp }) as Mood);
  const groups: ActivityGroup[] = [
    { id: 1, name: 'Gefühle', sort_order: 0, archived: false, describes_mood: true, ...stamp } as ActivityGroup,
    { id: 2, name: 'Arbeit', sort_order: 1, archived: false, describes_mood: false, ...stamp } as ActivityGroup,
  ];
  const activities: Activity[] = [
    { id: 10, group_id: 1, name: 'Gestresst', icon: 'x', sort_order: 0, archived: false, ...stamp } as Activity,
    { id: 11, group_id: 1, name: 'Entspannt <b>', icon: 'x', sort_order: 1, archived: false, ...stamp } as Activity,
    { id: 20, group_id: 2, name: 'Arbeit', icon: 'x', sort_order: 0, archived: false, ...stamp } as Activity,
  ];
  const scales: Scale[] = [{ id: 3, name: 'Stress', min: 1, max: 5, kind: 'rating', unit: '', decimals: 0, sort_order: 0, archived: false, describes_mood: false, carry_over: false, ...stamp } as Scale];
  return buildCatalog({ moods, groups, activities, scales });
}

function entry(date: string, time: string, level: number, activity_ids: number[], extra: Partial<ReportEntry> = {}): ReportEntry {
  return { date, time, level, activity_ids, note: null, note_title: null, scales: [], ...extra };
}

/** Ten days: work on every day, stress on four, two entries on the 20th, a note on the 21st. */
function source(): ReportSource {
  const entries: ReportEntry[] = [];
  for (let i = 0; i < 10; i++) {
    const date = addDaysToDateString('2026-11-17' as DateString, i);
    if (date === '2026-11-19') continue;
    const stressed = i % 3 === 0;
    entries.push(entry(date, '20:00', stressed ? 2 : 4, stressed ? [10, 20] : [11, 20], { scales: [{ scale_id: 3, value: stressed ? 5 : 2 }] }));
  }
  entries.push(entry('2026-11-20', '08:00', 5, [11]));
  entries.find((e) => e.date === '2026-11-21')!.note = 'Mit <Lena> gesprochen';
  return {
    entries,
    health: [
      { date: '2026-11-18', sleep_minutes: 420 },
      { date: '2026-11-20', sleep_minutes: 300 },
    ],
    turningPoints: [
      { date: '2026-11-21', title: 'Neue Stelle' },
      { date: '2025-01-01', title: 'Zu früh' },
    ],
    catalog: catalog(),
    today,
  };
}

function options(patch: Partial<ReportOptions> = {}): ReportOptions {
  return { ...defaultReportOptions(source()), ...patch };
}

const de: Translate = (key, values) => i18n.t(key, { ...values, lng: 'de' }) as string;

describe('reportWindow', () => {
  it('ends today and starts no earlier than the first entry', () => {
    expect(reportWindow('28', today, null)).toEqual({ from: '2026-10-30', to: today });
    expect(reportWindow('90', today, '2026-11-17' as DateString)).toEqual({ from: '2026-11-17', to: today });
  });

  it('reaches back to the first entry for the whole diary', () => {
    expect(reportWindow('all', today, '2021-03-04' as DateString)).toEqual({ from: '2021-03-04', to: today });
    expect(reportWindow('all', today, null)).toEqual({ from: today, to: today });
  });
});

describe('defaultReportOptions', () => {
  it('leaves out activities on nearly every day and chooses every scale and group', () => {
    const chosen = defaultReportOptions(source());
    expect(chosen.chartActivityIds).toEqual([11, 10]);
    expect(chosen.scaleIds).toEqual([3]);
    expect(chosen.tableGroupIds).toEqual([1, 2]);
    expect(chosen.notes).toBe(false);
  });
});

describe('buildReport', () => {
  const report = buildReport(source(), options());

  it('keeps every day of the period, empty ones included', () => {
    expect(report.from).toBe('2026-11-17');
    expect(report.length).toBe(10);
    expect(report.days.find((day) => day.date === '2026-11-19')?.levels).toEqual([]);
    expect(report.daysWithEntry).toBe(9);
    expect(report.entryCount).toBe(10);
  });

  it('orders the entries of a day by time and averages them', () => {
    const day = report.days.find((d) => d.date === '2026-11-20')!;
    expect(day.levels).toEqual([5, 2]);
    expect(day.mean).toBe(3.5);
  });

  it('counts hard days on the rounded level', () => {
    // Stress on the 17th, 23rd and 26th; the 20th rounds to 4 with its second entry.
    expect(report.hardDays).toBe(3);
  });

  it('averages measured sleep and needs five nights for a month', () => {
    expect(report.sleep).toEqual({ mean: 360, days: 2 });
    expect(report.months).toHaveLength(1);
    expect(report.months[0]!.sleep).toBeNull();
    expect(report.months[0]!.scales[0]).not.toBeNull();
  });

  it('compares activities with and without, and drops rare ones', () => {
    const feelings = report.activityTable!.find((group) => group.name === 'Gefühle')!;
    expect(feelings.rows.map((row) => row.id)).toEqual([11, 10]);
    const work = report.activityTable!.find((group) => group.name === 'Arbeit')!.rows[0]!;
    expect(work.withoutMean).toBeNull();
  });

  it('keeps only turning points inside the period', () => {
    expect(report.turningPoints).toEqual([{ date: '2026-11-21', title: 'Neue Stelle' }]);
  });

  it('leaves notes out unless asked', () => {
    expect(report.days.every((day) => day.notes.length === 0)).toBe(true);
    expect(report.daysWithNote).toBe(1);
    const withNotes = buildReport(source(), options({ notes: true }));
    expect(withNotes.days.find((day) => day.date === '2026-11-21')?.notes).toEqual(['Mit <Lena> gesprochen']);
  });

  it('drops sleep, scales and the table when they are switched off', () => {
    const bare = buildReport(source(), options({ sleep: false, scaleIds: [], tableGroupIds: [], chartActivityIds: [] }));
    expect(bare.sleep).toBeNull();
    expect(bare.scales).toEqual([]);
    expect(bare.activityTable).toBeNull();
  });
});

describe('renderReportHtml', () => {
  const name = (id: number) => source().catalog.activityById.get(id)?.name ?? '';

  it('escapes everything the user wrote', () => {
    const html = renderReportHtml(buildReport(source(), options({ notes: true, name: '<script>x</script>', talkingPoints: 'a & b' })), de, name, 'de');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<Lena>');
    expect(html).toContain('&lt;Lena&gt;');
    expect(html).toContain('a &amp; b');
    expect(html).toContain('Entspannt &lt;b&gt;');
  });

  it('prints no note text unless notes are on', () => {
    const html = renderReportHtml(buildReport(source(), options()), de, name, 'de');
    expect(html).not.toContain('Lena');
    expect(html).toContain('Notizen nicht aufgenommen (Tage mit Notiz: 1).');
  });

  it('has no script, no external resource and no NaN', () => {
    const html = renderReportHtml(buildReport(source(), options({ notes: true })), de, name, 'de');
    expect(html).not.toMatch(/<script|https?:\/\/(?!www\.w3\.org\/2000\/svg)|NaN|undefined|Infinity|\{\{/);
  });
});

describe('the chart over the whole diary', () => {
  /** Five years, an entry every day: good, with a hard day every tenth day and work on weekdays. */
  function fiveYears(): ReportSource {
    const entries: ReportEntry[] = [];
    for (let i = 0; i < 5 * 365; i++) {
      const date = addDaysToDateString('2021-11-27' as DateString, i);
      entries.push(entry(date, '20:00', i % 10 === 0 ? 1 : 4, i % 7 < 5 ? [20] : []));
    }
    return { ...source(), entries, health: [], turningPoints: [{ date: '2024-03-05', title: 'Umzug' }] };
  }

  it('shows weeks with the hard day as the lower end of the line, and stays daily below the threshold', () => {
    const report = buildReport(fiveYears(), { ...options(), period: 'all' });
    const columns = chartColumns(report.days);
    expect(columns).toHaveLength(Math.ceil(report.days.length / 7));
    expect(columns[0]).toMatchObject({ date: '2021-11-27', end: '2021-12-03', levels: [1, 4, 4, 4, 4, 4, 4], activities: [20] });
    expect(columns[0]!.mean).toBeCloseTo(25 / 7);
    expect(columns[0]!.level).toBe(4);
    expect(chartColumns(report.days.slice(0, CHART_WEEKS_FROM - 1))).toHaveLength(CHART_WEEKS_FROM - 1);
  });

  it('labels years instead of months, finds the turning point in its week and says what a dot means', () => {
    const html = renderReportHtml(buildReport(fiveYears(), { ...options(), period: 'all' }), de, () => '', 'de');
    const axis = [...html.matchAll(/font-size="8" fill="#[0-9a-f]+">([^<]+)<\/text>/g)].map((match) => match[1]);
    expect(axis).toEqual(expect.arrayContaining(['2022', '2023', '2024', '2025', '2026']));
    expect(axis).not.toContain('Jan');
    expect(html).toContain('Wochenschnitt');
    expect(html).toContain('>1</text>');
    expect(html).not.toMatch(/NaN|undefined|Infinity/);
  });
});

describe('days above and below the usual range per month', () => {
  /**
   * The ten days of `source`, "Super" on the empty 19th, and sixty days of "Gut" in September and
   * October, before the 28 days of the period. The usual range is "Gut" throughout.
   */
  function longer(): ReportSource {
    const base = source();
    const older = Array.from({ length: 60 }, (_, i) => entry(addDaysToDateString('2026-08-31' as DateString, i), '20:00', 4, []));
    return { ...base, entries: [...older, ...base.entries, entry('2026-11-19', '20:00', 5, [])] };
  }
  const name = (id: number) => source().catalog.activityById.get(id)?.name ?? '';

  it('counts the days of each month against ranges of the whole diary, also with few days in the period', () => {
    const src = longer();
    const report = buildReport(src, { ...defaultReportOptions(src), period: '28' });
    expect(report.months.map((month) => [month.month, month.days, month.usual])).toEqual([
      ['2026-10-01', 0, { above: 0, below: 0 }],
      // Hard on the 17th, 23rd and 26th; the 20th rounds to "Gut".
      ['2026-11-01', 10, { above: 1, below: 3 }],
    ]);
  });

  it('gives the same counts with days and ranges at hand', () => {
    const src = longer();
    const allDays = buildDays(src.entries);
    const chosen = { ...defaultReportOptions(src), period: '28' as const };
    expect(buildReport({ ...src, usual: { allDays, ranges: usualRanges(allDays) } }, chosen).months).toEqual(buildReport(src, chosen).months);
  });

  it('prints them as a column with a neutral note', () => {
    const src = longer();
    const html = renderReportHtml(buildReport(src, { ...defaultReportOptions(src), period: '28' }), de, name, 'de');
    expect(html).toContain('<th class="num">Über / unter</th>');
    expect(html).toContain('<td class="num">1 / 3</td>');
    expect(html).toContain('Über / unter: Tage über und unter dem üblichen Bereich, in dem etwa die Hälfte der Tage liegt.');
  });

  it('leaves the column and the note out while the diary has no usual range', () => {
    const report = buildReport(source(), options());
    expect(report.months[0]!.usual).toBeNull();
    const html = renderReportHtml(report, de, name, 'de');
    expect(html).not.toContain('Über / unter');
  });
});

describe('a number scale in the report', () => {
  /** The ten days with a weight each, two weighings on the 20th, and a unit that needs escaping. */
  function weighed(): ReportSource {
    const base = source();
    const weight = { id: 4, name: 'Gewicht', min: 0, max: 0, kind: 'number', unit: '<kg>', decimals: 1, sort_order: 1, archived: false, describes_mood: false, carry_over: false, ...stamp } as Scale;
    const scales = [...base.catalog.scales, weight];
    const catalog = buildCatalog({ moods: [...base.catalog.moods], groups: [...base.catalog.groups], activities: [...base.catalog.activities], scales });
    const entries = base.entries.map((e, i) => ({ ...e, scales: [...(e.scales ?? []), { scale_id: 4, value: 72 + i * 0.3 }] }));
    return { ...base, catalog, entries };
  }

  it('prints values with unit and decimals, escaped, and no NaN on the chart', () => {
    const src = weighed();
    const report = buildReport(src, { ...defaultReportOptions(src), scaleIds: [4] });
    expect(report.scales[0]).toMatchObject({ kind: 'number', unit: '<kg>', decimals: 1 });
    const html = renderReportHtml(report, de, (id) => src.catalog.activityById.get(id)?.name ?? '', 'de');
    expect(html).toContain('72,0 &lt;kg&gt;');
    expect(html).not.toContain('<kg>');
    expect(html).not.toMatch(/NaN|undefined|Infinity/);
  });
});

describe('a duration scale in the report', () => {
  it('adds the minutes of each month next to the mean, with their days', () => {
    const base = source();
    const sport = { id: 5, name: 'Sport', min: 0, max: 0, kind: 'duration', unit: '', decimals: 0, sort_order: 1, archived: false, describes_mood: false, carry_over: false, ...stamp } as Scale;
    const catalog = buildCatalog({ moods: [...base.catalog.moods], groups: [...base.catalog.groups], activities: [...base.catalog.activities], scales: [...base.catalog.scales, sport] });
    // Every other day 45 minutes, the others nothing at all or a zero that is no day of sport.
    const entries = base.entries.map((e, i) => ({ ...e, scales: [...(e.scales ?? []), ...(i % 2 ? [] : [{ scale_id: 5, value: 45 }]), ...(i === 1 ? [{ scale_id: 5, value: 0 }] : [])] }));
    const src = { ...base, catalog, entries };
    const report = buildReport(src, { ...defaultReportOptions(src), scaleIds: [3, 5] });
    const days = entries.filter((e) => e.scales.some((x) => x.scale_id === 5 && x.value > 0)).length;
    const minutes = report.months.reduce((sum, month) => sum + (month.totals[1]?.minutes ?? 0), 0);
    expect(minutes).toBe(days * 45);
    expect(report.months.every((month) => month.totals[0] === null)).toBe(true);
    const html = renderReportHtml(report, de, (id) => src.catalog.activityById.get(id)?.name ?? '', 'de');
    expect(html).toContain('Sport gesamt');
    expect(html).not.toContain('Stress gesamt');
    expect(html).toContain('„Gesamt“ zählt alle Minuten');
    // The zero is no day of sport: the mean is that of the days with minutes, as the total counts them.
    expect(report.scales[1]).toMatchObject({ mean: 45, days });
    // A month the period cuts says which days of it are in the report.
    const cut = report.months.filter((month) => month.range !== null);
    expect(cut.length).toBeGreaterThan(0);
    for (const month of cut) expect(html).toContain(formatRange(month.range!.from, month.range!.to));
    expect(html).not.toMatch(/NaN|undefined|Infinity/);
  });
});

describe('the report against a sample year', () => {
  const db = createTestDb();
  applySample(db, generateSample({ today }));
  const sample: ReportSource = {
    entries: listEntryDetails(db),
    health: [],
    turningPoints: [],
    catalog: buildCatalog({
      moods: listMoods(db, { includeArchived: true }),
      groups: listGroups(db),
      activities: listActivities(db, { includeArchived: true }),
      scales: listScales(db, { includeArchived: true }),
    }),
    today,
  };
  afterAll(() => setCurrentLanguage('de'));

  it.each(['28', '90', '182', '365'] as const)('renders %s days in every language without a missing text', (period) => {
    for (const language of LANGUAGES) {
      setCurrentLanguage(language);
      const t: Translate = (key, values) => i18n.t(key, { ...values, lng: language }) as string;
      const chosen = { ...defaultReportOptions(sample), period, notes: true };
      const html = renderReportHtml(buildReport(sample, chosen), t, (id) => sample.catalog.activityById.get(id)?.name ?? '', language);
      expect([language, html.match(/report\.\w+/)?.[0] ?? null]).toEqual([language, null]);
      expect([language, /NaN|undefined|Infinity|\{\{/.test(html)]).toEqual([language, false]);
    }
  });
});
