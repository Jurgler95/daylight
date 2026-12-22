import { addDaysToDateString, addMonthsToDateString, dateOf, daysBetween, isDateString, toDateString, type DateString } from '@/lib/dates';

/**
 * Rules for time capsules, pure: how long a letter may stay closed, what fits into it, which date is
 * suggested. The state is never stored, it follows from the dates and today. Only sealing checks the
 * limits; a backup with a letter outside them stays readable.
 */

export const MIN_CAPSULE_DAYS = 7;
export const MAX_CAPSULE_YEARS = 10;
export const BODY_MAX_LENGTH = 10_000;
/** Of each kind, predictions and questions. */
export const MAX_ITEMS_PER_KIND = 5;
export const ITEM_MAX_LENGTH = 200;
export const ANSWER_MAX_LENGTH = 2_000;
export const MAX_CAPSULE_PHOTOS = 3;

/** The choices for the time until it opens, in calendar months. */
export const CAPSULE_MONTHS = [1, 3, 6, 12, 24] as const;
export type CapsuleMonths = (typeof CAPSULE_MONTHS)[number];

/** What was chosen, not the resulting date: a draft of "in a year" still means a year when it is sealed next week. */
export type CapsuleTerm = { kind: 'months'; months: CapsuleMonths } | { kind: 'date'; date: DateString };

export type CapsuleState = 'sealed' | 'due' | 'opened';

export function capsuleState(capsule: { opened_at: string | null; open_on: string }, today: DateString): CapsuleState {
  if (capsule.opened_at !== null) return 'opened';
  return capsule.open_on <= today ? 'due' : 'sealed';
}

/** Whether "Post von dir" on "Heute" announces the letter: there, not opened, not put away for later. */
export function isWaiting(capsule: { opened_at: string | null; open_on: string; deferred?: boolean }, today: DateString): boolean {
  return capsuleState(capsule, today) === 'due' && !capsule.deferred;
}

/** The day a letter was opened, on this phone's calendar. */
export function openedOn(capsule: { opened_at: string }): DateString {
  return toDateString(new Date(capsule.opened_at));
}

/** Identity of the notification that announces a letter. */
export function capsuleReminderKey(id: number): string {
  return `capsule:${id}`;
}

/** The day a letter sealed today opens. */
export function openOnOf(term: CapsuleTerm, today: DateString): DateString {
  return term.kind === 'date' ? term.date : addMonthsToDateString(today, term.months);
}

export function earliestOpenOn(today: DateString): DateString {
  return addDaysToDateString(today, MIN_CAPSULE_DAYS);
}

export function latestOpenOn(today: DateString): DateString {
  return addMonthsToDateString(today, MAX_CAPSULE_YEARS * 12);
}

export type OpenOnProblem = 'invalidDate' | 'tooSoon' | 'tooLate';

export function openOnProblem(openOn: string, today: DateString): OpenOnProblem | null {
  if (!isDateString(openOn)) return 'invalidDate';
  if (openOn < earliestOpenOn(today)) return 'tooSoon';
  if (openOn > latestOpenOn(today)) return 'tooLate';
  return null;
}

/**
 * The new year being greeted from 26 December to 6 January, and the day a letter into it opens: the
 * next 1 January after that year. Null outside those days.
 */
export function newYearGreeting(today: DateString): { year: number; openOn: DateString } | null {
  const year = Number(today.slice(0, 4));
  const day = today.slice(5);
  const greeted = day >= '12-26' ? year + 1 : day <= '01-06' ? year : null;
  return greeted === null ? null : { year: greeted, openOn: dateOf(greeted + 1, 1, 1) };
}

/** Whether the card "Ein Brief ins neue Jahr?" is due; `doneYear` is `settings.capsule_new_year_done`. */
export function newYearCardDue(today: DateString, doneYear: number | null): boolean {
  const greeting = newYearGreeting(today);
  return greeting !== null && greeting.year !== doneYear;
}

/** The choices to offer, in order; around the new year its fixed date comes first. */
export function suggestedTerms(today: DateString): CapsuleTerm[] {
  const greeting = newYearGreeting(today);
  const months = CAPSULE_MONTHS.map((value): CapsuleTerm => ({ kind: 'months', months: value }));
  return greeting ? [{ kind: 'date', date: greeting.openOn }, ...months] : months;
}

/** What is chosen at first. The very first letter comes back after three months, so opening one is not a year away. */
export function defaultTerm(today: DateString, isFirst: boolean): CapsuleTerm {
  const greeting = newYearGreeting(today);
  if (greeting) return { kind: 'date', date: greeting.openOn };
  return { kind: 'months', months: isFirst ? 3 : 12 };
}

/** What is chosen at first for an answer: as long as the answered letter was closed, or the new year around it. */
export function replyTerm(answered: { written_on: string; open_on: string }, today: DateString): CapsuleTerm {
  const greeting = newYearGreeting(today);
  if (greeting) return { kind: 'date', date: greeting.openOn };
  const written = answered.written_on as DateString;
  const months = CAPSULE_MONTHS.find((value) => addMonthsToDateString(written, value) === answered.open_on);
  if (months) return { kind: 'months', months };
  const date = addDaysToDateString(today, daysBetween(written, answered.open_on as DateString));
  const earliest = earliestOpenOn(today);
  const latest = latestOpenOn(today);
  return { kind: 'date', date: date < earliest ? earliest : date > latest ? latest : date };
}

/** Predictions or questions as they are sealed: trimmed, empty lines dropped. */
export function cleanItems(items: readonly string[]): string[] {
  return items.map((item) => item.trim()).filter((item) => item !== '');
}

export interface CapsuleContent {
  body: string;
  open_on: string;
  predictions: readonly string[];
  questions: readonly string[];
  /** File names of the photos, in display order. */
  photos: readonly string[];
}

export type CapsuleProblem = 'body' | 'bodyTooLong' | OpenOnProblem | 'tooManyItems' | 'itemTooLong' | 'tooManyPhotos';

/** The first reason a letter cannot be sealed today, or null. */
export function capsuleProblem(content: CapsuleContent, today: DateString): CapsuleProblem | null {
  const body = content.body.trim();
  if (!body) return 'body';
  if (body.length > BODY_MAX_LENGTH) return 'bodyTooLong';
  const date = openOnProblem(content.open_on, today);
  if (date) return date;
  for (const items of [cleanItems(content.predictions), cleanItems(content.questions)]) {
    if (items.length > MAX_ITEMS_PER_KIND) return 'tooManyItems';
    if (items.some((item) => item.length > ITEM_MAX_LENGTH)) return 'itemTooLong';
  }
  return content.photos.length > MAX_CAPSULE_PHOTOS ? 'tooManyPhotos' : null;
}
