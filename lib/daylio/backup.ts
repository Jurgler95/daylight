import { strFromU8 } from 'fflate';
import { z } from 'zod';

import type { MoodLevel } from '@/db/schema';
import { isDateString, type DateString } from '@/lib/dates';
import { daylioPhotoName } from '@/lib/photos/store';
import { DURATION_MAX_MINUTES } from '@/lib/scales/duration';
import { fold } from '@/lib/search/fold';
import { memorySource, openZip, selectFiles, type ByteSource, type LazyFiles } from '@/lib/export/zipReader';

import { defaultMoods } from './known';
import { decodeNote, type ParsedDaylio, type RawEntry, type RawScale } from './parse';

/**
 * Daylio's own backup (`.daylio`): a ZIP with `backup.daylio`, Base64 of one JSON object, and the
 * photos under `assets/photos/<year>/<month>/<checksum>`, JPEG without extension. Read into the
 * same records as the CSV, plus photo file names, so the CSV planner and importer do the rest.
 * Layout read off a real backup (version 15, backup_version 2, Android); scales and group names
 * as newer backups write them (2026), read defensively because no real backup with scales was at hand.
 */

export const DAYLIO_BACKUP_ENTRY = 'backup.daylio';

export class DaylioBackupError extends Error {
  override readonly name = 'DaylioBackupError';
}

const moodSchema = z.object({
  id: z.number().int(),
  custom_name: z.string().nullish(),
  /** 1 (rad) to 5 (awful). */
  mood_group_id: z.number().int().min(1).max(5),
});

const tagSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  order: z.number().default(0),
  id_tag_group: z.number().int().nullish(),
});

const assetSchema = z.object({ id: z.number().int(), checksum: z.string().min(1), type: z.number().int() });

const backupSchema = z.object({
  customMoods: z.array(moodSchema),
  tags: z.array(tagSchema).default([]),
  tag_groups: z.array(z.object({ id: z.number().int(), order: z.number().default(0), name: z.string().nullish() })).default([]),
  dayEntries: z.array(z.unknown()),
  assets: z.array(assetSchema).default([]),
  /** Newer backups only; read item by item, so one odd scale never costs the file. */
  scales: z.array(z.unknown()).default([]),
});

/**
 * A scale definition as far as it is needed: its name, the top of a number scale, the steps of a
 * text scale. Field names from a real export (2026); older guesses (`min_value`, `max_value`) too.
 */
const scaleSchema = z.object({
  id: z.number().int(),
  name: z.string().trim().min(1),
  number_scale: z.object({ max: z.number().optional(), min: z.number().optional() }).passthrough().nullish(),
  text_scale: z.object({ values: z.array(z.object({ id: z.number().int(), name: z.string().nullish() }).passthrough()) }).passthrough().nullish(),
  max_value: z.number().optional(),
  min_value: z.number().optional(),
});

/** One value of an entry: a number, a step of a text scale, or a duration in minutes. */
const scaleValueSchema = z.object({
  id_scale: z.number().int().optional(),
  scale_id: z.number().int().optional(),
  number_value: z.number().nullish(),
  id_text_scale_value: z.number().int().nullish(),
  time_value: z.number().nullish(),
  value: z.number().nullish(),
});

type ScaleDefinition = z.infer<typeof scaleSchema>;

/** Daylight's record for one stored value, or null when it cannot be read. */
function scaleValue(raw: unknown, definitions: ReadonlyMap<number, ScaleDefinition>): RawScale | null {
  const parsed = scaleValueSchema.safeParse(raw);
  if (!parsed.success) return null;
  const value = parsed.data;
  const definition = definitions.get(value.id_scale ?? value.scale_id ?? -1);
  if (!definition) return null;
  const name = definition.name;
  // Minutes, as far as known; anything beyond a day means another unit and is reported, not guessed.
  if (value.time_value != null) {
    return value.time_value >= 0 && value.time_value <= DURATION_MAX_MINUTES ? { name, value: Math.round(value.time_value), kind: 'duration' } : null;
  }
  if (value.id_text_scale_value != null) {
    const steps = definition.text_scale?.values ?? [];
    const index = steps.findIndex((step) => step.id === value.id_text_scale_value);
    return index < 0 ? null : { name, value: index + 1, kind: 'rating', max: steps.length };
  }
  const number = value.number_value ?? value.value;
  if (number == null || !Number.isFinite(number)) return null;
  const top = definition.number_scale?.max ?? definition.max_value;
  const decimals = Number.isInteger(number) ? undefined : Math.min(String(number).split('.')[1]?.length ?? 0, 2);
  return { name, value: number, ...(decimals ? { decimals } : {}), ...(top !== undefined && Number.isInteger(top) && !decimals ? { kind: 'rating' as const, max: top } : {}) };
}

