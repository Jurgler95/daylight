import { AppState } from 'react-native';

import { Cancelled, nextTurn, slicer } from '../slices';

/** Pauses in the foreground, none in the background, where React Native holds every timer. */
describe('nextTurn', () => {
  const state = (value: string) => Object.defineProperty(AppState, 'currentState', { value, configurable: true, writable: true });

  const original = Object.getOwnPropertyDescriptor(AppState, 'currentState');
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    if (original) Object.defineProperty(AppState, 'currentState', original);
  });

  it('waits for the next turn of the event loop while the app is in front', async () => {
    state('active');
    let done = false;
    void nextTurn().then(() => (done = true));
    await Promise.resolve();
    expect(done).toBe(false);
    jest.advanceTimersByTime(0);
    await Promise.resolve();
    expect(done).toBe(true);
  });

  it('ends a pause that has begun once the app leaves the front, and stops listening', async () => {
    state('active');
    const listeners: ((next: string) => void)[] = [];
    const remove = jest.fn();
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      listeners.push(listener as (next: string) => void);
      return { remove } as unknown as ReturnType<typeof AppState.addEventListener>;
    });
    try {
      let done = false;
      void nextTurn().then(() => (done = true));
      // The timer is held from here on; the change of state alone must end the pause.
      listeners.forEach((listener) => listener('inactive'));
      await Promise.resolve();
      expect(done).toBe(true);
      expect(remove).toHaveBeenCalledTimes(1);
      expect(jest.getTimerCount()).toBe(0);
      // The timer of a pause ended normally removes the listener as well.
      void nextTurn();
      jest.advanceTimersByTime(0);
      expect(remove).toHaveBeenCalledTimes(2);
    } finally {
      spy.mockRestore();
    }
  });

  it.each(['background', 'inactive'])('carries straight on while the app is %s, without any timer', async (value) => {
    state(value);
    let done = false;
    void nextTurn().then(() => (done = true));
    await Promise.resolve();
    expect(done).toBe(true);
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe('slicer', () => {
  it('pauses only once a slice is used up, and gives up when the run is no longer wanted', async () => {
    let pauses = 0;
    let wanted = true;
    const tick = slicer(async () => void (pauses += 1), () => wanted, 0);
    await tick();
    await tick();
    expect(pauses).toBe(2);
    wanted = false;
    await expect(tick()).rejects.toBeInstanceOf(Cancelled);
    const long = slicer(async () => void (pauses += 1), () => true, 60_000);
    await long();
    expect(pauses).toBe(3);
  });
});
