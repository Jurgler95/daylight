import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';

import '@/lib/i18n';
import { createEntry, createExperiment, deferCapsule, deleteExperiment, endExperiment, markExperimentSeen, setExperimentDays, updateExperiment, deleteCapsule, listMoods, openCapsule, sealCapsule, updateSettings } from '@/db/repositories';
import { createTestDb } from '@/db/testDb';
import type { Database } from '@/db/types';
import { addDaysToDateString, type DateString } from '@/lib/dates';
import { useDataVersion } from '@/lib/store/dataVersion';
import { useSettingsStore } from '@/lib/store/settingsStore';

import { requestCapsulePermission } from '../client';
import { useNotificationPermission } from '../permission';
import { useReminderSync } from '../useReminderSync';

/** The whole way from the database to the native module: what is scheduled, on which channel, and when again. */
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@/lib/icons/font', () => ({ iconGlyphs: () => ({}), iconFont: () => null }));
let mockGranted = true;
const mockReminders = {
  hasPermission: jest.fn(async () => mockGranted),
  requestPermission: jest.fn(async () => mockGranted),
  createChannel: jest.fn(),
  cancelAll: jest.fn(),
  schedule: jest.fn(),
  setMoods: jest.fn(),
  dismiss: jest.fn(),
};
jest.mock('@/modules/daylight-reminders', () => ({
  __esModule: true,
  get default() {
    return mockReminders;
  },
}));
let mockDb: Database;
jest.mock('@/db/client', () => ({ getDb: () => mockDb, DATABASE_NAME: 'test.db' }));

const TODAY = '2026-12-09' as DateString;
const day = (offset: number) => addDaysToDateString(TODAY, offset);
const WORD = 'Xylophon';
const seal = (written: DateString, open: DateString) =>
  sealCapsule(mockDb, { body: WORD, open_on: open, predictions: [WORD], questions: [WORD], photos: [] }, written);

const refresh = () =>
  act(async () => {
    useDataVersion.getState().bump();
    useSettingsStore.getState().load();
  });
const scheduled = () => mockReminders.schedule.mock.calls as unknown[][];
const keys = () => scheduled().map((call) => call[0]);
const channels = () => [...new Set(mockReminders.createChannel.mock.calls.map((call: unknown[]) => call[0]))];
let appState: ((state: 'active') => void)[] = [];
const comeBack = () => act(async () => appState.forEach((listener) => listener('active')));
const start = async () => {
  useDataVersion.getState().bump();
  useSettingsStore.getState().load();
  await renderHook(() => useReminderSync());
  await act(async () => undefined);
};

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 9, 12, 0), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  jest.clearAllMocks();
  mockGranted = true;
  useNotificationPermission.setState({ granted: null });
  mockDb = createTestDb();
  appState = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    appState.push(listener as (state: 'active') => void);
    return { remove: () => undefined } as ReturnType<typeof AppState.addEventListener>;
  });
});
afterEach(() => jest.useRealTimers());

describe('daily reminders without letters', () => {
  it('are set exactly as before there were letters: once, on their channel, with link, time and mood buttons', async () => {
    updateSettings(mockDb, { reminder_enabled: true, reminder_time: '20:30' });
    createEntry(mockDb, { date: day(-1), time: '20:00', mood_id: listMoods(mockDb)[0]!.id });
    await start();
    expect(mockReminders.createChannel.mock.calls).toEqual([['reminders', 'Erinnerung']]);
    expect(mockReminders.cancelAll).toHaveBeenCalledTimes(1);
    const link = `daylight://entry/new?date=${TODAY}`;
    expect(scheduled()[0]).toEqual([
      `daily:${TODAY}T20:30`,
      new Date(2026, 11, 9, 20, 30).getTime(),
      'reminders',
      'Erinnerung',
      'Wie war dein Tag? Tag 2 deiner Serie.',
      link,
      `${TODAY}T20:30`,
      link,
    ]);
    expect(keys()).toEqual([...Array.from({ length: 14 }, (_, i) => `daily:${day(i)}T20:30`), `yesterday:${day(1)}`]);
    // Coming back with nothing changed leaves the alarms alone.
    await comeBack();
    expect(mockReminders.cancelAll).toHaveBeenCalledTimes(1);
    expect(scheduled()).toHaveLength(15);
  });

  it('switched off, everything is cancelled and no channel appears', async () => {
    await start();
    expect(mockReminders.cancelAll).toHaveBeenCalledTimes(1);
    expect(mockReminders.createChannel).not.toHaveBeenCalled();
    expect(mockReminders.schedule).not.toHaveBeenCalled();
  });
});

