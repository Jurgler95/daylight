import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { SEAL_HOLD_MS, SealButton } from '../SealButton';

/**
 * The stock mock ends every animation at once, which would make any touch a full hold. This one takes
 * its time and can be cancelled, as on the phone.
 */
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => {
  let running: { timer: ReturnType<typeof setTimeout>; done: (finished: boolean) => void } | null = null;
  return {
    ...require('react-native-reanimated/mock'),
    useReducedMotion: () => false,
    withTiming: (to: number, config: { duration: number }, done?: (finished: boolean) => void) => {
      if (done) {
        const timer = setTimeout(() => {
          running = null;
          done(true);
        }, config.duration);
        running = { timer, done };
      }
      return to;
    },
    cancelAnimation: () => {
      if (!running) return;
      clearTimeout(running.timer);
      running.done(false);
      running = null;
    },
  };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => () => null);
jest.mock('@/db/client', () => ({ getDb: () => null, DATABASE_NAME: 'test.db' }));
jest.mock('expo-router', () => ({ router: {} }));
let mockScreenReader = false;
jest.mock('@/lib/useScreenReader', () => ({ useScreenReader: () => mockScreenReader }));

const onSeal = jest.fn(() => true);
const onBlocked = jest.fn();
const onHint = jest.fn();

async function show(blocked = false) {
  await render(
    <SealButton
      label="Halten"
      accessibilityLabel="Brief versiegeln"
      blocked={blocked}
      onBlocked={onBlocked}
      onHint={onHint}
      ask={{ title: 'Brief versiegeln?', text: 'Bis dahin zu.', confirm: 'Versiegeln', cancel: 'Abbrechen' }}
      onSeal={onSeal}
    />,
  );
  return screen.getByLabelText('Brief versiegeln');
}
const down = (button: ReturnType<typeof screen.getByLabelText>) => act(async () => fireEvent(button, 'pressIn'));
/** The finger goes; a press follows, however long it was down. */
const up = async (button: ReturnType<typeof screen.getByLabelText>) => {
  await act(async () => fireEvent(button, 'pressOut'));
  await act(async () => fireEvent.press(button));
};
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

describe('SealButton', () => {
  let alert: jest.SpyInstance;
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['queueMicrotask', 'nextTick', 'setImmediate'] });
    jest.clearAllMocks();
    onSeal.mockReturnValue(true);
    mockScreenReader = false;
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  });
  afterEach(() => {
    alert.mockRestore();
    jest.useRealTimers();
  });

  it('never seals on a tap, only says how', async () => {
    const button = await show();
    await down(button);
    await wait(80);
    await up(button);
    await wait(5000);
    expect(onSeal).not.toHaveBeenCalled();
    expect(onHint).toHaveBeenCalledTimes(1);
    expect(alert).not.toHaveBeenCalled();
  });

  it('seals once after a whole second, the finger still down', async () => {
    const button = await show();
    await down(button);
    await wait(SEAL_HOLD_MS - 20);
    expect(onSeal).not.toHaveBeenCalled();
    await wait(40);
    expect(onSeal).toHaveBeenCalledTimes(1);
    await up(button);
    await down(button);
    await wait(3000);
    expect(onSeal).toHaveBeenCalledTimes(1);
    expect(onHint).not.toHaveBeenCalled();
  });

  it('starts over when let go and pressed again at once', async () => {
    const button = await show();
    await down(button);
    await wait(900);
    await up(button);
    await down(button);
    // The first hold would have ended here.
    await wait(300);
    expect(onSeal).not.toHaveBeenCalled();
    await wait(600);
    expect(onSeal).not.toHaveBeenCalled();
    await wait(200);
    expect(onSeal).toHaveBeenCalledTimes(1);
  });

  it('asks when it is activated without a touch', async () => {
    const button = await show();
    await act(async () => fireEvent.press(button));
    expect(onSeal).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledWith('Brief versiegeln?', 'Bis dahin zu.', expect.anything());
    await act(async () => alert.mock.calls[0]![2][1].onPress());
    expect(onSeal).toHaveBeenCalledTimes(1);
  });

  it('asks with a screen reader even when its double tap comes as a touch', async () => {
    mockScreenReader = true;
    const button = await show();
    await down(button);
    await wait(2000);
    expect(onSeal).not.toHaveBeenCalled();
    await up(button);
    expect(alert).toHaveBeenCalledTimes(1);
    expect(onHint).not.toHaveBeenCalled();
  });

  it('says what is missing instead, however it is pressed', async () => {
    const button = await show(true);
    await down(button);
    await wait(2000);
    await up(button);
    await act(async () => fireEvent.press(button));
    expect(onBlocked).toHaveBeenCalledTimes(2);
    expect(onSeal).not.toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();
  });

  it('can be held again after saving failed', async () => {
    onSeal.mockReturnValueOnce(false);
    const button = await show();
    await down(button);
    await wait(1100);
    await up(button);
    await down(button);
    await wait(1100);
    expect(onSeal).toHaveBeenCalledTimes(2);
  });
});
