import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { applyLanguage } from '@/lib/i18n';
import type { Database } from '@/db';
import { addTemplate, createActivity, createGroup, listActivities, listGroups } from '@/db/repositories';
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
afterEach(() => act(async () => applyLanguage('de')));

describe('picking from a template', () => {
  it('starts with everything chosen and adds what is left, once for two taps', async () => {
    const db = use(createTestDb());
    await render(<TemplateScreen />);
    expect(screen.getByText('12 von 12 gewählt')).toBeTruthy();
    await press('Migräne');
    expect(screen.getByText('11 von 12 gewählt')).toBeTruthy();
    const button = screen.getByLabelText('11 Aktivitäten hinzufügen');
    await fireEvent.press(button);
    await fireEvent.press(button);
    expect(listGroups(db).map((group) => group.name).filter((name) => name === 'Körper')).toHaveLength(1);
    expect(listActivities(db)).toHaveLength(11);
    expect(router.dismissTo).toHaveBeenCalledTimes(1);
    expect(router.dismissTo).toHaveBeenCalledWith('/more/activities');
    // The page keeps its look while it slides away.
    expect(screen.getByText('11 von 12 gewählt')).toBeTruthy();
  });

  it('deselects and selects all, and adds nothing without a choice', async () => {
    const db = use(createTestDb());
    await render(<TemplateScreen />);
    await fireEvent.press(screen.getByText('Alle abwählen'));
    await press('Nichts gewählt');
    expect(listGroups(db)).toHaveLength(6);
    await fireEvent.press(screen.getByText('Alle auswählen'));
    expect(screen.getByLabelText('12 Aktivitäten hinzufügen')).toBeTruthy();
  });

  it('leaves out what another group has, says where, and still lets it be chosen', async () => {
    const db = createTestDb();
    createActivity(db, { group_id: createGroup(db, 'Gesundheit').id, name: 'Kopfschmerzen' });
    use(db);
    await render(<TemplateScreen />);
    expect(selected('Kopfschmerzen')).toBe(false);
    expect(screen.getByText('schon in Gesundheit')).toBeTruthy();
    expect(screen.getByText('11 von 12 gewählt')).toBeTruthy();
    await press('Kopfschmerzen');
    expect(selected('Kopfschmerzen')).toBe(true);
    expect(screen.getByLabelText('12 Aktivitäten hinzufügen')).toBeTruthy();
  });

  it('offers only what is missing in a group taken over before, in another language too', async () => {
    const db = createTestDb();
    addTemplate(db, 'body', ['headache', 'migraine']);
    use(db);
    await act(async () => applyLanguage('en'));
    await render(<TemplateScreen />);
    expect(screen.getByText('Kopfschmerzen, Migräne')).toBeTruthy();
    expect(screen.getByLabelText('Add 10 activities')).toBeTruthy();
    expect(screen.queryByLabelText('Headache')).toBeNull();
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
    expect(screen.getAllByText('Hinzugefügt')).toHaveLength(2);
    expect(screen.getByLabelText('Körper, Fehlendes ergänzen')).toBeTruthy();
    expect(screen.queryByLabelText(/^Essen und Trinken,/)).toBeNull();
    await press('Medien und Bildschirm, Ansehen und auswählen');
    expect(router.push).toHaveBeenCalledWith({ pathname: '/more/template/[key]', params: { key: 'media' } });
  });
});
