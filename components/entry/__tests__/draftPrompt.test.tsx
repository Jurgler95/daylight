import { act, render } from '@testing-library/react-native';
import { Alert, type AlertButton } from 'react-native';

import '@/lib/i18n';
import { useLockStore } from '@/lib/lock/store';
import { useOverlayStore } from '@/lib/store/overlays';

import { DraftPrompt } from '../DraftPrompt';

/** When the question about a started entry comes up, and that others can tell it is there. */
let mockPath = '/';
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, usePathname: () => mockPath }));
jest.mock('@/db', () => ({ getDb: () => null }));
jest.mock('@/lib/entry/draftFile', () => ({ fileDraftStorage: {} }));
let mockEditors = 0;
jest.mock('@/lib/entry/savedDrafts', () => ({
  editorsOpen: () => mockEditors,
  readSavedDrafts: () => [{ key: 'new' }],
  draftTarget: () => ({ kind: 'new' }),
  draftRoute: () => '/entry/new',
  removeSavedDraft: jest.fn(),
}));

let alert: jest.SpyInstance;
const settle = () => act(async () => jest.advanceTimersByTime(1000));
const dialogOpen = () => useOverlayStore.getState().dialogOpen;

beforeEach(() => {
  jest.useFakeTimers();
  mockPath = '/';
  mockEditors = 0;
  useLockStore.setState({ locked: false, leftAt: null });
  useOverlayStore.setState({ waiting: [], dialogOpen: false });
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('waits on the comparison of a self-experiment and asks once it is left', async () => {
  mockPath = '/experiments/3';
  const view = await render(<DraftPrompt />);
  await settle();
  expect(alert).not.toHaveBeenCalled();
  mockPath = '/';
  await view.rerender(<DraftPrompt />);
  await settle();
  expect(alert).toHaveBeenCalledTimes(1);
});

it('says it is open until it is answered or taken away', async () => {
  await render(<DraftPrompt />);
  await settle();
  const [, , buttons, options] = alert.mock.calls[0] as [string, string, AlertButton[], { onDismiss: () => void }];
  for (const close of [...buttons.map((button) => () => button.onPress!()), options.onDismiss]) {
    useOverlayStore.getState().setDialogOpen(true);
    close();
    expect(dialogOpen()).toBe(false);
  }
});

it('stays away for this start when an editor is open', async () => {
  mockPath = '/entry/new';
  mockEditors = 1;
  const view = await render(<DraftPrompt />);
  await settle();
  mockPath = '/';
  mockEditors = 0;
  await view.rerender(<DraftPrompt />);
  await settle();
  expect(alert).not.toHaveBeenCalled();
});