describe('self-experiments', () => {
  const add = (title = WORD) => createExperiment(mockDb, { title, start_date: day(-20), days: 28, check_in: true }, TODAY);
  /** The last plan handed to the device. */
  const latest = async () => {
    mockReminders.schedule.mockClear();
    await refresh();
    return keys();
  };

  it('are announced without the daily reminder, on their own channel, and never by their title', async () => {
    const { id } = add();
    await start();
    expect(mockReminders.createChannel.mock.calls).toEqual([['experiments', 'Selbstversuche']]);
    expect(scheduled()).toEqual([
      [
        `experiment:${day(8)}`,
        new Date(2026, 11, 17, 18, 0).getTime(),
        'experiments',
        'Dein Selbstversuch ist fertig',
        'Er ist bis zum letzten Tag gelaufen.',
        `daylight://experiments/${id}`,
        `${day(8)}T18:00`,
        null,
      ],
    ]);
    expect(JSON.stringify(scheduled())).not.toContain(WORD);
  });

  it('follow new dates and an entry that makes the comparison possible', async () => {
    const { id } = add();
    for (let i = 21; i <= 27; i += 1) createEntry(mockDb, { date: day(-i), time: '20:00', mood_id: listMoods(mockDb)[0]!.id });
    for (let i = 1; i <= 6; i += 1) createEntry(mockDb, { date: day(-i), time: '20:00', mood_id: listMoods(mockDb)[0]!.id });
    await start();
    expect(scheduled()[0]![3]).toBe('Dein Selbstversuch ist fertig');
    createEntry(mockDb, { date: TODAY, time: '11:00', mood_id: listMoods(mockDb)[0]!.id });
    await latest();
    expect(scheduled()[0]![3]).toBe('Dein Ergebnis ist da');
    updateExperiment(mockDb, id, { dates: { start_date: day(-20), days: 42 } }, TODAY);
    expect(await latest()).toEqual([`experiment:${day(22)}`]);
  });

  it.each([
    ['a "no"', (id: number) => setExperimentDays(mockDb, TODAY, { [id]: false }, TODAY)],
    ['"Jetzt beenden"', (id: number) => void endExperiment(mockDb, id, TODAY)],
    ['deleting it', (id: number) => deleteExperiment(mockDb, id)],
    ['a look at the comparison', (id: number) => markExperimentSeen(mockDb, id)],
  ])('are cancelled by %s', async (_, stop) => {
    const { id } = add();
    await start();
    expect(keys()).toHaveLength(1);
    mockReminders.cancelAll.mockClear();
    stop(id);
    expect(await latest()).toEqual([]);
    expect(mockReminders.cancelAll).toHaveBeenCalledTimes(1);
  });

  it('need the permission, and never ask for it', async () => {
    mockGranted = false;
    add();
    await start();
    expect(mockReminders.schedule).not.toHaveBeenCalled();
    expect(mockReminders.requestPermission).not.toHaveBeenCalled();
    mockGranted = true;
    await comeBack();
    expect(keys()).toEqual([`experiment:${day(8)}`]);
  });
});

