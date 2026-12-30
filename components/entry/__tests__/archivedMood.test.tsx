import { act, fireEvent, render, screen } from '@testing-library/react-native';

import '@/lib/i18n';
import { EntryEditor } from '@/components/entry/EntryEditor';
import type { Database } from '@/db';
import { createEntry, listMoods, updateMood } from '@/db/repositories';
import { createTestDb } from '@/db/testDb';
import type { DateString } from '@/lib/dates';
import { useDataVersion } from '@/lib/store/dataVersion';
import { useSettingsStore } from '@/lib/store/settingsStore';

/** An old entry keeps showing its mood after that mood was archived. */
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

const picked = () => screen.getAllByRole('radio').filter((item) => item.props.accessibilityState.selected).map((item) => item.props.accessibilityLabel);

it('an old entry shows its archived mood as picked and can go back to it, a new entry does not offer it', async () => {
  const { id } = createEntry(db, { date: '2026-09-20', time: '20:00', mood_id: mood });
  updateMood(db, mood, { archived: true });
  useDataVersion.getState().bump();
  await render(<EntryEditor target={{ kind: 'edit', id }} />);
  expect(picked()).toEqual(['Gut']);
  await act(async () => fireEvent.press(screen.getByLabelText('Super')));
  expect(picked()).toEqual(['Super']);
  await act(async () => fireEvent.press(screen.getByLabelText('Gut')));
  expect(picked()).toEqual(['Gut']);

  await render(<EntryEditor target={{ kind: 'new', date: '2026-09-26' as DateString, moodId: null }} />);
  expect(screen.queryByLabelText('Gut')).toBeNull();
});
