import { capsuleReminderKey } from '@/lib/capsules/rules';
import { addDaysToDateString, type DateString } from '@/lib/dates';
import { announcedOn, hasEnoughDays, type FinishedSpan } from '@/lib/experiments/finish';
import { runEndingAt } from '@/lib/streak/days';

/**
 * Pure planning of the reminders. No native module, no database: the same plan is produced in
 * tests and on the device.
 *
 * A repeating daily trigger cannot skip a single day, but the reminder has to stay away on days that
 * already have an entry. So the plan consists of one-off reminders for the coming days, rebuilt on
 * every start, every return to the app and every write.
 *
 * Two kinds: `daily` at one to five times a day, each asking for an entry of its own and skipped once
 * its part of the day has one (unless `always`, see `answered`), and `yesterday` in the
 * morning of a day D whose D-1 is still empty while D-2 has an entry. That condition holds for one
 * morning per gap only, so a gap brings at most one morning reminder.
 *
 * Apart from those, on its own switch: `outlook` on the morning of a day the hint for a good next day
 * pointed at, the evening before (`lib/outlook/tomorrow.ts`). It never says what the hint said, only
 * that it is there, and stays away once that day has an entry.
 *
 * And `capsule`, whatever is switched on and however far ahead: a letter to oneself on the day it opens.
 * Likewise `experiment`, the day after a self-experiment reached its last day.
 */

/** Days planned ahead. Whoever does not open the app for two weeks stops being reminded. */
export const REMINDER_DAYS = 14;

/**
 * Android keeps at most this many alarms per app. Five times a day over `REMINDER_DAYS` days plus
 * two mornings and two outlooks are 74, far below it, also with 50 letters (tested in `plan.test.ts`).
 */
export const ANDROID_ALARM_LIMIT = 500;

/** The app's URL scheme (`app.json`). A tap on a reminder opens the editor through it. */
export const APP_SCHEME = 'daylight';

/** When a letter or a finished self-experiment is announced while the daily reminder is off. */
export const CAPSULE_DEFAULT_TIME = '18:00';

export type ReminderKind = 'daily' | 'yesterday' | 'outlook' | 'capsule' | 'experiment';

/** Android channels. Letters and self-experiments have their own, so muting the daily reminder does not mute them. */
export type ReminderChannel = 'reminders' | 'capsules' | 'experiments';

export interface PlannedReminder {
  /**
   * Stable identity: `yesterday:` or `outlook:` and the day it fires, `YYYY-MM-DD`, and for the daily
   * ones `daily:YYYY-MM-DDTHH:mm`, since a day can have several. (Up to version 1.0.41 it was
   * `daily:YYYY-MM-DD`; a sync cancels every alarm the module knows, whatever its key.) A letter has
   * `capsule:<id>` (`capsuleReminderKey`), finished self-experiments one `experiment:YYYY-MM-DD` for
   * all of a day (`experimentKeyOn`).
   */
  key: string;
  kind: ReminderKind;
  date: DateString;
  hour: number;
  minute: number;
  /** The day a tap opens a new entry for: the day itself for the daily ones, the day before in the morning; null for the outlook, letters and self-experiments. */
  openDate: DateString | null;
  channel: ReminderChannel;
  /** What a tap opens: a new entry for `openDate`, "Heute" for the outlook, the letter itself, the comparison. */
  link: string;
  title: string;
  body: string;
}

/** The words of a reminder, handed in so the plan stays free of i18n. */
export interface ReminderWording {
  title: string;
  /** With one time a day, "Wie war dein Tag?". `streakDay` is the day of the streak the evening would make, null for the general text. */
  daily: (streakDay: number | null) => string;
  /** With several times a day, "Wie geht es dir gerade?", with `streakDay` as above. */
  moment: (streakDay: number | null) => string;
  /** `keptDays` is the streak that filling in yesterday keeps, null for the general text. */
  yesterday: (keptDays: number | null) => string;
  /** "Dein Ausblick für heute ist da": never what the hint says, it would sit on the lock screen. */
  outlook: string;
  /** "Post von dir", and the day the letter was written. Nothing else of it is known here. */
  capsule: { title: string; body: (writtenOn: DateString) => string };
  /**
   * A self-experiment that reached its last day, never its title, which would sit on the lock screen:
   * `result` when there is a comparison to see, `few` without promising one, `several` on one day.
   */
  experiment: Record<'result' | 'few' | 'several', { title: string; body: string }>;
}

