import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { haptics } from '@/lib/haptics';

import { SkipLayer } from '../SceneView';
import { OPEN_SCRIPT, SEAL_SCRIPT, type Script } from '../script';
import { GUARD_MS, SKIP_MS, useScene, type Scene } from '../useScene';

/**
 * The clock of a scene, driven by hand: `mockClock` stands in for the UI thread. What is felt, what
 * skipping mutes, and that every way ends in the same picture.
 */
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args) }));
jest.mock('expo-router/react-navigation', () => ({ usePreventRemove: () => undefined }));
jest.mock('../SkyBackdrop', () => ({ SkyBackdrop: () => null }));
jest.mock('@/lib/haptics', () => ({ haptics: { on: jest.fn(), tick: jest.fn(), landmark: jest.fn(), confirm: jest.fn() } }));

interface Move {
  duration: number;
  done: (finished: boolean) => void;
}
const mockClock = { value: 0, reaction: null as null | { read: () => number; react: (now: number, before: number | null) => void }, moves: [] as Move[] };
jest.mock('react-native-reanimated', () => {
  const { useRef } = require('react');
  let made = 0;
  return {
    __esModule: true,
    default: { View: require('react-native').View },
    Easing: { linear: 0, quad: 0, out: () => 0 },
    ReduceMotion: { Never: 'never' },
    cancelAnimation: jest.fn(),
    useAnimatedStyle: () => ({}),
    // The first shared value of a scene is its clock; a move assigned to it is noted, not played.
    useSharedValue: (initial: unknown) => {
      const ref = useRef(null);
      ref.current ??=
        made++ % 2 === 0
          ? {
              get value() {
                return mockClock.value;
              },
              set value(next: unknown) {
                if (typeof next === 'number') mockClock.value = next;
              },
            }
          : { value: initial };
      return ref.current;
    },
    withTiming: (_to: number, { duration }: { duration: number }, done: Move['done']) => {
      mockClock.moves.push({ duration, done });
      return { move: true };
    },
    useAnimatedReaction: (read: () => number, react: (now: number, before: number | null) => void) => {
      mockClock.reaction = { read, react };
    },
  };
});

let last: number | null = null;
/** Lets the clock run on to `to`, frame by frame, from the last move that was asked for. */
const play = (to: number) =>
  act(async () => {
    const from = mockClock.value;
    for (let step = 1; step <= 40; step++) {
      mockClock.value = from + ((to - from) * step) / 40;
      const now = mockClock.reaction!.read();
      mockClock.reaction!.react(now, last);
      last = now;
    }
    if (to === 1) mockClock.moves.at(-1)!.done(true);
  });
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

async function start(script: Script) {
  const { result } = await renderHook(() => useScene(script));
  await act(async () => result.current.begin());
  await act(async () => result.current.run());
  last = 0;
  return result;
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  Object.assign(mockClock, { value: 0, moves: [], reaction: null });
  last = null;
});
afterEach(() => jest.useRealTimers());

it.each([
  ['sealing', SEAL_SCRIPT, { on: 0, tick: 2, landmark: 1, confirm: 0 }],
  ['opening', OPEN_SCRIPT, { on: 1, tick: 2, landmark: 1, confirm: 1 }],
])('plays %s once, felt at its moments, and is over after a short guard', async (_name, script, felt) => {
  const scene = await start(script);
  expect(mockClock.moves.map(({ duration }) => duration)).toEqual([script.duration]);
  await play(1);
  expect(scene.current.phase).toBe('settled');
  await wait(GUARD_MS);
  expect(scene.current.phase).toBe('over');
  for (const [kind, times] of Object.entries(felt)) expect(haptics[kind as keyof typeof haptics]).toHaveBeenCalledTimes(times);
});

it.each([0.05, 0.5, 0.79, 0.95])('skipping at %s feels nothing more and ends in the same picture', async (at) => {
  const scene = await start(SEAL_SCRIPT);
  await play(at);
  const before = (haptics.landmark as jest.Mock).mock.calls.length + (haptics.tick as jest.Mock).mock.calls.length;
  await act(async () => scene.current.skip());
  // A second tap starts nothing new.
  await act(async () => scene.current.skip());
  expect(mockClock.moves.map(({ duration }) => duration)).toEqual([SEAL_SCRIPT.duration, SKIP_MS]);
  await play(1);
  await wait(GUARD_MS);
  expect(mockClock.value).toBe(1);
  expect(scene.current.phase).toBe('over');
  expect((haptics.landmark as jest.Mock).mock.calls.length + (haptics.tick as jest.Mock).mock.calls.length).toBe(before);
  expect((haptics.landmark as jest.Mock).mock.calls.length).toBeLessThanOrEqual(1);
});

it('stands at its last picture when the app is left', async () => {
  const listen = jest.spyOn(AppState, 'addEventListener');
  const scene = await start(OPEN_SCRIPT);
  await play(0.3);
  await act(async () => listen.mock.calls.filter(([kind]) => kind === 'change').at(-1)![1]('background'));
  expect(mockClock.value).toBe(1);
  expect(scene.current.phase).toBe('settled');
  listen.mockRestore();
});

it('takes every tap until the scene is over, and skips only while it moves', async () => {
  const scene = (phase: Scene['phase']) => ({ phase, skip }) as unknown as Scene;
  const skip = jest.fn();
  const layer = () => screen.queryByTestId('skip-scene', { includeHiddenElements: true });
  const { rerender } = await render(<SkipLayer scene={scene('idle')} />);
  expect(layer()).toBeNull();
  await rerender(<SkipLayer scene={scene('running')} />);
  await act(async () => fireEvent(layer()!, 'pressIn'));
  expect(skip).toHaveBeenCalledTimes(1);
  await rerender(<SkipLayer scene={scene('settled')} />);
  expect(layer()).toBeTruthy();
  await act(async () => fireEvent(layer()!, 'pressIn'));
  expect(skip).toHaveBeenCalledTimes(1);
  await rerender(<SkipLayer scene={scene('over')} />);
  expect(layer()).toBeNull();
});