const entrySchema = z.object({
  year: z.number().int(),
  /** Zero-based, like Java's Calendar. */
  month: z.number().int().min(0).max(11),
  day: z.number().int().min(1).max(31),
  hour: z.number().int().min(0).max(23),
  minute: z.number().int().min(0).max(59),
  mood: z.number().int(),
  note: z.string().nullish(),
  note_title: z.string().nullish(),
  tags: z.array(z.number().int()).default([]),
  assets: z.array(z.number().int()).default([]),
  scaleValues: z.array(z.unknown()).default([]),
});

/** Asset type 1 is a photo, 2 a voice memo (left out, said in the preview); others are left out. */
const PHOTO = 1;
const VOICE_MEMO = 2;

const pad = (value: number) => String(value).padStart(2, '0');

/** True for the bytes of a ZIP file ("PK\3\4"). */
export function isZip(bytes: Uint8Array): boolean {
  return bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

/**
 * ZIP entries by name, a leading "/" dropped (Daylio writes absolute names). The bytes are read
 * only when asked for, so photos stay packed until the import writes them one by one.
 */
export function unzip(bytes: Uint8Array): LazyFiles {
  return openZipFiles(memorySource(bytes));
}

/** `unzip` for any source, such as a picked file read piece by piece. */
export function openZipFiles(source: ByteSource): LazyFiles {
  try {
    return openZip(source);
  } catch {
    throw new DaylioBackupError('ZIP-Datei nicht lesbar');
  }
}

function decodeBase64(text: string): string {
  const clean = text.replace(/\s+/g, '');
  if (typeof atob === 'function') return strFromU8(Uint8Array.from(atob(clean), (char) => char.charCodeAt(0)));
  return Buffer.from(clean, 'base64').toString('utf8');
}

/** Standard mood names in Daylight's language, so a backup lands on the moods a CSV import found. */
function moodName(mood: z.infer<typeof moodSchema>): { name: string; level: MoodLevel } {
  const level = (6 - mood.mood_group_id) as MoodLevel;
  const custom = mood.custom_name?.trim();
  return { name: custom || (defaultMoods().find((m) => m.level === level)?.label ?? String(level)), level };
}

/** Parses a whole `.daylio` file. Throws `DaylioBackupError` when it is no Daylio backup at all. */
export function parseDaylioBackup(bytes: Uint8Array): ParsedDaylio {
  return parseDaylioBackupFiles(unzip(bytes));
}

/** Same, for a ZIP already unpacked with `unzip`. */
export function parseDaylioBackupFiles(files: ReadonlyMap<string, Uint8Array>): ParsedDaylio {
  const encoded = files.get(DAYLIO_BACKUP_ENTRY);
  if (!encoded) throw new DaylioBackupError('backup.daylio fehlt');
  let raw: unknown;
  try {
    raw = JSON.parse(decodeBase64(strFromU8(encoded)));
  } catch {
    throw new DaylioBackupError('backup.daylio nicht lesbar');
  }
  const parsedBackup = backupSchema.safeParse(raw);
  if (!parsedBackup.success) throw new DaylioBackupError('backup.daylio hat ein unbekanntes Format');
  const backup = parsedBackup.data;

  const moods = new Map(backup.customMoods.map((mood) => [mood.id, moodName(mood)]));
  const groupOrder = new Map(backup.tag_groups.map((group) => [group.id, group.order]));
  const groupNames = new Map(backup.tag_groups.flatMap((group) => (group.name?.trim() ? [[group.id, group.name.trim()] as const] : [])));
  const definitions = new Map(
    backup.scales.flatMap((raw) => {
      const parsed = scaleSchema.safeParse(raw);
      return parsed.success ? [[parsed.data.id, parsed.data] as const] : [];
    }),
  );
  const voiceMemos = new Set(backup.assets.filter((asset) => asset.type === VOICE_MEMO).map((asset) => asset.id));
  const tags = new Map(backup.tags.map((tag) => [tag.id, tag]));
  // Daylio's display order (group, then tag), so `fileOrder` sees the same chains as in a CSV.
  const tagRank = (id: number) => {
    const tag = tags.get(id);
    return tag ? (groupOrder.get(tag.id_tag_group ?? -1) ?? 0) * 1e6 + tag.order : Number.MAX_SAFE_INTEGER;
  };

  const photoFiles = selectFiles(files, (name) => {
    const match = /^assets\/photos\/(?:.*\/)?([0-9a-f]+)$/i.exec(name);
    return match ? daylioPhotoName(match[1] as string) : null;
  });
  const photoNames = new Map(backup.assets.filter((asset) => asset.type === PHOTO).map((asset) => [asset.id, daylioPhotoName(asset.checksum)]));

  const result: ParsedDaylio = { entries: [], errors: [], warnings: [], photoFiles };
  backup.dayEntries.forEach((value, index) => {
    const line = index + 1;
    const parsed = entrySchema.safeParse(value);
    if (!parsed.success) {
      result.errors.push({ line, code: 'entry', value: '' });
      return;
    }
    const entry = parsed.data;
    const date = `${entry.year}-${pad(entry.month + 1)}-${pad(entry.day)}`;
    if (!isDateString(date)) {
      result.errors.push({ line, code: 'date', value: date });
      return;
    }
    const mood = moods.get(entry.mood);
    if (!mood) {
      result.errors.push({ line, code: 'mood', value: String(entry.mood) });
      return;
    }
    const names: string[] = [];
    const groups: Record<string, string> = {};
    const seen = new Set<string>();
    for (const id of [...entry.tags].sort((a, b) => tagRank(a) - tagRank(b))) {
      const tag = tags.get(id);
      const name = tag?.name.trim();
      if (!name) continue;
      if (seen.has(fold(name))) result.warnings.push({ line, code: 'duplicateActivity', value: name });
      else {
        names.push(name);
        // The group the activity has there, as a hint for where it lands here.
        const group = groupNames.get(tag?.id_tag_group ?? -1);
        if (group) groups[fold(name)] = group;
      }
      seen.add(fold(name));
    }
    const scales = new Map<string, RawScale>();
    let unreadable = 0;
    for (const raw of entry.scaleValues) {
      const scale = scaleValue(raw, definitions);
      if (!scale) unreadable++;
      else {
        if (scales.has(fold(scale.name))) result.warnings.push({ line, code: 'duplicateScale', value: scale.name });
        scales.set(fold(scale.name), scale);
      }
    }
    if (unreadable > 0) result.warnings.push({ line, code: 'scales', value: String(unreadable) });
    const photos: string[] = [];
    if (entry.assets.some((id) => voiceMemos.has(id))) result.warnings.push({ line, code: 'voiceMemo', value: `${date} ${pad(entry.hour)}:${pad(entry.minute)}` });
    for (const id of entry.assets) {
      const name = photoNames.get(id);
      if (!name) continue;
      if (photoFiles.has(name)) photos.push(name);
      else result.warnings.push({ line, code: 'photoMissing', value: `${date} ${pad(entry.hour)}:${pad(entry.minute)}` });
    }
    const record: RawEntry = {
      line,
      date: date as DateString,
      time: `${pad(entry.hour)}:${pad(entry.minute)}`,
      mood: mood.name,
      activities: names,
      scales: [...scales.values()],
      noteTitle: decodeNote(entry.note_title ?? ''),
      note: decodeNote(entry.note ?? ''),
      photos,
      ...(Object.keys(groups).length > 0 ? { activityGroups: groups } : {}),
    };
    result.entries.push(record);
  });
  return result;
}