/** What the plan may know of a letter, never its content. */
export interface PlannedCapsule {
  id: number;
  written_on: DateString;
  open_on: DateString;
  opened_at: string | null;
  /** "Später lesen": stays put without another word. */
  deferred?: boolean;
}

/** What the plan needs of a self-experiment; the stored row fits as it is. */
export type PlannedExperiment = FinishedSpan & { id: number; result_seen: boolean };

export interface PlanInput {
  today: DateString;
  /** Minutes since midnight, so a time that already passed today is not scheduled for today. */
  nowMinutes: number;
  /** The daily reminder; the morning one only comes along while this is on. */
  enabled: boolean;
  /** One to five "HH:mm" (`settings.reminder_times`). Invalid and repeated ones are ignored. */
  times: readonly string[];
  /** The daily reminders come even when their part of the day already has an entry. */
  always?: boolean;
  yesterdayEnabled: boolean;
  /** "HH:mm" of the morning reminder. */
  yesterdayTime: string;
  /** The morning outlook notification; null while it or the outlook is off. */
  outlook?: {
    /** "HH:mm". */
    time: string;
    /** Days on which the hint for a good next day was on screen, so the day after it gets a notification. */
    hintDays: ReadonlySet<string>;
  } | null;
  /** Every day with an entry. Days after today are never looked at. */
  entryDays: ReadonlySet<string>;
  /** The times ("HH:mm", the entry's own `time`) of the entries of each day; only needed with several times a day. */
  entryTimes?: ReadonlyMap<string, readonly string[]>;
  /** Every letter; the plan picks those still to be announced. */
  capsules?: readonly PlannedCapsule[];
  /** Every self-experiment; the plan picks those whose end is still to be announced. */
  experiments?: readonly PlannedExperiment[];
  wording: ReminderWording;
}

export function parseTime(value: string): { hour: number; minute: number } | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

