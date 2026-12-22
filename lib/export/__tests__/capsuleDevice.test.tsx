import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import '@/lib/i18n';
import { createEntry, getSettings, listCapsules, listMoods, readCapsuleRows, sealCapsule, setPhotos, updateSettings, type NewCapsule } from '@/db/repositories';
import { createTestDb } from '@/db/testDb';
import type { Database } from '@/db/types';
import { openCapsuleDraft, writeCapsuleDraft } from '@/lib/capsules/draft';
import { capsuleDraftStorage } from '@/lib/capsules/draftFile';
import { addDaysToDateString, today, type DateString } from '@/lib/dates';
import { useEntryEditor } from '@/lib/entry/useEntryEditor';
import { filePhotoStore } from '@/lib/photos/fileStore';
import { useDataVersion } from '@/lib/store/dataVersion';
import { useSettingsStore } from '@/lib/store/settingsStore';
import { useAppBootstrap } from '@/lib/useAppBootstrap';

import DeleteDataScreen from '../../../app/more/delete';
import ImportScreen from '../../../app/more/import';
import { runAutoBackup } from '../auto';
import { storageFolder } from '../autoFolder';
import { readImportBytes, readImportFile, usePendingImport } from '../pending';
import { buildExport } from '../serialize';
import { saveImportUndo } from '../undo';
import { fileUndoStorage, keptPhotoNames } from '../undoFile';
import { useImportUndo } from '../useImportUndo';

/**
 * Letters and the draft of one on a phone: the real file stores, start, import, undo, automatic
 * backup and "Alle Daten löschen", over a file system in memory and a stand-in for the native ZIP
 * writer. What is lost here, somebody would notice only months later.
 */
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@expo/vector-icons/Ionicons', () => ({ __esModule: true, default: Object.assign(() => null, { font: {} }) }));
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => ({ __esModule: true, default: Object.assign(() => null, { font: {} }) }));
jest.mock('expo-font', () => ({ loadAsync: async () => undefined }));
jest.mock('expo-sharing', () => ({}));
jest.mock('expo-document-picker', () => ({}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
  usePathname: () => '/',
  useNavigation: () => ({ isFocused: () => true, dispatch: jest.fn(), addListener: () => () => undefined }),
}));
jest.mock('expo-router/react-navigation', () => ({ usePreventRemove: () => undefined }));

/** Every file by its URI. */
const mockDisk = new Map<string, Uint8Array>();
jest.mock('expo-file-system', () => {
  const join = (parts: (string | { uri: string })[]) => parts.map((part) => (typeof part === 'string' ? part : part.uri)).join('/');
  class File {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = join(parts);
    }
    get name() {
      return this.uri.split('/').pop()!;
    }
    get exists() {
      return mockDisk.has(this.uri);
    }
    get size() {
      return mockDisk.get(this.uri)?.length ?? 0;
    }
    bytesSync() {
      return mockDisk.get(this.uri)!;
    }
    textSync() {
      return new TextDecoder().decode(this.bytesSync());
    }
    write(content: string | Uint8Array) {
      mockDisk.set(this.uri, typeof content === 'string' ? new Uint8Array(Buffer.from(content)) : content);
    }
    delete() {
      mockDisk.delete(this.uri);
    }
  }
  class Directory {
    uri: string;
    exists = true;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = join(parts);
    }
    create() {}
    list() {
      return [...mockDisk.keys()].filter((uri) => uri.startsWith(`${this.uri}/`) && !uri.slice(this.uri.length + 1).includes('/')).map((uri) => new File(uri));
    }
    createFile(name: string) {
      const file = new File(this, name);
      file.write('');
      return file;
    }
    delete() {
      for (const uri of [...mockDisk.keys()]) if (uri.startsWith(`${this.uri}/`)) mockDisk.delete(uri);
    }
  }
  return { File, Directory, FileMode: {}, Paths: { document: new Directory('file:///doc'), cache: new Directory('file:///cache') } };
});
/** Like `DaylightBackupModule.kt`: the JSON, each file under its own name, one that is gone left out. */
jest.mock('@/modules/daylight-backup', () => ({
  __esModule: true,
  default: {
    writeZip: async (target: string, json: string, photos: string[]) => {
      const fflate = require('fflate');
      const files = photos.filter((uri) => mockDisk.has(uri)).map((uri) => [`photos/${uri.split('/').pop()}`, mockDisk.get(uri)]);
      mockDisk.set(target, fflate.zipSync({ 'daylight.json': fflate.strToU8(json), ...Object.fromEntries(files) }));
    },
    rename: async (target: string, name: string) => {
      const to = `${target.slice(0, target.lastIndexOf('/'))}/${name}`;
      mockDisk.set(to, mockDisk.get(target)!);
      mockDisk.delete(target);
      return name;
    },
  },
}));
const mockReminders = { hasPermission: async () => false, createChannel: jest.fn(), cancelAll: jest.fn(), schedule: jest.fn(), setMoods: jest.fn(), dismiss: jest.fn() };
jest.mock('@/modules/daylight-reminders', () => ({
  __esModule: true,
  get default() {
    return mockReminders;
  },
}));
jest.mock('@/lib/health/client', () => ({ revokeAccess: async () => undefined }));

