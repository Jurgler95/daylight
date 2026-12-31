import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Platform, ToastAndroid } from 'react-native';

import { applyLanguage } from '@/lib/i18n';
import type { Database } from '@/db';
import { addTemplate, createActivity, createGroup, listActivities, listGroups, updateActivity, updateGroup } from '@/db/repositories';
import { createTestDb } from '@/db/testDb';
import { useDataVersion } from '@/lib/store/dataVersion';

import TemplateScreen from '../../../app/more/template/[key]';
import TemplatesScreen from '../../../app/more/templates';

jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: () => false }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => () => null);
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() },
  useLocalSearchParams: () => mockParams,
  usePathname: () => '/more/template',
}));
let mockDb: Database | null = null;
jest.mock('@/db/client', () => ({ getDb: () => mockDb, DATABASE_NAME: 'test.db' }));

function use(db: Database, key = 'body') {
  mockDb = db;
  mockParams = { key };
  useDataVersion.getState().bump();
  return db;
}

const press = async (label: string) => fireEvent.press(screen.getByLabelText(label));
const selected = (label: string) => screen.getByLabelText(label).props.accessibilityState.selected;

beforeEach(() => jest.clearAllMocks());
afterEach(async () => {
  jest.restoreAllMocks();
  await act(async () => applyLanguage('de'));
});

