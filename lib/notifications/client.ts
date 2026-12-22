import { parseDateString } from '@/lib/dates';
import { withLockSuspended } from '@/lib/lock/store';
import Reminders from '@/modules/daylight-reminders';

import type { ReminderMoods } from './moods';
import { useNotificationPermission } from './permission';
import { localTrigger, moodLink, type PlannedReminder, type ReminderChannel } from './plan';

/**
 * Reminders go through the app's own native module (`modules/daylight-reminders`), not
 * expo-notifications: that one ships Firebase Cloud Messaging, which Daylight never uses and which
 * keeps the app out of F-Droid. Without the module (Expo Go, iOS, tests) every entry point degrades
 * to "no reminders".
 */

/** False in Expo Go; the settings page uses this to explain why nothing arrives. */
export function notificationsAvailable(): boolean {
  return Reminders !== null;
}

function notePermission(granted: boolean): boolean {
  if (useNotificationPermission.getState().granted !== granted) useNotificationPermission.setState({ granted });
  return granted;
}

export async function hasPermission(): Promise<boolean> {
  return notePermission(Reminders ? await Reminders.hasPermission() : false);
}

/** Android 13 only shows the permission prompt once a channel exists, so the channel comes first. */
export async function requestPermission(channelName: string, channel: ReminderChannel = 'reminders'): Promise<boolean> {
  if (!Reminders) return false;
  if (await hasPermission()) return true;
  Reminders.createChannel(channel, channelName);
  const module = Reminders;
  return notePermission(await withLockSuspended(() => module.requestPermission()));
}

/**
 * Asks for the permission so a letter can announce itself, after a "Ja, bitte" only. `denied` also
 * when the system refuses without showing its dialog, or fails: the letter then comes as a card on
 * "Heute". Everything planned is set by `useReminderSync` once it is granted. Where
 * `notificationsAvailable` is false, do not ask at all.
 */
export async function requestCapsulePermission(channelName: string): Promise<'granted' | 'denied'> {
  const granted = await requestPermission(channelName, 'capsules').catch(() => false);
  return granted ? 'granted' : 'denied';
}

export async function cancelAll(): Promise<void> {
  Reminders?.cancelAll();
}

function triggerAt(reminder: PlannedReminder): number {
  const day = parseDateString(reminder.date);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), reminder.hour, reminder.minute, 0, 0).getTime();
}

/**
 * Replaces every scheduled reminder with the given plan. The app schedules nothing else, so
 * cancelling all first keeps the device in sync without bookkeeping of identifiers. Each reminder
 * carries its own text, the channel it shows on, the link a tap opens, the link behind its mood buttons
 * and its wall-clock time, so the module can move it when the time zone changes while the app is closed.
 * Only the channels in use are created: nobody without a letter finds one for letters in the system settings.
 */
export async function syncReminders(planned: readonly PlannedReminder[], channelNames: Readonly<Record<ReminderChannel, string>>): Promise<void> {
  if (!Reminders) return;
  for (const channel of new Set(planned.map((reminder) => reminder.channel))) Reminders.createChannel(channel, channelNames[channel]);
  Reminders.cancelAll();
  for (const reminder of planned) {
    Reminders.schedule(
      reminder.key,
      triggerAt(reminder),
      reminder.channel,
      reminder.title,
      reminder.body,
      reminder.link,
      localTrigger(reminder),
      moodLink(reminder),
    );
  }
}

/**
 * Takes reminders off the screen whose day is done by now, so "Wie war dein Tag?" does not linger
 * once the entry is written. Keys that show nothing are ignored.
 */
export async function dismissReminders(keys: readonly string[]): Promise<void> {
  if (!Reminders || keys.length === 0) return;
  Reminders.dismiss([...keys]);
}

/** Hands the module the moods its buttons show; a reminder reads them when it shows, not when it is set. */
export async function setReminderMoods(moods: ReminderMoods): Promise<void> {
  Reminders?.setMoods(JSON.stringify(moods));
}