let mockDb: Database;
jest.mock('@/db/client', () => ({ getDb: () => mockDb, DATABASE_NAME: 'test.db' }));
jest.mock('@/db', () => ({
  getDb: () => mockDb,
  runMigrations: async () => undefined,
  dropDatabaseFile: () => {
    mockDb = require('@/db/testDb').createTestDb();
  },
}));

const NOW = today();
const WORD = 'Xylophon';
const photo = (name: string, byte = 1) => filePhotoStore.write(name, new Uint8Array([byte]));
const photosOnDisk = () => filePhotoStore.list().sort();
const seal = (patch: Partial<NewCapsule> = {}, written: DateString = NOW, now?: string) =>
  sealCapsule(mockDb, { body: `${WORD} am Morgen`, open_on: addDaysToDateString(written, 30), predictions: [], questions: [WORD], photos: [], ...patch }, written, now);
const draftWith = (...photos: string[]) =>
  writeCapsuleDraft(capsuleDraftStorage, 'new', { body: `${WORD} im Entwurf`, predictions: [], questions: [], photos, term: { kind: 'months', months: 12 }, reply_to: null });
const draftNow = () => openCapsuleDraft(capsuleDraftStorage, mockDb, 'new', NOW, filePhotoStore.has);

async function start() {
  const { result } = await renderHook(() => useAppBootstrap());
  await waitFor(() => expect(result.current.state).toBe('ready'));
}
async function openImport(file: Parameters<ReturnType<typeof usePendingImport.getState>['set']>[0]) {
  await act(async () => usePendingImport.getState().set(file));
  await render(<ImportScreen />);
}
const press = (label: string) => act(async () => fireEvent.press(screen.getByText(label)));
/** Everything alerts have said so far. */
const alerts = () => JSON.stringify(jest.mocked(Alert.alert).mock.calls);
const lastAlert = () => jest.mocked(Alert.alert).mock.calls.at(-1)!;

beforeEach(() => {
  mockDisk.clear();
  mockDb = createTestDb();
  useDataVersion.getState().bump();
  useSettingsStore.getState().load();
  mockReminders.dismiss.mockClear();
  jest.spyOn(Alert, 'alert').mockClear().mockImplementation(() => undefined);
});

it('a start keeps the photos of a sealed letter and of a draft, and sweeps the rest', async () => {
  photo('sealed.jpg');
  photo('draft.jpg');
  photo('left.jpg');
  seal({ photos: ['sealed.jpg'] });
  draftWith('draft.jpg');
  expect(keptPhotoNames()).toEqual(new Set(['draft.jpg']));
  await start();
  await start();
  expect(photosOnDisk()).toEqual(['draft.jpg', 'sealed.jpg']);
  expect(draftNow()?.photos).toEqual(['draft.jpg']);
});

it('the automatic backup hands the photos of a letter to the native writer, and its file restores them', async () => {
  photo('sealed.jpg', 7);
  photo('draft.jpg');
  seal({ photos: ['sealed.jpg'] });
  draftWith('draft.jpg');
  updateSettings(mockDb, { auto_backup_dir: 'file:///sd' });
  expect(await runAutoBackup({ db: mockDb, folder: storageFolder('file:///sd'), store: filePhotoStore, appVersion: '1' })).toBe('written');
  const uri = [...mockDisk.keys()].find((key) => key.startsWith('file:///sd/'))!;
  expect(uri).toMatch(/\.zip$/);
  const bytes = mockDisk.get(uri)!;
  expect(photosOnDisk()).toEqual(['draft.jpg', 'sealed.jpg']);

  // Another phone.
  mockDisk.clear();
  mockDb = createTestDb();
  useDataVersion.getState().bump();
  await openImport(readImportBytes('auto.zip', bytes));
  expect(screen.getByText(/Die Datei enthält 1 Brief an dich\./)).toBeTruthy();
  expect(JSON.stringify(screen.toJSON())).not.toContain(WORD);
  await press('Importieren');
  await waitFor(() => expect(lastAlert()?.[0]).toBe('Import abgeschlossen'));
  await start();
  expect(photosOnDisk()).toEqual(['sealed.jpg']);
  expect(filePhotoStore.read('sealed.jpg')).toEqual(new Uint8Array([7]));
  expect(readCapsuleRows(mockDb).photos.map((row) => row.file_name)).toEqual(['sealed.jpg']);
});