describe('letters', () => {
  it('are set without the daily reminder, on their own channel only, and say nothing of what is in them', async () => {
    const { id } = seal(day(0), day(365));
    await start();
    expect(mockReminders.createChannel.mock.calls).toEqual([['capsules', 'Post von dir']]);
    expect(scheduled()).toEqual([
      [`capsule:${id}`, new Date(2027, 11, 9, 18, 0).getTime(), 'capsules', 'Post von dir', 'Ein Brief vom 9. Dezember 2026 ist da.', `daylight://capsule/${id}`, '2027-12-09T18:00', null],
    ]);
  });

  it('leave the daily reminders as they are', async () => {
    updateSettings(mockDb, { reminder_enabled: true, reminder_time: '20:30' });
    await start();
    const before = [...scheduled()];
    expect(channels()).toEqual(['reminders']);
    mockReminders.schedule.mockClear();
    const { id } = seal(day(0), day(100));
    await refresh();
    expect(scheduled().slice(0, -1)).toEqual(before);
    expect(scheduled().at(-1)!.slice(0, 3)).toEqual([`capsule:${id}`, new Date(2027, 2, 19, 20, 30).getTime(), 'capsules']);
  });

  it('are set once the permission is granted in the system settings and the app comes back', async () => {
    mockGranted = false;
    seal(day(0), day(100));
    await start();
    expect(mockReminders.schedule).not.toHaveBeenCalled();
    expect(mockReminders.createChannel).not.toHaveBeenCalled();
    await comeBack();
    expect(mockReminders.schedule).not.toHaveBeenCalled();
    mockGranted = true;
    await comeBack();
    expect(scheduled()).toHaveLength(1);
  });

  it('are set right after a "Ja, bitte" the system grants, without leaving the app', async () => {
    mockGranted = false;
    seal(day(0), day(100));
    await start();
    mockReminders.requestPermission.mockImplementationOnce(async () => (mockGranted = true));
    await act(async () => expect(await requestCapsulePermission('Post von dir')).toBe('granted'));
    expect(scheduled()).toHaveLength(1);
    expect(channels()).toEqual(['capsules']);
  });

  it('report a refusal, also when asking fails', async () => {
    mockGranted = false;
    expect(await requestCapsulePermission('Post von dir')).toBe('denied');
    mockReminders.requestPermission.mockRejectedValueOnce(new Error('no activity'));
    expect(await requestCapsulePermission('Post von dir')).toBe('denied');
  });

  it('leave the plan and the screen once opened, put away or deleted', async () => {
    const [opened, deferred, deleted] = [1, 2, 3].map(() => seal(day(-30), day(0)));
    await start();
    expect(keys()).toEqual([opened, deferred, deleted].map((letter) => `capsule:${letter!.id}`));
    openCapsule(mockDb, opened!.id, TODAY);
    deferCapsule(mockDb, deferred!.id, TODAY);
    deleteCapsule(mockDb, deleted!.id);
    mockReminders.schedule.mockClear();
    mockReminders.cancelAll.mockClear();
    await refresh();
    expect(mockReminders.cancelAll).toHaveBeenCalledTimes(1);
    expect(mockReminders.schedule).not.toHaveBeenCalled();
    const dismissed = mockReminders.dismiss.mock.calls.map(([gone]) => gone);
    expect(dismissed).toContainEqual(expect.arrayContaining([`capsule:${opened!.id}`, `capsule:${deferred!.id}`]));
    expect(dismissed).toContainEqual([`capsule:${deleted!.id}`]);
  });

  it('leave the screen when a replace put another one under their id, and only then', async () => {
    const letter = seal(day(-30), day(0));
    await start();
    mockReminders.dismiss.mockClear();
    await refresh();
    expect(mockReminders.dismiss.mock.calls.flatMap(([gone]) => gone)).not.toContain(`capsule:${letter.id}`);
    mockDb.run("UPDATE time_capsules SET created_at = '2020-01-01T00:00:00.000Z'");
    await refresh();
    expect(mockReminders.dismiss.mock.calls.map(([gone]) => gone)).toContainEqual([`capsule:${letter.id}`]);
  });
});
