import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';

import '@/lib/i18n';
import type { Database } from '@/db';
import { createEntry, createMood, getMood, listMoods, updateMood } from '@/db/repositories';
import { createTestDb } from '@/db/testDb';
import { useDataVersion } from '@/lib/store/dataVersion';

import MoodScreen from '../../../app/more/mood/[id]';
import MoodsScreen from '../../../app/more/moods';

/** The pages under "Mehr" that rename, move and archive moods. */
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: () => false }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => () => null);
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
  usePathname: () => '/more/moods',
}));
let mockDb: Database | null = null;
jest.mock('@/db/client', () => ({ getDb: () => mockDb, DATABASE_NAME: 'test.db' }));

type AlertButton = { text?: string; onPress?: () => void };
let alert: jest.SpyInstance;
let db: Database;
let gut: number;

beforeEach(() => {
  jest.clearAllMocks();
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  db = createTestDb();
  mockDb = db;
  gut = listMoods(db)[1]!.id;
  useDataVersion.getState().bump();
});
afterEach(() => alert.mockRestore());

const open = async (id: number) => {
  mockParams = { id: String(id) };
  await render(<MoodScreen />);
};
const rename = async (from: string, to: string) => {
  await act(async () => fireEvent.changeText(screen.getByDisplayValue(from), to));
  await act(async () => fireEvent(screen.getByDisplayValue(to), 'blur'));
};
const pickLevel = (level: number) => act(async () => fireEvent.press(screen.getByRole('radio', { name: String(level) })));
const answer = (text: string) => act(async () => (alert.mock.calls.at(-1)![2] as AlertButton[]).find((button) => button.text === text)!.onPress?.());

describe('the list of moods', () => {
  it('shows level and use, the archived ones apart, and opens a mood', async () => {
    createEntry(db, { date: '2026-03-01', time: '20:00', mood_id: gut });
    updateMood(db, listMoods(db)[2]!.id, { archived: true });
    await render(<MoodsScreen />);
    expect(screen.getByText('Stufe 4, 1 Eintrag')).toBeTruthy();
    const page = JSON.stringify(screen.toJSON());
    expect(page.indexOf('ARCHIVIERT')).toBeGreaterThan(page.indexOf('"Mies"'));
    expect(page.indexOf('"Ok"')).toBeGreaterThan(page.indexOf('ARCHIVIERT'));
    await act(async () => fireEvent.press(screen.getByText('Gut')));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/more/mood/[id]', params: { id: String(gut) } });
  });
});

describe('the page of a mood', () => {
  it('renames it', async () => {
    await open(gut);
    await rename('Gut', 'Prima');
    expect(getMood(db, gut)?.label).toBe('Prima');
    expect(alert).not.toHaveBeenCalled();
  });

  it('refuses a name another mood of the level stands for and puts the old one back', async () => {
    const custom = createMood(db, { label: 'Zufrieden', level: 4 });
    await open(custom.id);
    await rename('Zufrieden', 'Good');
    expect(alert.mock.calls[0]![0]).toBe('Auf Stufe 4 gibt es schon „Gut“');
    expect(getMood(db, custom.id)?.label).toBe('Zufrieden');
    expect(screen.getByDisplayValue('Zufrieden')).toBeTruthy();
  });

  it('changes the level only after the confirmation', async () => {
    await open(gut);
    await pickLevel(4);
    expect(alert).not.toHaveBeenCalled();
    await pickLevel(2);
    expect(alert.mock.calls[0]![0]).toBe('Stufe 2 für „Gut“?');
    expect(alert.mock.calls[0]![1]).toContain('auch die alten');
    const { version } = useDataVersion.getState();
    await answer('Abbrechen');
    await pickLevel(3);
    expect(useDataVersion.getState().version).toBe(version);
    expect(getMood(db, gut)?.level).toBe(4);
    await pickLevel(2);
    await answer('Stufe ändern');
    expect(getMood(db, gut)?.level).toBe(2);
    expect(screen.getByRole('radio', { name: '2' }).props.accessibilityState.selected).toBe(true);
  });

  it('refuses a level where the name is taken without asking first', async () => {
    const custom = createMood(db, { label: 'Good', level: 3 });
    await open(custom.id);
    await pickLevel(4);
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0]![0]).toBe('Auf Stufe 4 gibt es schon „Gut“');
    expect(getMood(db, custom.id)?.level).toBe(3);
  });

  it('archives and brings back, but never the last one', async () => {
    await open(gut);
    const toggle = (on: boolean) => act(async () => fireEvent(screen.getByLabelText('Archivieren'), 'valueChange', on));
    await toggle(true);
    expect(getMood(db, gut)?.archived).toBe(true);
    await toggle(false);
    expect(getMood(db, gut)?.archived).toBe(false);
    for (const mood of listMoods(db)) if (mood.id !== gut) updateMood(db, mood.id, { archived: true });
    await toggle(true);
    expect(alert.mock.calls[0]![0]).toBe('Mindestens eine Stimmung muss bleiben');
    expect(getMood(db, gut)?.archived).toBe(false);
  });

  it('says so when the mood is gone', async () => {
    await open(9999);
    expect(screen.queryByRole('radio')).toBeNull();
  });
});
