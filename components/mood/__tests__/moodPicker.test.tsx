import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import type { Mood } from '@/db/schema';

import { MoodPicker } from '../MoodPicker';

jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: () => false }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => () => null);
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({ router: {}, usePathname: () => '/' }));
jest.mock('@/db/client', () => ({ getDb: () => null, DATABASE_NAME: 'test.db' }));

const moods = (n: number) =>
  Array.from({ length: n }, (_, index) => ({ id: index + 1, label: `M${index + 1}`, level: 5 - (index % 5), icon: 'emoticon', sort_order: index, archived: false }) as Mood);

const layout = async (n: number) => {
  await render(<MoodPicker moods={moods(n)} selected={n} onPick={() => undefined} />);
  const items = screen.getAllByRole('radio');
  expect(items).toHaveLength(n);
  expect(items.at(-1)!.props.accessibilityState.selected).toBe(true);
  const row = StyleSheet.flatten((screen.toJSON() as unknown as { props: { style: object } }).props.style) as { flexWrap?: string };
  const styles = items.map((item) => StyleSheet.flatten(item.props.style) as { flex?: number; width?: string });
  return { wrap: row.flexWrap, flex: styles[0]!.flex, widths: [...new Set(styles.map((style) => style.width))] };
};

describe('MoodPicker', () => {
  it.each([1, 5])('shares one row between %i moods', async (n) => {
    expect(await layout(n)).toEqual({ wrap: undefined, flex: 1, widths: [undefined] });
  });

  it.each([6, 12])('wraps %i moods into columns of the same width, five to a row', async (n) => {
    const { wrap, flex, widths } = await layout(n);
    expect({ wrap, flex }).toEqual({ wrap: 'wrap', flex: undefined });
    expect(widths).toHaveLength(1);
    const width = parseFloat(widths[0]!);
    expect(width * 5).toBeLessThan(100);
    expect(width * 6).toBeGreaterThan(100);
  });
});