it('a replace names the letters it deletes, spares the draft, and undoing brings letters and photos back', async () => {
  photo('sealed.jpg');
  photo('draft.jpg');
  seal({ photos: ['sealed.jpg'] });
  draftWith('draft.jpg');
  const before = buildExport(mockDb, '1', 'X');
  const other = createTestDb();
  createEntry(other, { date: '2026-08-01', time: '09:00', mood_id: listMoods(other)[0]!.id });
  await openImport(readImportFile('b.json', JSON.stringify(buildExport(other, '1'))));
  const lost = '1 versiegelter Brief geht verloren, du hast ihn noch nicht gelesen.';
  expect(screen.queryByText(lost)).toBeNull();
  await press('Ersetzen');
  expect(screen.getByText(lost)).toBeTruthy();
  await press('Importieren');
  expect(lastAlert()[1]).toContain(lost);
  await act(async () => lastAlert()[2]!.find((button) => button.text === 'Ersetzen')!.onPress!());
  await waitFor(() => expect(lastAlert()[0]).toBe('1 Eintrag importiert'));
  expect(listCapsules(mockDb)).toEqual([]);
  await start();
  expect(photosOnDisk()).toEqual(['draft.jpg', 'sealed.jpg']);

  // A letter since then is lost, and the question says so.
  await act(async () => new Promise((resolve) => setTimeout(resolve, 5)));
  seal({ body: 'Danach' });
  const { result } = await renderHook(() => useImportUndo());
  await act(async () => result.current.undo());
  expect(lastAlert()[1]).toContain('1 Brief, den du seitdem geschrieben hast, geht verloren.');
  await act(async () => lastAlert()[2]!.find((button) => button.text === 'Rückgängig machen')!.onPress!());
  expect(lastAlert()).toEqual(['Import rückgängig gemacht', 'Dein Tagebuch ist wieder auf dem Stand vor dem Import.']);
  expect(buildExport(mockDb, '1', 'X')).toEqual(before);
  await start();
  expect(photosOnDisk()).toEqual(['draft.jpg', 'sealed.jpg']);
  expect(draftNow()?.body).toBe(`${WORD} im Entwurf`);
  expect(alerts()).not.toContain(WORD);
});

it('a file with neither entries nor letters stays blocked', async () => {
  await openImport(readImportFile('b.json', JSON.stringify(buildExport(createTestDb(), '1'))));
  await press('Importieren');
  expect(Alert.alert).not.toHaveBeenCalled();
  expect(usePendingImport.getState().file).not.toBeNull();
  await act(async () => usePendingImport.getState().set(null));
});

it('a failed import shows no word of a letter', async () => {
  const other = createTestDb();
  sealCapsule(other, { body: WORD, open_on: addDaysToDateString(NOW, 30), predictions: [WORD], questions: [], photos: [] }, NOW);
  const file = readImportFile('b.json', JSON.stringify(buildExport(other, '1')));
  if (file.kind !== 'json') throw new Error('JSON erwartet');
  // Past the check on purpose, so the database itself refuses the row.
  file.payload.time_capsule_items![0]!.text = null as never;
  await openImport(file);
  await press('Importieren');
  await waitFor(() => expect(lastAlert()?.[0]).toBe('Import fehlgeschlagen'));
  expect(alerts()).not.toContain(WORD);
  expect(listCapsules(mockDb)).toEqual([]);
  await act(async () => usePendingImport.getState().set(null));
});

it('deleting an entry leaves a photo file a letter points to as well', async () => {
  photo('shared.jpg');
  photo('own.jpg');
  const entry = createEntry(mockDb, { date: NOW, time: '09:00', mood_id: listMoods(mockDb)[0]!.id });
  setPhotos(mockDb, entry.id, ['shared.jpg', 'own.jpg']);
  seal({ photos: ['shared.jpg'] });
  useDataVersion.getState().bump();
  const { result } = await renderHook(() => useEntryEditor({ kind: 'edit', id: entry.id }));
  await act(async () => result.current.remove());
  expect(photosOnDisk()).toEqual(['shared.jpg']);
});

it('"Alle Daten löschen" removes letters, draft, undo and what is still on the screen', async () => {
  photo('sealed.jpg');
  photo('draft.jpg');
  const due = seal({ photos: ['sealed.jpg'] }, addDaysToDateString(NOW, -30));
  seal({ body: 'Noch nicht' });
  draftWith('draft.jpg');
  saveImportUndo(fileUndoStorage, buildExport(mockDb, '1'), { doneAt: new Date().toISOString(), fileName: 'x', added: 1, healthInBackup: false });
  await render(<DeleteDataScreen />);
  await act(async () => fireEvent.changeText(screen.getByPlaceholderText('LÖSCHEN'), 'LÖSCHEN'));
  await act(async () => fireEvent.press(screen.getAllByText('Alle Daten löschen').at(-1)!));
  await waitFor(() => expect(lastAlert()?.[0]).toBe('Alle Daten gelöscht'));
  expect(mockReminders.dismiss).toHaveBeenCalledWith([`capsule:${due.id}`]);
  expect(listCapsules(mockDb)).toEqual([]);
  expect(getSettings(mockDb).capsule_new_year_done).toBeNull();
  expect([...mockDisk.keys()]).toEqual([]);
});
