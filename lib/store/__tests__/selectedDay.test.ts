import { act, renderHook } from '@testing-library/react-native';

import type { DateString } from '@/lib/dates';

import { useSelectedDay, useSelectedDayStore } from '../selectedDay';

const day = (value: string) => value as DateString;

beforeEach(() => useSelectedDayStore.getState().pick(null));

describe('the day "Heute" shows', () => {
  it('keeps a tapped day for the rest of the day and gives it up at midnight', async () => {
    const { result, rerender } = await renderHook(({ today }: { today: DateString }) => useSelectedDay(today), { initialProps: { today: day('2026-12-29') } });
    await act(async () => result.current[1](day('2026-12-28')));
    await rerender({ today: day('2026-12-29') });
    expect(result.current[0]).toBe('2026-12-28');
    await rerender({ today: day('2026-12-30') });
    expect(result.current[0]).toBe('2026-12-30');
  });

  it('shows a day picked after midnight, also when "Heute" was out of sight meanwhile', async () => {
    useSelectedDayStore.getState().pick(day('2026-12-28'), day('2026-12-29'));
    useSelectedDayStore.getState().pick(day('2026-12-27'), day('2026-12-30'));
    const { result } = await renderHook(() => useSelectedDay(day('2026-12-30')));
    expect(result.current[0]).toBe('2026-12-27');
  });
});
