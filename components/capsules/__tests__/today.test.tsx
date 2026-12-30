import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';

import '@/lib/i18n';
import type { Database } from '@/db';
import { createActivity, createEntry, createGroup, createTurningPoint, listMoods, setPlannedActivities } from '@/db/repositories';
import { listCapsules, openCapsule, sealCapsule } from '@/db/repositories/capsules';
import { createTestDb } from '@/db/testDb';
import type { CalendarMarker } from '@/lib/calendar/dayLabel';
import { addDaysToDateString, type DateString } from '@/lib/dates';
import { useDataVersion } from '@/lib/store/dataVersion';
import { useSelectedDayStore } from '@/lib/store/selectedDay';
import { useSettingsStore } from '@/lib/store/settingsStore';

import CalendarScreen from '../../../app/(tabs)/calendar';
import TodayScreen from '../../../app/(tabs)/index';
import TurningPointDetailScreen from '../../../app/turning/[id]';
import { DayGlyph } from '../../calendar/DayGlyph';
import { WeekRow } from '../../calendar/WeekRow';
import { ClosingCard } from '../../summary/sections';

/** Letters in the calendar and on "Heute", and the places that offer to write one. */
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: () => false }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => () => null);
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => mockParams,
  useIsFocused: () => true,
}));
jest.mock('@/modules/daylight-reminders', () => ({ __esModule: true, default: { hasPermission: async () => false, createChannel: jest.fn(), cancelAll: jest.fn(), schedule: jest.fn(), dismiss: jest.fn() } }));
jest.mock('../../summary/share', () => ({ ShareButton: () => null }));
jest.mock('../MiniEnvelope', () => ({
  MiniEnvelope: ({ open }: { open?: boolean }) => {
    const { View } = require('react-native');
    return <View testID={open ? 'envelope-open' : 'envelope-closed'} />;
  },
}));
// The list draws only its first months in a test, so it starts with the current one.
jest.mock('@/lib/calendar/monthGrid', () => {
  const actual = jest.requireActual('@/lib/calendar/monthGrid');
  return { ...actual, monthsBetween: (from: string, to: string) => actual.monthsBetween(from, to).slice(-4) };
});
let mockDb: Database | null = null;
jest.mock('@/db/client', () => ({ getDb: () => mockDb, DATABASE_NAME: 'test.db' }));
let mockToday = '2027-02-10';
jest.mock('@/lib/dates/useToday', () => ({ useToday: () => mockToday }));

const day = (date: string) => date as DateString;
const NEW_YEAR = 'Ein Brief ins neue Jahr?';
const WRITE = 'Einen Brief an dich schreiben';
const LATER = 'Später lesen';
const SECRET = /Geheim/;

function seal(open_on: string, written = '2026-06-01') {
  const capsule = sealCapsule(mockDb!, { body: 'Geheimer Brief', open_on, predictions: ['Geheim?'], questions: [], photos: [] }, day(written));
  useDataVersion.getState().bump();
  return capsule;
}
function diary(from: string, days: number) {
  const mood = listMoods(mockDb!)[1]!.id;
  for (let i = 0; i < days; i++) createEntry(mockDb!, { date: addDaysToDateString(day(from), i), time: '20:00', mood_id: mood });
  useDataVersion.getState().bump();
}
const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => act(async () => fireEvent.press(button(name)));

beforeEach(() => {
  mockDb = createTestDb();
  mockToday = '2027-02-10';
  mockParams = {};
  useDataVersion.getState().bump();
  useSettingsStore.getState().load();
  useSelectedDayStore.setState({ picked: null });
  jest.clearAllMocks();
});

