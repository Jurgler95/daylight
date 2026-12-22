import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, AppState } from 'react-native';

import '@/lib/i18n';
import type { Database } from '@/db';
import { getCapsule, listCapsules, openCapsule, sealCapsule, type NewCapsule } from '@/db/repositories/capsules';
import { createTestDb } from '@/db/testDb';
import { writeCapsuleDraft } from '@/lib/capsules/draft';
import type { DateString } from '@/lib/dates';
import { memoryDraftStorage } from '@/lib/entry/savedDrafts';
import { useDataVersion } from '@/lib/store/dataVersion';
import { useSettingsStore } from '@/lib/store/settingsStore';

import CapsuleScreen from '../../../app/capsule/[id]';
import WriteCapsuleScreen from '../../../app/capsule/new';
import CapsulesScreen from '../../../app/more/capsules';

/** Writing, the letter in each of its states and the list, on a small database. The hold itself is in `SealButton.test.tsx`. */
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: () => false }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native-keyboard-controller', () => {
  const { ScrollView } = require('react-native');
  return { KeyboardAwareScrollView: ScrollView };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => () => null);
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
  usePathname: () => '/',
  useNavigation: () => ({ isFocused: () => true, dispatch: jest.fn() }),
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
jest.mock('expo-router/react-navigation', () => ({ usePreventRemove: () => undefined }));
let mockDb: Database | null = null;
jest.mock('@/db/client', () => ({ getDb: () => mockDb, DATABASE_NAME: 'test.db' }));
jest.mock('@/lib/dates/useToday', () => ({ useToday: () => '2026-12-22' }));
let mockStorage = memoryDraftStorage();
jest.mock('@/lib/capsules/draftFile', () => ({
  capsuleDraftStorage: { read: () => mockStorage.read(), write: (text: string) => mockStorage.write(text), remove: () => mockStorage.remove() },
}));
jest.mock('@/lib/photos/fileStore', () => ({ filePhotoStore: { has: () => true, list: () => [], remove: jest.fn() }, photoUri: (name: string) => `file:///photos/${name}` }));
jest.mock('@/lib/photos/pick', () => ({ pickPhotos: jest.fn(async () => ['photo-a-000001.jpg']) }));
jest.mock('@/lib/export/undoFile', () => ({ keptPhotoNames: () => new Set() }));
let mockGranted = false;
const mockAsk = jest.fn(async (_channel: string) => 'granted');
jest.mock('@/lib/notifications', () => ({
  notificationsAvailable: () => true,
  requestCapsulePermission: (channel: string) => mockAsk(channel),
  useNotificationPermission: (pick: (state: { granted: boolean }) => unknown) => pick({ granted: mockGranted }),
}));

const TODAY = '2026-12-22' as DateString;
const YEAR_AGO = '2025-12-20' as DateString;
const SECRETS = /Geheim|Umgezogen\?|Glücklich\?/;
const BROKEN = /NaN|undefined|capsules\./;

function letter(patch: Partial<NewCapsule> = {}, writtenOn = YEAR_AGO) {
  const capsule = sealCapsule(
    mockDb!,
    { body: 'Geheimer Brief', open_on: '2026-12-20', predictions: ['Umgezogen?'], questions: ['Glücklich?'], photos: [], ...patch },
    writtenOn,
  );
  useDataVersion.getState().bump();
  return capsule;
}
const press = (target: ReturnType<typeof screen.getByText>) => act(async () => fireEvent.press(target));

/** Lets a scene start, end and give the last picture free; its clock itself runs in `useScene.test.tsx`. */
const sceneOver = async () => {
  // One wait each for the start, the end and the guard: `act` hands on a new state only when it ends.
  for (const ms of [60, 60, 300]) await act(async () => new Promise<void>((resolve) => setTimeout(resolve, ms)));
};

let alert: jest.SpyInstance;
/** Presses the button `label` of the question on screen. */
const answer = (label: string) =>
  act(async () => (alert.mock.calls.at(-1)![2] as { text: string; onPress?: () => void }[]).find((button) => button.text === label)!.onPress?.());

