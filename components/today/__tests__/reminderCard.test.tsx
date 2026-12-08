import { act, fireEvent, render, screen } from '@testing-library/react-native';

import '@/lib/i18n';
import type { Database } from '@/db';
import { createEntry, listMoods } from '@/db/repositories';
import { createTestDb } from '@/db/testDb';
import { useDataVersion } from '@/lib/store/dataVersion';
import { useOverlayStore } from '@/lib/store/overlays';
import { useSettingsStore } from '@/lib/store/settingsStore';

import { ReminderCard } from '../ReminderCard';

/** The second and last offer of the reminder on "Heute". */
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: () => false }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => () => null);
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, usePathname: () => '/' }));
let mockDb: Database | null = null;
jest.mock('@/db/client', () => ({ getDb: () => mockDb, DATABASE_NAME: 'test.db' }));
const mockRequest = jest.fn<Promise<boolean>, [string]>();
jest.mock('@/lib/notifications/client', () => ({
  ...jest.requireActual('@/lib/notifications/client'),
  notificationsAvailable: () => true,
  requestPermission: (name: string) => mockRequest(name),
}));

const TITLE = '3 Tage dabei. Abends kurz erinnern?';
const settings = () => useSettingsStore.getState().settings!;

function diary(days: number) {
  const mood = listMoods(mockDb!)[0]!.id;
  for (let day = 1; day <= days; day++) createEntry(mockDb!, { date: `2026-12-0${day}`, time: '20:00', mood_id: mood });
  useDataVersion.getState().bump();
}

describe('reminder card on "Heute"', () => {
  beforeEach(() => {
    mockRequest.mockReset();
    useOverlayStore.setState({ waiting: [], celebration: null, chipPulse: null });
    mockDb = createTestDb();
    useSettingsStore.getState().load();
    useSettingsStore.getState().update({ reminder_prompt_done: true });
  });

  it('comes after three days with an entry to whoever said "Später" to the sheet', async () => {
    diary(2);
    const view = await render(<ReminderCard />);
    expect(screen.queryByText(TITLE)).toBeNull();
    await act(async () => diary(3));
    view.rerender(<ReminderCard />);
    expect(screen.getByText(TITLE)).toBeTruthy();
    expect(screen.getByText('Eine Nachricht um 20:30, wenn der Tag noch keinen Eintrag hat. Die Uhrzeit lässt sich später ändern.')).toBeTruthy();
  });

  it('"Nicht jetzt" puts it away for good', async () => {
    diary(3);
    await render(<ReminderCard />);
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Nicht jetzt' })));
    expect(screen.queryByText(TITLE)).toBeNull();
    expect(settings()).toMatchObject({ reminder_card_done: true, reminder_enabled: false });
  });

  it('"Erinnern" switches the reminder on once the permission is granted', async () => {
    mockRequest.mockResolvedValue(true);
    diary(3);
    await render(<ReminderCard />);
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Erinnern' })));
    expect(settings()).toMatchObject({ reminder_enabled: true, reminder_time: '20:30', reminder_yesterday_enabled: true, reminder_card_done: true });
    expect(screen.queryByText(TITLE)).toBeNull();
  });

  it('waits while a sheet or the star message is up', async () => {
    diary(3);
    useOverlayStore.setState({ waiting: ['stars'] });
    await render(<ReminderCard />);
    expect(screen.queryByText(TITLE)).toBeNull();
  });
});
