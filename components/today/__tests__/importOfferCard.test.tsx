import { act, fireEvent, render, screen } from '@testing-library/react-native';

import '@/lib/i18n';
import type { Database } from '@/db';
import { createEntry } from '@/db/repositories/entries';
import { createTestDb } from '@/db/testDb';
import { today } from '@/lib/dates';
import { useDataVersion } from '@/lib/store/dataVersion';

import { ImportOfferCard } from '../ImportOfferCard';

/** The offer on "Heute" to bring an old journal over: only while the journal is empty. */
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: () => false }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => () => null);
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
const mockPick = jest.fn(async () => undefined);
jest.mock('@/lib/export/useDataTransfer', () => ({ useDataTransfer: () => ({ pickImport: mockPick }) }));
let mockDb: Database | null = null;
jest.mock('@/db/client', () => ({ getDb: () => mockDb, DATABASE_NAME: 'test.db' }));

describe('ImportOfferCard', () => {
  beforeEach(() => {
    mockDb = createTestDb();
    mockPick.mockClear();
    useDataVersion.getState().bump();
  });

  it('opens the import while the journal is empty', async () => {
    await render(<ImportOfferCard />);
    expect(screen.getByText('Du kommst von einer anderen App?')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Tagebuch übernehmen' })));
    expect(mockPick).toHaveBeenCalledTimes(1);
  });

  it('goes with the first entry', async () => {
    createEntry(mockDb!, { date: today(), time: '20:30', mood_id: 2 });
    await render(<ImportOfferCard />);
    expect(screen.queryByText('Du kommst von einer anderen App?')).toBeNull();
  });
});
