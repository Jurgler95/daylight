import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import '@/lib/i18n';
import type { Database } from '@/db';
import { createEntry, listMoods } from '@/db/repositories';
import { createTestDb } from '@/db/testDb';
import { addDaysToDateString, type DateString } from '@/lib/dates';
import { useDataVersion } from '@/lib/store/dataVersion';
import { useSettingsStore } from '@/lib/store/settingsStore';

import { SummaryCard } from '../SummaryCard';

/** The card on "Heute" (E3, E10): when it comes, and that opening or putting it away keeps it away. */
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: () => false }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => () => null);
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
let mockDb: Database | null = null;
jest.mock('@/db/client', () => ({ getDb: () => mockDb, DATABASE_NAME: 'test.db' }));

const MONTH = 'Deine November-Zusammenfassung ist fertig';

/** Ten days with an entry in November 2026. */
function diary() {
  mockDb = createTestDb();
  const mood = listMoods(mockDb)[1]!.id;
  for (let i = 0; i < 10; i++) createEntry(mockDb, { date: addDaysToDateString('2026-11-05' as DateString, i), time: '20:00', mood_id: mood });
  useDataVersion.getState().bump();
  useSettingsStore.getState().load();
}

describe('SummaryCard', () => {
  beforeEach(() => {
    jest.mocked(router.push).mockClear();
    diary();
  });

  it('comes in the first two weeks of the month after', async () => {
    await render(<SummaryCard today={'2026-12-03' as DateString} />);
    expect(screen.getByText(MONTH)).toBeTruthy();
  });

  it('stays away after the 14th and before the month is over', async () => {
    await render(<SummaryCard today={'2026-12-15' as DateString} />);
    expect(screen.queryByText(MONTH)).toBeNull();
    await render(<SummaryCard today={'2026-11-29' as DateString} />);
    expect(screen.queryByText(MONTH)).toBeNull();
  });

  it('names the year from 20 December', async () => {
    const mood = listMoods(mockDb!)[1]!.id;
    for (let i = 0; i < 30; i++) createEntry(mockDb!, { date: addDaysToDateString('2026-03-01' as DateString, i), time: '20:00', mood_id: mood });
    useDataVersion.getState().bump();
    await render(<SummaryCard today={'2026-12-21' as DateString} />);
    expect(screen.getByText('Deine Jahres-Zusammenfassung 2026 ist fertig')).toBeTruthy();
  });

  it('opens the summary and does not come back for it', async () => {
    await render(<SummaryCard today={'2026-12-03' as DateString} />);
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Ansehen' })));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/summary/[key]', params: { key: '2026-11' } });
    expect(useSettingsStore.getState().settings?.summary_seen).toBe('2026-11');
    expect(screen.queryByText(MONTH)).toBeNull();
  });

  it('goes away when put away', async () => {
    await render(<SummaryCard today={'2026-12-03' as DateString} />);
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Ausblenden' })));
    expect(router.push).not.toHaveBeenCalled();
    expect(useSettingsStore.getState().settings?.summary_seen).toBe('2026-11');
    expect(screen.queryByText(MONTH)).toBeNull();
  });

  it('never comes while the summaries are turned off', async () => {
    useSettingsStore.getState().update({ summaries_enabled: false });
    await render(<SummaryCard today={'2026-12-03' as DateString} />);
    expect(screen.queryByText(MONTH)).toBeNull();
  });
});