beforeEach(() => {
  mockDb = createTestDb();
  mockStorage = memoryDraftStorage();
  mockParams = {};
  mockGranted = false;
  useDataVersion.getState().bump();
  useSettingsStore.getState().load();
  jest.clearAllMocks();
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});
afterEach(() => alert.mockRestore());

describe('writing', () => {
  it('insists on words, then seals after the question and offers a notification', async () => {
    await render(<WriteCapsuleScreen />);
    expect(screen.getByText('22. DEZEMBER 2026')).toBeTruthy();
    expect(screen.getByText('Öffnet am 22. März 2027')).toBeTruthy();
    const seal = screen.getByLabelText('Brief versiegeln, öffnet am 22. März 2027');
    await press(seal);
    expect(screen.getAllByText('Schreib zuerst ein paar Worte').length).toBeGreaterThan(0);

    await act(async () => fireEvent.changeText(screen.getByLabelText('Dein Brief'), 'Geheimer Brief'));
    expect(screen.queryByText('Schreib zuerst ein paar Worte')).toBeNull();
    await press(screen.getByLabelText('Foto hinzufügen'));
    expect(screen.getByLabelText('Foto 1 entfernen')).toBeTruthy();
    await press(screen.getByLabelText('1 Jahr'));
    // Without a touch before it, as from a screen reader or a keyboard.
    await press(screen.getByLabelText('Brief versiegeln, öffnet am 22. Dezember 2027'));
    expect(listCapsules(mockDb!)).toEqual([]);
    expect(alert.mock.calls[0]![1]).toBe('Du kannst ihn bis zum 22. Dezember 2027 nicht mehr lesen oder ändern.');
    await answer('Versiegeln');

    expect(listCapsules(mockDb!)).toMatchObject([{ open_on: '2027-12-22', opened_at: null }]);
    expect(mockStorage.text).toBeNull();
    // While the scene runs nothing of the last picture can be reached.
    expect(screen.queryByLabelText('Fertig')).toBeNull();
    await sceneOver();
    expect(screen.getByText('Dein Brief ist unterwegs')).toBeTruthy();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(SECRETS);
    expect(screen.queryByText(BROKEN)).toBeNull();
    await press(screen.getByLabelText('Ja, bitte'));
    expect(mockAsk).toHaveBeenCalledWith('Post von dir');
    expect(screen.getByText('Gut, Daylight gibt dir Bescheid.')).toBeTruthy();
    await press(screen.getByLabelText('Fertig'));
    expect(require('expo-router').router.back).toHaveBeenCalledTimes(1);
  });

  it('keeps the draft and says nothing of its content when saving fails', async () => {
    await render(<WriteCapsuleScreen />);
    await act(async () => fireEvent.changeText(screen.getByLabelText('Dein Brief'), 'Geheimer Brief'));
    const db = mockDb!;
    mockDb = null;
    await press(screen.getByLabelText('Brief versiegeln, öffnet am 22. März 2027'));
    await answer('Versiegeln');
    mockDb = db;
    expect(alert.mock.calls.at(-1)).toEqual(['Etwas ist schiefgelaufen', 'Der Brief ließ sich nicht versiegeln. Er bleibt hier liegen, versuch es noch einmal.']);
    expect(screen.getByLabelText('Dein Brief').props.value).toBe('Geheimer Brief');
    await act(async () => screen.unmount());
    expect(mockStorage.text).toContain('Geheimer Brief');
  });

  it('answers a read letter with the same time again', async () => {
    const old = letter();
    openCapsule(mockDb!, old.id, TODAY);
    useDataVersion.getState().bump();
    mockParams = { reply: String(old.id) };
    await render(<WriteCapsuleScreen />);
    expect(screen.getByText('Antwort auf deinen Brief vom 20. Dezember 2025')).toBeTruthy();
    expect(screen.getByLabelText('1 Jahr').props.accessibilityState).toMatchObject({ selected: true });
  });
});