describe('the calendar', () => {
  it('shows a letter on its day right after it was sealed, with a legend, and the day strip does not', async () => {
    await render(<CalendarScreen />);
    expect(screen.queryByText('Brief an dich')).toBeNull();
    await act(async () => void seal('2027-02-20', '2027-02-10'));
    expect(button('Samstag, 20. Februar, Brief öffnet')).toBeTruthy();
    expect(screen.getByText('Brief an dich')).toBeTruthy();

    await render(<TodayScreen />);
    expect(screen.queryByLabelText(/Brief öffnet/)).toBeNull();
    expect(screen.queryByTestId('envelope-closed')).toBeNull();
  });

  it('explains no envelope that lies beyond the last month', async () => {
    seal('2027-06-01');
    await render(<CalendarScreen />);
    expect(screen.queryByText('Brief an dich')).toBeNull();
  });

  it('shows it next to a plan on the same day', async () => {
    const activity = createActivity(mockDb!, { group_id: createGroup(mockDb!, 'Draußen').id, name: 'Spazieren', icon: 'walk' });
    setPlannedActivities(mockDb!, '2027-02-20', [activity.id]);
    seal('2027-02-20');
    await render(<CalendarScreen />);
    const cell = button(`Samstag, 20. Februar, geplant: ${activity.name}, Brief öffnet`);
    expect(within(cell).getByTestId('envelope-closed')).toBeTruthy();
  });

  it('draws it next to an outlook, a mood and on an empty day, closed before open', async () => {
    const outlook: CalendarMarker = { outlook: { level: 4, icon: 'emoticon-happy-outline' }, planned: [] };
    const mood: CalendarMarker = { level: 4, icon: 'emoticon-happy-outline', count: 1 };
    for (const [marker, isFuture] of [[outlook, true], [mood, false], [undefined, true], [undefined, false]] as const) {
      await render(<DayGlyph marker={marker} letters={{ closed: true, opened: true }} isToday={false} isFuture={isFuture} dayOfMonth={3} />);
      expect(screen.getAllByTestId('envelope-closed')).toHaveLength(1);
      await render(<DayGlyph marker={marker} letters={{ closed: false, opened: true }} isToday={false} isFuture={isFuture} dayOfMonth={3} />);
      expect(screen.getAllByTestId('envelope-open')).toHaveLength(1);
    }
  });

  it('redraws a week when only its letters changed', async () => {
    const same = {
      week: [{ date: day('2027-02-20'), dayOfMonth: 20, inMonth: true }],
      markers: new Map(),
      today: day('2027-02-10'),
      label: () => 'Tag',
      onSelectDay: () => undefined,
    } as const;
    const view = await render(<WeekRow {...same} letters={new Map()} />);
    expect(screen.queryByTestId('envelope-closed')).toBeNull();
    await view.rerender(<WeekRow {...same} letters={new Map([['2027-02-20', { closed: true, opened: false }]])} />);
    expect(screen.getByTestId('envelope-closed')).toBeTruthy();
  });
});

describe('the day of a letter on "Heute"', () => {
  it('shows it ahead without content and opens it', async () => {
    const { id } = seal('2027-02-20');
    useSelectedDayStore.setState({ picked: day('2027-02-20'), pickedOn: day(mockToday) });
    await render(<TodayScreen />);
    await press('Brief vom 1. Juni 2026, Öffnet am 20. Februar 2027');
    expect(router.push).toHaveBeenCalledWith({ pathname: '/capsule/[id]', params: { id: String(id) } });
    expect(JSON.stringify(screen.toJSON())).not.toMatch(SECRET);
  });

  it('says that it was opened, on the day it was meant for', async () => {
    openCapsule(mockDb!, seal('2027-02-05').id, day('2027-02-08'), '2027-02-08T12:00:00.000Z');
    useDataVersion.getState().bump();
    useSelectedDayStore.setState({ picked: day('2027-02-05'), pickedOn: day(mockToday) });
    await render(<TodayScreen />);
    expect(button('Brief vom 1. Juni 2026, Geöffnet am 8. Februar 2027')).toBeTruthy();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(SECRET);
  });
});

describe('"Post von dir"', () => {
  it('comes on the day, once, and opens the letter', async () => {
    const { id } = seal('2027-02-10');
    await render(<TodayScreen />);
    expect(screen.getByText('Post von dir')).toBeTruthy();
    expect(screen.getByText('Ein Brief vom 1. Juni 2026 ist da.')).toBeTruthy();
    // The same letter does not stand there a second time as the card of its day.
    expect(screen.queryByText('Brief vom 1. Juni 2026')).toBeNull();
    await press('Öffnen');
    expect(router.push).toHaveBeenCalledWith({ pathname: '/capsule/[id]', params: { id: String(id) } });
    expect(JSON.stringify(screen.toJSON())).not.toMatch(SECRET);
  });

  it('stays away before the day, once opened and on any other day', async () => {
    seal('2027-02-11');
    openCapsule(mockDb!, seal('2027-02-09').id, day('2027-02-10'));
    await render(<TodayScreen />);
    expect(screen.queryByText('Post von dir')).toBeNull();
    await act(async () => {
      seal('2027-02-08');
      useSelectedDayStore.setState({ picked: day('2027-02-07'), pickedOn: day(mockToday) });
    });
    await render(<TodayScreen />);
    expect(screen.queryByText('Post von dir')).toBeNull();
  });

  it('is put away by "Später lesen" and leaves the letter on its day', async () => {
    seal('2027-02-10');
    await render(<TodayScreen />);
    await press(LATER);
    expect(screen.queryByText('Post von dir')).toBeNull();
    expect(listCapsules(mockDb!)).toMatchObject([{ opened_at: null, deferred: true }]);
    expect(button('Brief vom 1. Juni 2026, Bereit zum Öffnen')).toBeTruthy();
  });

  it('is one card for several, leads to the list and puts all away', async () => {
    ['2027-02-01', '2027-02-05', '2027-02-10'].forEach((date) => seal(date));
    await render(<TodayScreen />);
    expect(screen.getByText('3 Briefe von dir sind da')).toBeTruthy();
    await press('Öffnen');
    expect(router.push).toHaveBeenCalledWith('/more/capsules');
    await press(LATER);
    expect(screen.queryByText('3 Briefe von dir sind da')).toBeNull();
    expect(listCapsules(mockDb!).every((capsule) => capsule.opened_at === null && capsule.deferred)).toBe(true);
  });
});

