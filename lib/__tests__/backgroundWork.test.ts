import { runInSlices, WORK_PAUSE_MS, WORK_SLICE_MS } from '../backgroundWork';

describe('runInSlices', () => {
  let now = 0;
  let clock: jest.SpyInstance;
  beforeEach(() => {
    jest.useFakeTimers();
    now = 0;
    clock = jest.spyOn(performance, 'now').mockImplementation(() => now);
  });
  afterEach(() => {
    clock.mockRestore();
    jest.useRealTimers();
  });

  it('does a slice at a time and leaves the thread alone in between', () => {
    let steps = 0;
    runInSlices(
      () => {
        steps += 1;
        now += WORK_SLICE_MS / 2;
        return steps === 5;
      },
      () => false,
    );
    // Never within the call: that would hold up the screen that asked.
    expect(steps).toBe(0);
    jest.advanceTimersByTime(0);
    expect(steps).toBe(2);
    jest.advanceTimersByTime(WORK_PAUSE_MS - 1);
    expect(steps).toBe(2);
    jest.advanceTimersByTime(1);
    expect(steps).toBe(4);
    jest.advanceTimersByTime(WORK_PAUSE_MS);
    expect(steps).toBe(5);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('stops once cancelled', () => {
    let cancelled = false;
    const step = jest.fn(() => {
      now += WORK_SLICE_MS;
      return false;
    });
    runInSlices(step, () => cancelled);
    jest.advanceTimersByTime(0);
    cancelled = true;
    jest.advanceTimersByTime(1000);
    expect(step).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  });
});