describe('a letter', () => {
  it('shows only its envelope and dates while it is sealed', async () => {
    const capsule = letter({ open_on: '2027-03-01' }, TODAY);
    mockParams = { id: String(capsule.id) };
    await render(<CapsuleScreen />);
    const envelope = screen.getByLabelText('Brief vom 22. Dezember 2026, versiegelt, öffnet am 1. März 2027');
    await press(envelope);
    expect(getCapsule(mockDb!, capsule.id)!.opened_at).toBeNull();
    expect(screen.queryByText(SECRETS)).toBeNull();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(SECRETS);
  });

  it('opens on a tap once it is due, and keeps outcome and answer', async () => {
    const capsule = letter();
    mockParams = { id: String(capsule.id) };
    await render(<CapsuleScreen />);
    expect(JSON.stringify(screen.toJSON())).not.toMatch(SECRETS);
    await press(screen.getByLabelText('Brief vom 20. Dezember 2025, da'));
    expect(screen.queryByLabelText('Antworten')).toBeNull();
    await sceneOver();
    expect(screen.getByText('Geheimer Brief')).toBeTruthy();
    expect(screen.queryByText(BROKEN)).toBeNull();

    await press(screen.getByLabelText('Umgezogen?: Anders gekommen'));
    const field = screen.getByLabelText('Antwort auf: Glücklich?');
    await act(async () => fireEvent.changeText(field, 'Meistens'));
    await act(async () => fireEvent(field, 'blur'));
    expect(getCapsule(mockDb!, capsule.id)).toMatchObject({ predictions: [{ outcome: 'different' }], questions: [{ answer: 'Meistens' }] });
    await press(screen.getByLabelText('Umgezogen?: Anders gekommen'));
    expect(getCapsule(mockDb!, capsule.id)).toMatchObject({ predictions: [{ outcome: null }] });

    await press(screen.getByLabelText('Antworten'));
    expect(require('expo-router').router.push).toHaveBeenCalledWith({ pathname: '/capsule/new', params: { reply: String(capsule.id) } });
  });

  it('keeps an answer that was typed right before leaving', async () => {
    const capsule = letter();
    openCapsule(mockDb!, capsule.id, TODAY);
    useDataVersion.getState().bump();
    mockParams = { id: String(capsule.id) };
    await render(<CapsuleScreen />);
    await act(async () => fireEvent.changeText(screen.getByLabelText('Antwort auf: Glücklich?'), 'Ja'));
    await act(async () => screen.unmount());
    expect(getCapsule(mockDb!, capsule.id)).toMatchObject({ questions: [{ answer: 'Ja' }] });
  });

  it('warns before an unread one is deleted', async () => {
    const capsule = letter();
    mockParams = { id: String(capsule.id) };
    await render(<CapsuleScreen />);
    await press(screen.getByLabelText('Brief löschen'));
    expect(alert.mock.calls[0]![1]).toBe('Du hast ihn noch nicht gelesen. Gelöscht ist er weg.');
    expect(getCapsule(mockDb!, capsule.id)).toBeTruthy();
    await answer('Löschen');
    expect(getCapsule(mockDb!, capsule.id)).toBeUndefined();
    expect(require('expo-router').router.back).toHaveBeenCalledTimes(1);
  });

  it('stays and says so when deleting fails', async () => {
    const capsule = letter();
    mockParams = { id: String(capsule.id) };
    await render(<CapsuleScreen />);
    await press(screen.getByLabelText('Brief löschen'));
    const db = mockDb!;
    mockDb = null;
    await answer('Löschen');
    mockDb = db;
    expect(alert.mock.calls.at(-1)).toEqual(['Etwas ist schiefgelaufen', 'Der Brief ließ sich nicht löschen. Versuch es noch einmal.']);
    expect(screen.getByLabelText('Brief vom 20. Dezember 2025, da')).toBeTruthy();
    expect(require('expo-router').router.back).not.toHaveBeenCalled();
  });

  it('writes an answer down when the app is left, and tells the rest of the app only then', async () => {
    const listen = jest.spyOn(AppState, 'addEventListener');
    const capsule = letter();
    openCapsule(mockDb!, capsule.id, TODAY);
    useDataVersion.getState().bump();
    mockParams = { id: String(capsule.id) };
    await render(<CapsuleScreen />);
    const before = useDataVersion.getState().version;
    const stored = () => getCapsule(mockDb!, capsule.id)!;
    await act(async () => fireEvent.changeText(screen.getByLabelText('Antwort auf: Glücklich?'), 'Ja'));
    await act(async () => new Promise<void>((resolve) => setTimeout(resolve, 1200)));
    expect(stored()).toMatchObject({ questions: [{ answer: 'Ja' }] });
    expect(useDataVersion.getState().version).toBe(before);

    await act(async () => fireEvent.changeText(screen.getByLabelText('Antwort auf: Glücklich?'), 'Ja, sehr'));
    await act(async () => listen.mock.calls.forEach(([event, tell]) => event === 'change' && tell('background')));
    expect(stored()).toMatchObject({ questions: [{ answer: 'Ja, sehr' }] });
    expect(useDataVersion.getState().version).toBe(before + 1);
    listen.mockRestore();
  });

  it('says so when it no longer exists', async () => {
    mockParams = { id: '99' };
    await render(<CapsuleScreen />);
    expect(screen.getByText('Diesen Brief gibt es nicht mehr')).toBeTruthy();
    expect(screen.queryByLabelText('Brief löschen')).toBeNull();
  });
});

