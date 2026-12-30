import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Platform } from 'react-native';

import '@/lib/i18n';
import { EntryEditor } from '@/components/entry/EntryEditor';
import type { Database } from '@/db';
import { createEntry, listMoods } from '@/db/repositories';
import { createTestDb } from '@/db/testDb';
import type { DateString } from '@/lib/dates';
import { useDataVersion } from '@/lib/store/dataVersion';
import { useSettingsStore } from '@/lib/store/settingsStore';

/** The head of the entry editor names the day whenever the entry is not for today. */
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native-keyboard-controller', () => {
  const { ScrollView } = require('react-native');
  return { KeyboardAwareScrollView: ScrollView };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => () => null);
jest.mock('@react-native-community/datetimepicker', () => ({ __esModule: true, DateTimePickerAndroid: { open: jest.fn() }, default: () => null }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
  usePathname: () => '/',
  useNavigation: () => ({ isFocused: () => true, dispatch: jest.fn() }),
}));
jest.mock('expo-router/react-navigation', () => ({
  usePreventRemove: () => undefined,
}));
let mockDb: Database | null = null;
jest.mock('@/db/client', () => ({ getDb: () => mockDb, DATABASE_NAME: 'test.db' }));
jest.mock('@/lib/dates/useToday', () => ({ useToday: () => '2026-09-26' }));

let db: Database;
let mood: number;

beforeEach(() => {
  jest.clearAllMocks();
  db = createTestDb();
  mockDb = db;
  mood = listMoods(db)[1]!.id;
  useDataVersion.getState().bump();
  useSettingsStore.getState().load();
});

const day = (value: string) => value as DateString;
/** The day in the head comes before the mood picker, the one in the date row far below it. */
const headDay = () => {
  const page = JSON.stringify(screen.toJSON());
  return page.slice(0, page.indexOf('radiogroup')).match(/(?:[A-Z][a-z]+, )?\d+\. [A-Z][a-z]+(?: \d{4})?/)?.[0] ?? null;
};
const editEntry = (date: string) => ({ kind: 'edit' as const, id: createEntry(db, { date, time: '20:00', mood_id: mood }).id });

describe('the day in the head of the entry editor', () => {
  it('stays away for today, for a new entry and an existing one', async () => {
    await render(<EntryEditor target={{ kind: 'new', date: day('2026-09-26'), moodId: null }} />);
    expect(screen.getByRole('header', { name: 'Neuer Eintrag' })).toBeTruthy();
    expect(headDay()).toBeNull();
    await render(<EntryEditor target={editEntry('2026-09-26')} />);
    expect(headDay()).toBeNull();
  });

  it('names another day, with the year when it is not this one', async () => {
    await render(<EntryEditor target={{ kind: 'new', date: day('2026-09-25'), moodId: null }} />);
    expect(headDay()).toBe('Freitag, 25. September');
    await render(<EntryEditor target={editEntry('2026-09-01')} />);
    expect(headDay()).toBe('Dienstag, 1. September');
    await render(<EntryEditor target={editEntry('2025-09-01')} />);
    expect(headDay()).toBe('1. September 2025');
  });

  it('follows the date row', async () => {
    const os = Platform.OS;
    Platform.OS = 'android';
    try {
      await render(<EntryEditor target={{ kind: 'new', date: day('2026-09-25'), moodId: null }} />);
      await act(async () => fireEvent.press(screen.getAllByText('Freitag, 25. September').at(-1)!));
      const { onChange } = (DateTimePickerAndroid.open as jest.Mock).mock.calls.at(-1)![0];
      await act(async () => onChange({ type: 'set' }, new Date(2026, 8, 26, 12)));
      expect(headDay()).toBeNull();
    } finally {
      Platform.OS = os;
    }
  });
});