describe('"Ein Brief ins neue Jahr?"', () => {
  it('comes from 26 December to 6 January and names the year and the day', async () => {
    diary('2026-11-01', 10);
    for (const [today, shown] of [['2026-12-25', false], ['2026-12-26', true], ['2027-01-06', true], ['2027-01-07', false]] as const) {
      mockToday = today;
      await render(<TodayScreen />);
      expect(screen.queryAllByText(NEW_YEAR)).toHaveLength(shown ? 1 : 0);
      if (shown) expect(screen.getByText('Was wünschst du dir für 2027? Schreib es dir auf und lies es am 1. Januar 2028 wieder.')).toBeTruthy();
    }
  });

  it('put away in December, it stays away in January', async () => {
    diary('2026-11-01', 10);
    mockToday = '2026-12-30';
    await render(<TodayScreen />);
    await press('Ausblenden');
    expect(screen.queryByText(NEW_YEAR)).toBeNull();
    mockToday = '2027-01-02';
    await render(<TodayScreen />);
    expect(screen.queryByText(NEW_YEAR)).toBeNull();
  });

  it('is settled by a letter sealed in these days', async () => {
    diary('2026-11-01', 10);
    mockToday = '2026-12-30';
    seal('2028-01-01', '2026-12-30');
    useSettingsStore.getState().load();
    await render(<TodayScreen />);
    expect(screen.queryByText(NEW_YEAR)).toBeNull();
  });

  it('never comes in the first week', async () => {
    diary('2026-12-20', 6);
    mockToday = '2026-12-28';
    await render(<TodayScreen />);
    expect(screen.queryByText(NEW_YEAR)).toBeNull();
  });
});

describe('the quiet row', () => {
  it('stands in "Rückblick" only with an entry a year ago', async () => {
    diary('2027-01-20', 20);
    await render(<TodayScreen />);
    expect(screen.getByText('Rückblick')).toBeTruthy();
    expect(screen.queryByText(WRITE)).toBeNull();
    await act(async () => diary('2026-02-10', 1));
    await press(WRITE);
    expect(router.push).toHaveBeenCalledWith('/capsule/new');
  });

  it('leaves the offer to the card of the new year while that one stands there', async () => {
    diary('2025-12-28', 10);
    mockToday = '2026-12-28';
    await render(<TodayScreen />);
    expect(screen.getByText('Rückblick')).toBeTruthy();
    expect(screen.queryByText(WRITE)).toBeNull();
    await press('Ausblenden');
    expect(screen.getByText(WRITE)).toBeTruthy();
  });

  it('stays away in the first week', async () => {
    diary('2026-02-10', 6);
    await render(<TodayScreen />);
    expect(screen.getByText('Rückblick')).toBeTruthy();
    expect(screen.queryByText(WRITE)).toBeNull();
  });

  it('stands on a turning point only right after it was set', async () => {
    diary('2027-01-20', 20);
    const { id } = createTurningPoint(mockDb!, { date: day('2027-02-01'), title: 'Neue Stelle' });
    useDataVersion.getState().bump();
    mockParams = { id: String(id) };
    await render(<TurningPointDetailScreen />);
    expect(screen.queryByText(WRITE)).toBeNull();
    mockParams = { id: String(id), fresh: '1' };
    await render(<TurningPointDetailScreen />);
    expect(screen.getByText(WRITE)).toBeTruthy();
  });

  it('ends the summary of a year, not of a month, and not in the first week', async () => {
    const year = { kind: 'year', key: '2026', year: 2026, from: '2026-01-01', to: '2026-12-31' };
    const month = { kind: 'month', key: '2026-11', year: 2026, from: '2026-11-01', to: '2026-11-30' };
    const stats = { days: 9, entries: 9, photos: 0, words: 0 };
    const closing = (period: typeof year) => <ClosingCard summary={{ kind: period.kind, period, stats } as never} today={day('2027-02-10')} />;
    await render(closing(year));
    expect(screen.queryByText(WRITE)).toBeNull();
    await act(async () => diary('2027-01-20', 20));
    expect(screen.getByText(WRITE)).toBeTruthy();
    await render(closing(month));
    expect(screen.queryByText(WRITE)).toBeNull();
  });
});
