/** The start sheet only shows on "Heute", so never over an import, a settings page or the editor. */
export const PROMPT_PATH = '/';

/** Evening time the start sheet suggests, the same as the column default. */
export const PROMPT_DEFAULT_TIME = '20:30';

/** Days with an entry before "Heute" offers the reminder a second time, as a card, to whoever said "Später". */
export const REMINDER_CARD_DAYS = 3;

export interface PromptInput {
  /** False without the native module (Expo Go): the sheet could not keep its promise. */
  available: boolean;
  reminderEnabled: boolean;
  promptDone: boolean;
  pathname: string;
  /** Days with an entry in the whole diary. */
  entryDays: number;
}

/**
 * Whether the start sheet offers the reminder now: once, to whoever does not have it on yet, on
 * "Heute", and only once the diary has its first entry. Asked before that, it covers a screen
 * nobody has used yet and talks about a habit that does not exist; right after the first save it
 * is clear what it is for. Whoever answered it (or switched the reminder on elsewhere) never sees
 * the sheet again. Where reminders are unavailable it stays away without counting as answered, so
 * the installed app still asks.
 */
export function shouldOfferReminder({ available, reminderEnabled, promptDone, pathname, entryDays }: PromptInput): boolean {
  return available && !reminderEnabled && !promptDone && entryDays > 0 && pathname === PROMPT_PATH;
}

export interface CardInput {
  available: boolean;
  reminderEnabled: boolean;
  promptDone: boolean;
  /** The second offer on "Heute" was answered. */
  cardDone: boolean;
  entryDays: number;
}

/**
 * Whether "Heute" offers the reminder a second time, as a quiet card: to whoever answered the
 * sheet without switching it on, once the diary has `REMINDER_CARD_DAYS` days with an entry. Either
 * answer on the card puts it away for good, so nobody is asked a third time.
 */
export function shouldOfferReminderCard({ available, reminderEnabled, promptDone, cardDone, entryDays }: CardInput): boolean {
  return available && !reminderEnabled && promptDone && !cardDone && entryDays >= REMINDER_CARD_DAYS;
}
