import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import '@/lib/i18n';
import type { Database } from '@/db';
import { createEntry } from '@/db/repositories/entries';
import { createTestDb } from '@/db/testDb';
import type { BackupFolder } from '@/lib/export/auto';
import { FolderPickerError } from '@/lib/export/files';
import { useDataVersion } from '@/lib/store/dataVersion';
import { useSettingsStore } from '@/lib/store/settingsStore';

import AutoBackupScreen from '../../../app/more/backup';

/** "Automatische Sicherung": picking the folder writes the first backup, failures show on the screen. */
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: () => false }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => () => null);
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
  usePathname: () => '/more/backup',
}));
let mockDb: Database | null = null;
jest.mock('@/db/client', () => ({ getDb: () => mockDb, DATABASE_NAME: 'test.db' }));

const mockFiles = new Map<string, Uint8Array>();
let mockGone = false;
const mockPickBackupFolder = jest.fn((): Promise<string | null> => Promise.resolve(DIR));
const DIR = 'content://com.android.externalstorage.documents/tree/primary%3ADocuments%2FDaylight';
jest.mock('@/lib/export/autoFolder', () => ({
  pickBackupFolder: () => mockPickBackupFolder(),
  storageFolder: (): BackupFolder => ({
    exists: () => !mockGone,
    list: () => [...mockFiles.keys()],
    size: (name) => mockFiles.get(name)?.length ?? null,
    write: async (name, content) => {
      mockFiles.set(name, new TextEncoder().encode(content.kind === 'json' ? content.text : content.json));
    },
    rename: async (from, to) => {
      mockFiles.set(to, mockFiles.get(from)!);
      mockFiles.delete(from);
    },
    remove: (name) => void mockFiles.delete(name),
  }),
}));

let mockFinishSave: ((saved: boolean) => void) | null = null;
const mockSaveToPickedDirectory = jest.fn(() => new Promise<boolean>((resolve) => (mockFinishSave = resolve)));
jest.mock('@/lib/export/files', () => ({
  ...jest.requireActual('@/lib/export/files'),
  saveToPickedDirectory: () => mockSaveToPickedDirectory(),
}));

describe('automatic backup settings', () => {
  beforeEach(() => {
    mockDb = createTestDb();
    createEntry(mockDb, { date: '2026-09-01', time: '20:30', mood_id: 2 });
    mockFiles.clear();
    mockGone = false;
    useDataVersion.getState().bump();
    useSettingsStore.getState().load();
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  });

  it('picks a folder and writes the first backup there right away', async () => {
    await render(<AutoBackupScreen />);
    expect(screen.getByText('Noch kein Ordner gewählt')).toBeTruthy();
    expect(screen.getByText(/behält die letzten 7\./)).toBeTruthy();
    expect(screen.queryByText(/\{\{/)).toBeNull();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Ordner wählen' })));
    expect(useSettingsStore.getState().settings?.auto_backup_dir).toBe(DIR);
    expect(screen.getByText('Documents/Daylight')).toBeTruthy();
    expect([...mockFiles.keys()]).toEqual([expect.stringMatching(/^daylight-auto-\d{4}-\d{2}-\d{2}-\d{4}\.json$/)]);
    expect(screen.getByText(/^Zuletzt gesichert am/)).toBeTruthy();
    expect(Alert.alert).toHaveBeenCalledWith('Gesichert');
  });

  it('points to the import when the folder already holds backups, perhaps from the old phone', async () => {
    (Alert.alert as jest.Mock).mockClear();
    const old = new Uint8Array(5000);
    mockFiles.set('daylight-auto-2026-08-01-2100.json', old);
    await render(<AutoBackupScreen />);
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Ordner wählen' })));
    expect(useSettingsStore.getState().settings?.auto_backup_dir).toBeNull();
    const [title, body, buttons] = (Alert.alert as jest.Mock).mock.calls[0]!;
    expect(title).toBe('Hier liegen schon Sicherungen');
    expect(body).toContain('„Importieren“');
    // "Ordner trotzdem verwenden" goes ahead; the old backup stays next to the new one.
    await act(async () => buttons.find((button: { text: string }) => button.text === 'Ordner trotzdem verwenden').onPress());
    expect(useSettingsStore.getState().settings?.auto_backup_dir).toBe(DIR);
    expect(mockFiles.get('daylight-auto-2026-08-01-2100.json')).toBe(old);
    expect(mockFiles.size).toBe(2);
  });

  it('shows a folder that went away, and the app carries on', async () => {
    useSettingsStore.getState().update({ auto_backup_dir: DIR });
    mockGone = true;
    await render(<AutoBackupScreen />);
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Jetzt sichern' })));
    expect(Alert.alert).toHaveBeenCalledWith('Sicherung fehlgeschlagen', expect.stringContaining('nicht mehr erreichbar'));
    expect(screen.getByText(/nicht mehr erreichbar/)).toBeTruthy();
    expect(screen.getByText('Noch keine automatische Sicherung')).toBeTruthy();
  });

  it('says so when the folder picker fails, and keeps the settings', async () => {
    mockPickBackupFolder.mockRejectedValueOnce(new FolderPickerError(new Error('unregistered ActivityResultLauncher')));
    await render(<AutoBackupScreen />);
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Ordner wählen' })));
    expect(Alert.alert).toHaveBeenCalledWith('Etwas ist schiefgelaufen', expect.stringContaining('Ordnerwähler ließ sich nicht öffnen'));
    expect(useSettingsStore.getState().settings?.auto_backup_dir).toBeNull();
  });

  it('saves once by hand while the row says so, and a second tap meanwhile does nothing', async () => {
    await render(<AutoBackupScreen />);
    const row = () => screen.getByRole('button', { name: /^Sicherung in Ordner speichern/ });
    await act(async () => fireEvent.press(row()));
    await act(async () => fireEvent.press(row()));
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
    expect(mockSaveToPickedDirectory).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Sicherung in Ordner speichern, Sichert …' })).toBeTruthy();
    await act(async () => mockFinishSave?.(true));
    expect(Alert.alert).toHaveBeenCalledWith('Gespeichert');
    expect(screen.getByRole('button', { name: 'Sicherung in Ordner speichern' })).toBeTruthy();
    await act(async () => fireEvent.press(row()));
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
    expect(mockSaveToPickedDirectory).toHaveBeenCalledTimes(2);
    await act(async () => mockFinishSave?.(false));
  });

  it('stays quiet when the folder pick is cancelled', async () => {
    (Alert.alert as jest.Mock).mockClear();
    mockPickBackupFolder.mockResolvedValueOnce(null);
    await render(<AutoBackupScreen />);
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Ordner wählen' })));
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(useSettingsStore.getState().settings?.auto_backup_dir).toBeNull();
  });
});