describe('the list', () => {
  it('invites to the first letter', async () => {
    await render(<CapsulesScreen />);
    expect(screen.getByText(/Schreib dir selbst einen Brief/)).toBeTruthy();
    expect(screen.getByText('Neuer Brief')).toBeTruthy();
  });

  it('sorts by what is there, on its way and opened, without any content', async () => {
    letter();
    letter({ open_on: '2027-03-01' }, TODAY);
    const read = letter({ open_on: '2026-12-19' }, '2025-11-01' as DateString);
    openCapsule(mockDb!, read.id, TODAY, '2026-12-21T12:00:00.000Z');
    useDataVersion.getState().bump();
    await render(<CapsulesScreen />);
    expect(screen.getByLabelText('Brief vom 20. Dezember 2025, Bereit zum Öffnen')).toBeTruthy();
    expect(screen.getByLabelText('Brief vom 22. Dezember 2026, Öffnet am 1. März 2027')).toBeTruthy();
    expect(screen.getByLabelText('Brief vom 1. November 2025, Geöffnet am 21. Dezember 2026')).toBeTruthy();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(SECRETS);
  });

  it('asks once for the permission while a letter is on its way and it is missing, as on a new phone', async () => {
    const QUESTION = 'Soll Daylight dir Bescheid geben, wenn ein Brief da ist?';
    await render(<CapsulesScreen />);
    expect(screen.queryByText(QUESTION)).toBeNull();
    await act(async () => void letter({ open_on: '2027-03-01' }, TODAY));
    expect(screen.getByText(QUESTION)).toBeTruthy();
    await press(screen.getByText('Ja, bitte'));
    expect(mockAsk).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Gut, Daylight gibt dir Bescheid.')).toBeTruthy();
    await act(async () => screen.unmount());

    await render(<CapsulesScreen />);
    await press(screen.getByText('Nein'));
    expect(screen.queryByText(QUESTION)).toBeNull();
    await act(async () => screen.unmount());

    mockGranted = true;
    await render(<CapsulesScreen />);
    expect(screen.queryByText(QUESTION)).toBeNull();
  });

  it('shows a begun letter instead of a second way to a new one, and drops it only when told', async () => {
    const draft = { body: 'Geheimer Brief', predictions: [], questions: [], photos: [], term: null, reply_to: null };
    writeCapsuleDraft(mockStorage, 'new', draft);
    await render(<CapsulesScreen />);
    expect(screen.queryByText('Neuer Brief')).toBeNull();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(SECRETS);
    await press(screen.getByText('Weiterschreiben'));
    expect(require('expo-router').router.push).toHaveBeenCalledWith('/capsule/new');
    await press(screen.getByText('Verwerfen'));
    expect(mockStorage.text).not.toBeNull();
    await answer('Verwerfen');
    expect(mockStorage.text).toBeNull();
    expect(screen.getByText('Neuer Brief')).toBeTruthy();
  });
});
