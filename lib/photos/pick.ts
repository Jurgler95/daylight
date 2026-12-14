import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { withLockSuspended } from '@/lib/lock/store';

import { photoFile } from './fileStore';
import { newPhotoName } from './store';

/** Long edge of a stored photo: sharp on a phone screen, about 300 KB, so years of days stay small. */
export const MAX_EDGE = 1600;
const QUALITY = 0.8;

/** Photos one entry can take from the app; more arrive only through an import. */
export const MAX_PHOTOS = 10;

/**
 * Lets the user pick up to `limit` photos with the system photo picker (no storage permission),
 * scales each down and stores a JPEG copy in the private photo folder. Returns the file names in
 * the order picked, empty when nothing was picked. The copies have no row yet; the editor adds them
 * on "Speichern", and a photo that never gets saved is swept on the next start.
 */
export async function pickPhotos(limit: number): Promise<string[]> {
  if (limit <= 0) return [];
  let result: ImagePicker.ImagePickerResult;
  try {
    // The picker is a system screen of its own; coming back from it must not lock the app.
    result = await withLockSuspended(() =>
      ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 1,
        exif: false,
        allowsMultipleSelection: limit > 1,
        selectionLimit: limit,
        orderedSelection: true,
      }),
    );
  } catch (error) {
    if (!isUnregisteredLauncher(error)) throw error;
    return pickWithFilePicker(limit);
  }
  if (result.canceled) return [];
  const names: string[] = [];
  for (const asset of result.assets.slice(0, limit)) names.push(await storeImage(asset.uri, asset));
  return names;
}

/**
 * Expo lost the photo picker's registration with the Android screen ("Attempting to launch an
 * unregistered ActivityResultLauncher"), seen on a phone in 1.5.2 though not in the emulator;
 * plugins/withSyncHostDestroy.js closes the known way there. It stays lost until the app restarts.
 */
export function isUnregisteredLauncher(error: unknown): boolean {
  return /unregistered ActivityResultLauncher/i.test(error instanceof Error ? error.message : String(error));
}

/** The way around it: the file picker (no ActivityResultLauncher of Expo's) for images. */
async function pickWithFilePicker(limit: number): Promise<string[]> {
  const result = await withLockSuspended(() => DocumentPicker.getDocumentAsync({ type: 'image/*', multiple: limit > 1, copyToCacheDirectory: true }));
  if (result.canceled) return [];
  const names: string[] = [];
  for (const asset of result.assets.slice(0, limit)) names.push(await storeImage(asset.uri));
  return names;
}

/** Scales a picked image down to `MAX_EDGE` and stores it; without known size it is measured first. */
async function storeImage(uri: string, size?: { width: number; height: number }): Promise<string> {
  const known = size ?? (await ImageManipulator.manipulate(uri).renderAsync());
  const context = ImageManipulator.manipulate(uri);
  if (Math.max(known.width, known.height) > MAX_EDGE) {
    context.resize(known.width >= known.height ? { width: MAX_EDGE } : { height: MAX_EDGE });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: QUALITY });
  const name = newPhotoName();
  const source = new File(saved.uri);
  source.moveSync(photoFile(name));
  dropPickerCopy(uri);
  return name;
}

/**
 * The picker hands over a full-size copy in the app's cache; once the scaled copy is stored it is
 * not needed. Only a file inside the cache goes, never the original in the gallery.
 */
function dropPickerCopy(uri: string): void {
  if (!uri.startsWith(Paths.cache.uri)) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Left for "Alle Daten löschen", which clears the cache.
  }
}
