import { render, screen } from '@testing-library/react-native';

import '@/lib/i18n';
import type { TrendItem } from '@/lib/insights';

import { TrendsCard } from '../TrendsCard';

/** The mood shift on "Einblicke" with and without the days above and below the usual range. */
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => () => null);
jest.mock('@/db/client', () => ({ getDb: () => null, DATABASE_NAME: 'test.db' }));

const shift: TrendItem = {
  subject: { kind: 'mood' },
  run: null,
  shift: { direction: 'up', recent: 4.2, before: 3.8 },
  usual: { recent: { above: 5, below: 1, days: 28 }, before: { above: 8, below: 10, days: 84 } },
  usualShift: null,
  turningPoint: null,
};

describe('TrendsCard', () => {
  it('shows the shares above and below the usual range for both stretches', async () => {
    await render(<TrendsCard trends={[shift]} onOpen={jest.fn()} />);
    expect(screen.getByText('Letzte 4 Wochen 4,2, im Vierteljahr davor 3,8')).toBeTruthy();
    expect(screen.getByText('Über deinem üblichen Bereich 18 % statt 10 %, darunter 4 % statt 12 %')).toBeTruthy();
  });

  it('leaves the line out without a usual range', async () => {
    await render(<TrendsCard trends={[{ ...shift, usual: null }]} onOpen={jest.fn()} />);
    expect(screen.getByText('Letzte 4 Wochen 4,2, im Vierteljahr davor 3,8')).toBeTruthy();
    expect(screen.queryByText(/üblichen Bereich/)).toBeNull();
  });

  it('names days outside the usual range that moved while the mean stayed', async () => {
    await render(<TrendsCard trends={[{ ...shift, shift: null, usualShift: 'mixed' }]} onOpen={jest.fn()} />);
    expect(screen.getByText('Stimmung: im Schnitt gleich, aber anders verteilt')).toBeTruthy();
    expect(screen.getByText('Über deinem üblichen Bereich 18 % statt 10 %, darunter 4 % statt 12 %')).toBeTruthy();
    expect(screen.queryByText(/Letzte 4 Wochen/)).toBeNull();
  });
});