describe('picking from a template', () => {
  it('starts with everything chosen and adds what is left, once for two taps', async () => {
    const db = use(createTestDb());
    await render(<TemplateScreen />);
    expect(screen.getByText('9 von 9 gewählt')).toBeTruthy();
    expect(screen.queryByText(/deine vorhandene Gruppe|archivierte Gruppe/)).toBeNull();
    await press('Migräne');
    expect(screen.getByText('8 von 9 gewählt')).toBeTruthy();
    const button = screen.getByLabelText('8 Aktivitäten hinzufügen');
    await fireEvent.press(button);
    await fireEvent.press(button);
    expect(listGroups(db).map((group) => group.name).filter((name) => name === 'Körper')).toHaveLength(1);
    expect(listActivities(db)).toHaveLength(8);
    expect(router.dismissTo).toHaveBeenCalledTimes(1);
    expect(router.dismissTo).toHaveBeenCalledWith('/more/activities');
    // The page keeps its look while it slides away.
    expect(screen.getByText('8 von 9 gewählt')).toBeTruthy();
  });

  it('deselects and selects all, and adds nothing without a choice', async () => {
    const db = use(createTestDb());
    await render(<TemplateScreen />);
    await fireEvent.press(screen.getByText('Alle abwählen'));
    await press('Nichts gewählt');
    expect(listGroups(db)).toHaveLength(6);
    await fireEvent.press(screen.getByText('Alle auswählen'));
    expect(screen.getByLabelText('9 Aktivitäten hinzufügen')).toBeTruthy();
  });

  it('leaves out what another group has, says where, and still lets it be chosen', async () => {
    const db = createTestDb();
    createActivity(db, { group_id: createGroup(db, 'Gesundheit').id, name: 'Kopfschmerzen' });
    use(db);
    await render(<TemplateScreen />);
    // The chip itself says why it is not chosen.
    const headache = 'Kopfschmerzen, schon in Gesundheit';
    expect(selected(headache)).toBe(false);
    expect(screen.getByText('schon in Gesundheit')).toBeTruthy();
    expect(screen.getByText('8 von 9 gewählt')).toBeTruthy();
    await press(headache);
    expect(selected(headache)).toBe(true);
    expect(screen.getByLabelText('9 Aktivitäten hinzufügen')).toBeTruthy();

    // Clearing and choosing again leads back to the start, not to a second "Kopfschmerzen".
    await fireEvent.press(screen.getByText('Alle abwählen'));
    expect(screen.queryByText('Alle auswählen')).toBeNull();
    await fireEvent.press(screen.getByText('Vorschlag auswählen'));
    expect(selected(headache)).toBe(false);
    expect(screen.getByLabelText('8 Aktivitäten hinzufügen')).toBeTruthy();
  });

  it('takes everything with "select all" when nothing was chosen from the start', async () => {
    const db = createTestDb();
    addTemplate(db, 'body', ['headache', 'migraine', 'backPain', 'neckPain', 'stomachAche', 'nausea', 'tense', 'racingHeart', 'dizziness']);
    for (const activity of listActivities(db).slice(0, 2)) updateActivity(db, activity.id, { archived: true });
    use(db);
    await render(<TemplateScreen />);
    expect(screen.getAllByText('archiviert')).toHaveLength(2);
    expect(selected('Migräne, archiviert')).toBe(false);
    expect(screen.getByLabelText('Nichts gewählt')).toBeTruthy();
    await fireEvent.press(screen.getByText('Alle auswählen'));
    expect(screen.getByLabelText('2 Aktivitäten hinzufügen')).toBeTruthy();
    expect(screen.getByText('Alle abwählen')).toBeTruthy();
  });

  it('says that an archived group comes back, and with what', async () => {
    const db = createTestDb();
    const own = createGroup(db, 'Körper');
    createActivity(db, { group_id: own.id, name: 'Knie' });
    const migraine = createActivity(db, { group_id: own.id, name: 'Migräne' });
    createActivity(db, { group_id: own.id, name: 'Schwindel' });
    updateActivity(db, migraine.id, { archived: true });
    updateGroup(db, own.id, { archived: true });
    use(db);
    await render(<TemplateScreen />);
    expect(screen.getByText('Deine archivierte Gruppe „Körper“ kommt zurück, mit dem, was du hier auswählst. Alles andere darin bleibt archiviert.')).toBeTruthy();
    expect([selected('Migräne, archiviert'), selected('Schwindel')]).toEqual([false, true]);
    await press('8 Aktivitäten hinzufügen');
    const names = listActivities(db).map((activity) => activity.name);
    expect(names).toContain('Schwindel');
    expect(names).not.toContain('Knie');
    expect(names).not.toContain('Migräne');
  });

  it('offers only what is missing in a group taken over before, in another language too', async () => {
    const db = createTestDb();
    addTemplate(db, 'body', ['headache', 'migraine']);
    use(db);
    await act(async () => applyLanguage('en'));
    await render(<TemplateScreen />);
    expect(screen.getByText('Kopfschmerzen, Migräne')).toBeTruthy();
    expect(screen.queryByLabelText('Headache')).toBeNull();
    // What is missing was left out on purpose: nothing is chosen from the start.
    expect(screen.getByText('0 of 7 selected')).toBeTruthy();
    expect(screen.getByLabelText('Nothing selected')).toBeTruthy();
    await fireEvent.press(screen.getByText('Select all'));
    expect(screen.getByLabelText('Add 7 activities')).toBeTruthy();
    await fireEvent.press(screen.getByText('Deselect all'));
    await press('Back pain');
    // The group keeps its German name, so the page and the message name that one.
    expect(screen.getByText('This goes into your existing group “Körper”.')).toBeTruthy();
    jest.replaceProperty(Platform, 'OS', 'android');
    const toast = jest.spyOn(ToastAndroid, 'show').mockImplementation(() => {});
    await press('Add 1 activity');
    expect(toast).toHaveBeenCalledWith('Körper added', ToastAndroid.SHORT);
  });

  it('takes only the free ones with "select all" in a group taken over before', async () => {
    const db = createTestDb();
    addTemplate(db, 'body', ['headache', 'migraine']);
    updateActivity(db, listActivities(db)[1]!.id, { archived: true });
    use(db);
    await render(<TemplateScreen />);
    expect(screen.getByText('0 von 8 gewählt')).toBeTruthy();
    await fireEvent.press(screen.getByText('Vorschlag auswählen'));
    expect(selected('Migräne, archiviert')).toBe(false);
    expect(screen.getByLabelText('7 Aktivitäten hinzufügen')).toBeTruthy();
  });

  it('says that the group of energy describes the mood, and not of others', async () => {
    use(createTestDb(), 'energy');
    const { unmount } = await render(<TemplateScreen />);
    expect(screen.getByText('Beschreibt die Stimmung')).toBeTruthy();
    await unmount();
    use(createTestDb());
    await render(<TemplateScreen />);
    expect(screen.queryByText('Beschreibt die Stimmung')).toBeNull();
  });

  it('answers a template that does not exist', async () => {
    use(createTestDb(), 'nope');
    await render(<TemplateScreen />);
    expect(screen.getByText('Nicht mehr vorhanden')).toBeTruthy();
  });
});

describe('the list of templates', () => {
  it('opens a template, and says which ones are there', async () => {
    const db = createTestDb();
    addTemplate(db, 'body', ['headache']);
    addTemplate(db, 'food', ['cooked', 'ateTogether', 'onTheGo', 'ordered', 'fruitVegetables', 'sweets', 'ateLate', 'newFood', 'coffee', 'tea', 'alcohol']);
    use(db);
    await render(<TemplatesScreen />);
    expect(screen.getAllByText('Schon vorhanden')).toHaveLength(2);
    expect(screen.getByLabelText('Körper, Fehlendes ergänzen')).toBeTruthy();
    expect(screen.queryByLabelText(/^Essen und Trinken,/)).toBeNull();
    // Energy has three activities, all of them shown.
    expect(screen.getByText('Voller Energie')).toBeTruthy();
    expect(screen.queryByText(/und (0|-1) weitere/)).toBeNull();
    await press('Medien und Bildschirm, Ansehen und auswählen');
    expect(router.push).toHaveBeenCalledWith({ pathname: '/more/template/[key]', params: { key: 'media' } });
  });
});