export function formatTime(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** The link a reminder opens: a new entry for that day (`app/entry/new.tsx`). */
export function entryLink(date: DateString): string {
  return `${APP_SCHEME}://entry/new?date=${date}`;
}

/** "Heute" on today, wherever the app was left (`app/today.tsx`). */
export const TODAY_LINK = `${APP_SCHEME}://today`;

/** A letter (`app/capsule/[id].tsx`): the closed envelope, opened only by a tap in the app. */
export function capsuleLink(id: number): string {
  return `${APP_SCHEME}://capsule/${id}`;
}

/** The comparison of a self-experiment (`app/experiments/[id].tsx`). */
export const EXPERIMENTS_LINK = `${APP_SCHEME}://experiments`;

export function experimentLink(id: number): string {
  return `${APP_SCHEME}://experiments/${id}`;
}

/** One key for every self-experiment announced on `date`. `Reminders.kt` knows the prefix. */
export function experimentKeyOn(date: DateString): string {
  return `experiment:${date}`;
}

/**
 * The link behind the mood buttons of `reminder`, which add `&mood=<id>` to it, or null for none.
 * The daily ones and the morning one for yesterday ask for an entry, so they get buttons for its
 * day; the outlook only says that the hint is there, a letter only that it has come.
 */
export function moodLink(reminder: PlannedReminder): string | null {
  return reminder.openDate ? entryLink(reminder.openDate) : null;
}

/**
 * The daily reminder on `date` names the streak it continues: the run up to the day before plus
 * this day. Only from day 2 on, and only when the day before has an entry.
 */
function streakDayOn(days: ReadonlySet<string>, date: DateString): number | null {
  const run = runEndingAt(days, addDaysToDateString(date, -1));
  return run >= 1 ? run + 1 : null;
}

interface Slot {
  hour: number;
  minute: number;
  /** Minutes since midnight. */
  at: number;
  text: string;
}

/** The valid times of the list, none twice, earliest first. */
function slotsOf(times: readonly string[]): Slot[] {
  const slots: Slot[] = [];
  for (const text of times) {
    const time = parseTime(text);
    if (!time || slots.some((slot) => slot.text === text)) continue;
    slots.push({ ...time, at: time.hour * 60 + time.minute, text });
  }
  return slots.sort((a, b) => a.at - b.at);
}

function minutesOf(times: readonly string[] | undefined): number[] {
  return (times ?? []).flatMap((text) => {
    const time = parseTime(text);
    return time ? [time.hour * 60 + time.minute] : [];
  });
}

/**
 * Whether an entry at `minute` (the entry's own time, minutes since midnight) starts at or after the
 * part of the day the reminder at `slots[index]` owns. Each entry belongs to the reminder nearest to
 * it, so the parts meet halfway between two reminders; an entry exactly halfway goes to the later
 * one. Compared in doubled minutes, so a half minute needs no fraction. The first reminder's part
 * starts at midnight.
 */
function fromPart(slots: readonly { at: number }[], index: number, minute: number): boolean {
  return index === 0 || 2 * minute >= slots[index - 1]!.at + slots[index]!.at;
}

/** Whether the entry lies before the part of the day after the reminder at `slots[index]`; the last part reaches to the end of the day. */
function beforeNextPart(slots: readonly { at: number }[], index: number, minute: number): boolean {
  return index === slots.length - 1 || 2 * minute < slots[index]!.at + slots[index + 1]!.at;
}

/**
 * Whether the reminder at `slots[index]` is answered by one of the day's entries, so it stays away.
 * An entry answers the reminder nearest to its own time, not the moment it was saved, before or
 * after it; halfway between two it answers the later one.
 *
 * With 09:00, 14:00 and 21:00 the parts meet at 11:30 and 17:30: an entry at 09:05 or 11:29 answers
 * 09:00, one at 11:30 or 15:00 answers 14:00, one from 17:30 on answers 21:00. With a single time
 * its part is the whole day, so any entry answers it, as it always did.
 */
export function answered(slots: readonly { at: number }[], index: number, entryMinutes: readonly number[]): boolean {
  return entryMinutes.some((minute) => fromPart(slots, index, minute) && beforeNextPart(slots, index, minute));
}

/**
 * Whether a reminder that may still be on screen is done: its own part of the day has an entry, or
 * a later one has.
 */
function settled(slots: readonly { at: number }[], index: number, entryMinutes: readonly number[]): boolean {
  return entryMinutes.some((minute) => fromPart(slots, index, minute));
}

/**
 * The moment an entry was written (`created_at`, an ISO timestamp) as the device's wall-clock minute,
 * "YYYY-MM-DDTHH:mm", so it compares with the minute a reminder fires. Null for what is no timestamp.
 */
export function writtenAt(createdAt: string): string | null {
  const at = new Date(createdAt);
  if (Number.isNaN(at.getTime())) return null;
  const date = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
  return `${date}T${formatTime(at.getHours(), at.getMinutes())}`;
}

export function dailyKey(date: DateString, time: string): string {
  return `daily:${date}T${time}`;
}

function dailyReminders(input: PlanInput): PlannedReminder[] {
  const slots = slotsOf(input.times);
  const single = slots.length === 1;
  const todayHasEntry = input.entryDays.has(input.today);
  const todayMinutes = minutesOf(input.entryTimes?.get(input.today));
  const planned: PlannedReminder[] = [];
  for (let offset = 0; offset < REMINDER_DAYS; offset += 1) {
    const date = addDaysToDateString(input.today, offset);
    slots.forEach((slot, index) => {
      if (offset === 0) {
        if (slot.at <= input.nowMinutes) return;
        // With one time any entry of the day will do, whatever is known about its time.
        if (!input.always && (single ? todayHasEntry : answered(slots, index, todayMinutes))) return;
      }
      // Only the next one carries the number; further ahead it could be stale by the time it fires.
      // With several times that is every reminder of one day, which all rest on the same days before
      // it, and only while that day has no entry yet: the day of the next reminder, or tomorrow once
      // today has its entry, since tomorrow's number then stands whatever else today brings.
      const next = todayHasEntry ? addDaysToDateString(input.today, 1) : (planned[0]?.date ?? date);
      const streakDay = single
        ? planned.length === 0
          ? streakDayOn(input.entryDays, date)
          : null
        : date === next && !input.entryDays.has(date)
          ? streakDayOn(input.entryDays, date)
          : null;
      planned.push({
        key: dailyKey(date, slot.text),
        kind: 'daily',
        date,
        hour: slot.hour,
        minute: slot.minute,
        openDate: date,
        channel: 'reminders',
        link: entryLink(date),
        title: input.wording.title,
        body: single ? input.wording.daily(streakDay) : input.wording.moment(streakDay),
      });
    });
  }
  return planned;
}

/**
 * The mornings that may need a reminder, judged from what is known today (T):
 * T itself when T-1 is empty and T-2 has an entry, and the time is still ahead;
 * T+1 when T is still empty and T-1 has an entry;
 * T+2 when T has an entry (T+1 counts as empty; an entry there plans again anyway).
 * T+1 and T+2 exclude each other, so at most two mornings, like {T, T+2}.
 */
export function yesterdayCandidates(entryDays: ReadonlySet<string>, today: DateString, timeAhead: boolean): DateString[] {
  const has = (offset: number) => entryDays.has(addDaysToDateString(today, offset));
  const dates: DateString[] = [];
  if (timeAhead && !has(-1) && has(-2)) dates.push(today);
  if (has(0)) dates.push(addDaysToDateString(today, 2));
  else if (has(-1)) dates.push(addDaysToDateString(today, 1));
  return dates;
}

function yesterdayReminders(input: PlanInput): PlannedReminder[] {
  if (!input.yesterdayEnabled) return [];
  const time = parseTime(input.yesterdayTime);
  if (!time) return [];
  const dates = yesterdayCandidates(input.entryDays, input.today, time.hour * 60 + time.minute > input.nowMinutes);
  return dates.map((date, index) => {
    // The streak that filling in D-1 keeps is the run ending on D-2, a day that lies at most today.
    const kept = index === 0 ? runEndingAt(input.entryDays, addDaysToDateString(date, -2)) : 0;
    const openDate = addDaysToDateString(date, -1);
    return {
      key: `yesterday:${date}`,
      kind: 'yesterday',
      date,
      hour: time.hour,
      minute: time.minute,
      openDate,
      channel: 'reminders',
      link: entryLink(openDate),
      title: input.wording.title,
      body: input.wording.yesterday(kept >= 1 ? kept : null),
    };
  });
}

/**
 * The mornings after a shown hint, judged from what is known today (T): T+1 once the hint was shown
 * today, and T itself while yesterday's hint stands, today is still empty and the time is ahead.
 * The hint needs today's entry, so T+1 never has one yet; an entry on T+1 plans again anyway.
 */
export function outlookCandidates(hintDays: ReadonlySet<string>, entryDays: ReadonlySet<string>, today: DateString, timeAhead: boolean): DateString[] {
  const dates: DateString[] = [];
  if (timeAhead && hintDays.has(addDaysToDateString(today, -1)) && !entryDays.has(today)) dates.push(today);
  if (hintDays.has(today)) dates.push(addDaysToDateString(today, 1));
  return dates;
}

function outlookReminders(input: PlanInput): PlannedReminder[] {
  if (!input.outlook) return [];
  const time = parseTime(input.outlook.time);
  if (!time) return [];
  return outlookCandidates(input.outlook.hintDays, input.entryDays, input.today, time.hour * 60 + time.minute > input.nowMinutes).map((date) => ({
    key: `outlook:${date}`,
    kind: 'outlook',
    date,
    hour: time.hour,
    minute: time.minute,
    openDate: null,
    channel: 'reminders',
    link: TODAY_LINK,
    // One line only: the title says it all, nothing of the hint itself reaches the lock screen.
    title: input.wording.outlook,
    body: '',
  }));
}

/** Letters and finished self-experiments come at the latest time of the daily reminder while that is on, so in the evening rather than on the way to work. */
function eveningTime(input: PlanInput): { hour: number; minute: number } {
  return (input.enabled ? slotsOf(input.times).at(-1) : undefined) ?? parseTime(CAPSULE_DEFAULT_TIME)!;
}

function capsuleReminders(input: PlanInput): PlannedReminder[] {
  const { hour, minute } = eveningTime(input);
  const ahead = hour * 60 + minute > input.nowMinutes;
  return (input.capsules ?? [])
    .filter((capsule) => capsule.opened_at === null && !capsule.deferred && (capsule.open_on > input.today || (capsule.open_on === input.today && ahead)))
    .map((capsule) => ({
      key: capsuleReminderKey(capsule.id),
      kind: 'capsule',
      date: capsule.open_on,
      hour,
      minute,
      openDate: null,
      channel: 'capsules',
      link: capsuleLink(capsule.id),
      title: input.wording.capsule.title,
      body: input.wording.capsule.body(capsule.written_on),
    }));
}

/** Reached or will reach its last day, and the comparison has not been opened or put away. */
function awaitsAnnouncement(experiment: PlannedExperiment): boolean {
  return !experiment.result_seen && !experiment.ended_early;
}

/**
 * One reminder a day however many end together: a single one leads to its comparison, several to
 * the list, which has them however late the reminder is read (the cards on "Heute" go after two weeks). Planned weeks ahead, so it speaks of a result only once the days with
 * entries suffice for one; every new entry plans again.
 */
function experimentReminders(input: PlanInput): PlannedReminder[] {
  const { hour, minute } = eveningTime(input);
  const ahead = hour * 60 + minute > input.nowMinutes;
  const byDay = new Map<DateString, PlannedExperiment[]>();
  for (const experiment of input.experiments ?? []) {
    const date = announcedOn(experiment);
    if (!awaitsAnnouncement(experiment) || date < input.today || (date === input.today && !ahead)) continue;
    byDay.set(date, [...(byDay.get(date) ?? []), experiment]);
  }
  return [...byDay].map(([date, experiments]) => {
    const only = experiments.length === 1 ? experiments[0]! : null;
    const words = input.wording.experiment[only === null ? 'several' : hasEnoughDays(only, input.entryDays) ? 'result' : 'few'];
    return {
      key: experimentKeyOn(date),
      kind: 'experiment',
      date,
      hour,
      minute,
      openDate: null,
      channel: 'experiments',
      link: only ? experimentLink(only.id) : EXPERIMENTS_LINK,
      title: words.title,
      body: words.body,
    };
  });
}

/**
 * The self-experiment notifications that may still be on screen with nothing left to see: every one
 * of their day was opened, put away, ended early or deleted. The last `REMINDER_DAYS` days are all
 * named, for the deleted ones, and the day of every experiment still stored.
 */
export function doneExperimentKeys(experiments: readonly PlannedExperiment[], today: DateString): string[] {
  const waiting = new Set(experiments.filter(awaitsAnnouncement).map(announcedOn));
  const days = new Set(experiments.map(announcedOn).filter((date) => date <= today));
  for (let offset = -(REMINDER_DAYS - 1); offset <= 0; offset += 1) days.add(addDaysToDateString(today, offset));
  return [...days].filter((date) => !waiting.has(date)).map(experimentKeyOn);
}

/** The daily and morning reminders come with `enabled`; the outlook one has its own switch, letters and self-experiments always come. */
export function planReminders(input: PlanInput): PlannedReminder[] {
  return [...(input.enabled ? [...dailyReminders(input), ...yesterdayReminders(input)] : []), ...outlookReminders(input), ...capsuleReminders(input), ...experimentReminders(input)];
}

/**
 * Keys of reminders that may still be on screen although their day is done: the daily one whose part
 * of the day has an entry now, or a later part has (`settled`; with one time, any entry of the day),
 * or that showed before an entry for its day was written, whatever time that entry carries
 * (`written`), the morning one whose yesterday was filled in, the outlook of a day that has its
 * entry, and a letter that was opened or put away for later. A letter that is gone is unknown here,
 * `goneCapsuleKeys` names it. Removing a key that shows nothing is harmless, so
 * the last `REMINDER_DAYS` days are all named, and so is the key the daily reminder had before it could
 * come several times a day.
 */
export function doneReminderKeys(
  entryDays: ReadonlySet<string>,
  today: DateString,
  daily: {
    times: readonly string[];
    entryTimes?: ReadonlyMap<string, readonly string[]>;
    /** When the entries of each day were written, as `writtenAt` gives it. */
    written?: ReadonlyMap<string, readonly string[]>;
  } = { times: [] },
  capsules: readonly PlannedCapsule[] = [],
): string[] {
  const slots = slotsOf(daily.times);
  const keys = capsules.filter((capsule) => capsule.opened_at !== null || capsule.deferred).map((capsule) => capsuleReminderKey(capsule.id));
  for (let offset = -(REMINDER_DAYS - 1); offset <= 0; offset += 1) {
    const date = addDaysToDateString(today, offset);
    if (entryDays.has(date)) {
      keys.push(`daily:${date}`);
      const minutes = minutesOf(daily.entryTimes?.get(date));
      const written = daily.written?.get(date) ?? [];
      slots.forEach((slot, index) => {
        // An entry written once the reminder had shown answers it, also when it is dated earlier in the day.
        const shownBefore = written.some((moment) => moment >= `${date}T${slot.text}`);
        if (slots.length === 1 || settled(slots, index, minutes) || shownBefore) keys.push(dailyKey(date, slot.text));
      });
    }
    if (entryDays.has(addDaysToDateString(date, -1))) keys.push(`yesterday:${date}`);
    if (entryDays.has(date)) keys.push(`outlook:${date}`);
  }
  return keys;
}

/**
 * The letters that were there at the last look and are not any more: deleted, or lost to a replace or an
 * undo, which may also hand their id to another letter. "Post von dir" for one of them has to go, a tap
 * on it would lead nowhere or to that other letter.
 */
export function goneCapsuleKeys(before: readonly { id: number; created_at: string }[], now: readonly { id: number; created_at: string }[]): string[] {
  const left = new Set(now.map((capsule) => `${capsule.id}@${capsule.created_at}`));
  return before.filter((capsule) => !left.has(`${capsule.id}@${capsule.created_at}`)).map((capsule) => capsuleReminderKey(capsule.id));
}

/**
 * The keys of the daily reminders at `times` over the last `REMINDER_DAYS` days: what may still be on
 * screen of a time that was removed from the list or moved, and has to go with it, since
 * `doneReminderKeys` only knows the times of the list as it is now.
 */
export function dailyKeysOfTimes(times: readonly string[], today: DateString): string[] {
  const keys: string[] = [];
  for (let offset = -(REMINDER_DAYS - 1); offset <= 0; offset += 1) {
    const date = addDaysToDateString(today, offset);
    for (const time of times) keys.push(dailyKey(date, time));
  }
  return keys;
}

/** The wall-clock time a reminder is meant for, "YYYY-MM-DDTHH:mm", handed to the native module. */
export function localTrigger(reminder: PlannedReminder): string {
  return `${reminder.date}T${formatTime(reminder.hour, reminder.minute)}`;
}

/**
 * Stable signature of a plan, so the device is only reprogrammed when something changed. The day
 * belongs to it, since the key of a letter does not name it, and so does the link, since the key of a
 * self-experiment names only the day, and the text: a streak that grew by a day has to reach the scheduled reminder. So does the time
 * zone (`zone`, see `timeZoneKey`): the scheduled times are absolute, after a move 20:30 would
 * otherwise ring at the old zone's 20:30. And the permission: without it nothing is set, so the same
 * plan has to be set once it is granted, maybe only in the system settings.
 */
export function planSignature(planned: readonly PlannedReminder[], zone = '', granted: boolean | null = null): string {
  const lines = planned.map((r) => `${r.key}@${localTrigger(r)}>${r.openDate ?? ''}>${r.link}#${r.title}#${r.body}`).sort();
  return planned.length === 0 ? '' : [`zone:${zone}`, `permission:${granted}`, ...lines].join('\n');
}

/**
 * The device's time zone as it bears on the plan: its name where Intl knows it, plus the current
 * offset, so a change of either reschedules. A switch to or from summer time changes the offset
 * too; rescheduling then is harmless.
 */
export function timeZoneKey(now: Date = new Date()): string {
  let name = '';
  try {
    name = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  } catch {
    // Without Intl the offset alone has to do.
  }
  return `${name}${now.getTimezoneOffset()}`;
}
