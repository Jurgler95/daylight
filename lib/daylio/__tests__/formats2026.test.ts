import { strToU8, zipSync } from 'fflate';

import '@/lib/i18n';
import { listActivities, listGroups } from '@/db/repositories';
import { listEntryDetails } from '@/db/repositories/entries';
import { createScale, listScales } from '@/db/repositories/scales';
import { createTestDb } from '@/db/testDb';

import { applyDaylioImport, previewDaylioImport } from '../apply';
import { parseDaylioBackup } from '../backup';
import { decodeNote, parseDaylioCsv, parseScale, parseTime } from '../parse';

/** What newer exports write (2025 and 2026), as public parsers and sample files show it. */
describe('newer exports', () => {
  it('reads scales written as steps, text steps and durations', () => {
    expect(parseScale('Sleep Quality: 8/10 points')).toEqual({ name: 'Sleep Quality', value: 8, kind: 'rating', max: 10 });
    expect(parseScale(' Stress: High 4/5')).toEqual({ name: 'Stress', value: 4, kind: 'rating', max: 5 });
    expect(parseScale('Sleep Time: 7:30')).toEqual({ name: 'Sleep Time', value: 450, kind: 'duration' });
    expect(parseScale('Gewicht: 72,5')).toEqual({ name: 'Gewicht', value: 72.5, decimals: 1 });
    expect(parseScale('Energie: 4')).toEqual({ name: 'Energie', value: 4 });
    expect(parseScale('Laune: gut')).toBeNull();
  });

  it('reads the time however the phone writes it', () => {
    expect(parseTime('8:02 pm')).toBe('20:02');
    expect(parseTime('9:00 PM')).toBe('21:00');
    expect(parseTime('8:30 p.m.')).toBe('20:30');
    expect(parseTime('12:05 a.m.')).toBe('00:05');
    expect(parseTime('21.00')).toBe('21:00');
    expect(parseTime('9:00 P')).toBeNull();
  });

  it('keeps the text of formatted notes', () => {
    expect(decodeNote('<b>Fett</b> und <i>schräg</i>&nbsp;<3')).toBe('Fett und schräg <3');
    expect(decodeNote('<p>Erster</p><p>Zweiter</p>')).toBe('Erster\nZweiter\n');
    expect(decodeNote('<ul><li>Eins</li><li>Zwei</li></ul>')).toBe('Eins\nZwei\n');
    expect(decodeNote('a <Kuchen> b')).toBe('a <Kuchen> b');
  });

  it('imports a CSV with the scales column, steps and durations included', () => {
    const csv = [
      '﻿full_date,date,weekday,time,mood,activities,scales,note_title,note',
      '2026-09-02,September 2,Wednesday,9:00 PM,good,reading,"Sleep Quality: 8/10 points | Sleep Time: 7:30 | Gewicht: 72.5","",""',
      '2026-09-01,September 1,Tuesday,8:02 pm,meh,,"Sleep Quality: 3/10 points | Sleep Time: 6:15","","<b>müde</b>"',
    ].join('\n');
    const parsed = parseDaylioCsv(csv);
    expect(parsed.errors).toEqual([]);
    expect(parsed.warnings).toEqual([]);
    const db = createTestDb();
    applyDaylioImport(db, parsed, { mode: 'merge' });
    const scales = new Map(listScales(db).map((scale) => [scale.name, scale]));
    expect(scales.get('Sleep Quality')).toMatchObject({ kind: 'rating', min: 1, max: 10 });
    expect(scales.get('Sleep Time')).toMatchObject({ kind: 'duration' });
    expect(scales.get('Gewicht')).toMatchObject({ kind: 'number', decimals: 1 });
    const entries = listEntryDetails(db);
    expect(entries.map((entry) => [entry.time, entry.note])).toEqual([
      ['20:02', 'müde'],
      ['21:00', null],
    ]);
    const quality = scales.get('Sleep Quality')!.id;
    const time = scales.get('Sleep Time')!.id;
    expect(entries.map((entry) => [entry.scales.find((s) => s.scale_id === quality)?.value, entry.scales.find((s) => s.scale_id === time)?.value])).toEqual([
      [3, 375],
      [8, 450],
    ]);
  });

  function backupFile(): Uint8Array {
    const backup = {
      version: 15,
      customMoods: [
        { id: 1, custom_name: '', mood_group_id: 1 },
        { id: 2, custom_name: '', mood_group_id: 3 },
      ],
      tag_groups: [
        { id: 1, name: 'Hobbies', order: 1 },
        { id: 2, name: 'Emotions', order: 2 },
      ],
      tags: [
        { id: 10, name: 'Pottery', order: 1, id_tag_group: 1 },
        { id: 11, name: 'happy', order: 1, id_tag_group: 2 },
      ],
      scales: [
        { id: 5, name: 'Stress', text_scale: { values: [{ id: 50, name: 'Low' }, { id: 51, name: 'Medium' }, { id: 52, name: 'High' }] } },
        { id: 6, name: 'Sleep Quality', number_scale: { max: 10 } },
        { id: 7, name: 'Sleep Time' },
        { name: 'broken' },
      ],
      assets: [
        { id: 1, checksum: 'aa11', type: 1 },
        { id: 2, checksum: 'dd44', type: 2 },
      ],
      dayEntries: [
        {
          year: 2026,
          month: 8,
          day: 24,
          hour: 20,
          minute: 12,
          mood: 1,
          note: '<b>Gut</b>',
          tags: [10, 11],
          assets: [1, 2],
          isFavorite: true,
          scaleValues: [
            { id_scale: 5, id_text_scale_value: 52 },
            { id_scale: 6, number_value: 7 },
            { id_scale: 7, time_value: 465 },
            { id_scale: 99, number_value: 1 },
          ],
        },
        { year: 2026, month: 8, day: 25, hour: 8, minute: 0, mood: 2, tags: [], assets: [], scaleValues: [{ id_scale: 5, id_text_scale_value: 50 }] },
      ],
    };
    return zipSync({
      'backup.daylio': strToU8(Buffer.from(JSON.stringify(backup), 'utf8').toString('base64')),
      '/assets/photos/2026/8/aa11': new Uint8Array([0xff, 0xd8, 1]),
      '/assets/audio/2026/8/dd44': new Uint8Array([1, 2, 3]),
    });
  }

  it('brings scales, group names and says what it leaves out from a backup', () => {
    const parsed = parseDaylioBackup(backupFile());
    expect(parsed.errors).toEqual([]);
    expect(parsed.entries[0]?.scales).toEqual([
      { name: 'Stress', value: 3, kind: 'rating', max: 3 },
      { name: 'Sleep Quality', value: 7, kind: 'rating', max: 10 },
      { name: 'Sleep Time', value: 465, kind: 'duration' },
    ]);
    expect(parsed.entries[0]?.note).toBe('Gut');
    expect(parsed.warnings).toEqual([
      { line: 1, code: 'scales', value: '1' },
      { line: 1, code: 'voiceMemo', value: '2026-09-24 20:12' },
    ]);

    const db = createTestDb();
    applyDaylioImport(db, parsed, { mode: 'merge' });
    expect(listScales(db).find((scale) => scale.name === 'Stress')).toMatchObject({ kind: 'rating', min: 1, max: 3 });
    // Its own group comes along; a standard one of another language lands on this journal's, named in its language.
    const groups = new Map(listGroups(db).map((group) => [group.id, group.name]));
    const groupOf = (name: string) => groups.get(listActivities(db).find((activity) => activity.name === name)!.group_id);
    expect(groupOf('Pottery')).toBe('Hobbies');
    expect(groupOf('Glücklich')).toBe('Gefühle');
  });
  it('leaves out values that do not fit the scale already there, and says so', () => {
    const db = createTestDb();
    createScale(db, { name: 'Sleep Time', min: 1, max: 5 });
    createScale(db, { name: 'Sleep Quality', min: 1, max: 5 });
    const parsed = parseDaylioCsv(
      [
        'full_date,date,weekday,time,mood,activities,scales,note_title,note',
        '2026-09-02,,,21:00,good,,"Sleep Quality: 8/10 points | Sleep Time: 7:30","",""',
        '2026-09-01,,,21:00,good,,"Sleep Quality: 4/10 points","",""',
        '2026-08-31,,,21:00,good,,"Sleep Quality: 4/5","",""',
      ].join('\n'),
    );
    expect(previewDaylioImport(db, parsed).warnings).toEqual([
      { line: 2, code: 'scaleMismatch', value: 'Sleep Quality' },
      { line: 2, code: 'scaleMismatch', value: 'Sleep Time' },
      { line: 3, code: 'scaleMismatch', value: 'Sleep Quality' },
    ]);
    applyDaylioImport(db, parsed, { mode: 'merge' });
    expect(listEntryDetails(db).map((entry) => entry.scales.map((scale) => scale.value))).toEqual([[4], [], []]);
  });

  it('takes a backup duration beyond a day for another unit and reports it', () => {
    const backup = {
      customMoods: [{ id: 1, custom_name: '', mood_group_id: 1 }],
      scales: [{ id: 7, name: 'Sleep Time' }],
      dayEntries: [{ year: 2026, month: 8, day: 24, hour: 20, minute: 0, mood: 1, scaleValues: [{ id_scale: 7, time_value: 27_000 }] }],
    };
    const parsed = parseDaylioBackup(zipSync({ 'backup.daylio': strToU8(Buffer.from(JSON.stringify(backup), 'utf8').toString('base64')) }));
    expect(parsed.entries[0]?.scales).toEqual([]);
    expect(parsed.warnings).toEqual([{ line: 1, code: 'scales', value: '1' }]);
  });
});
