import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { photoUri } from '@/lib/photos/fileStore';
import type { CardPhoto } from '@/lib/summary/share';

/** Long edge of a photo on a story card: the card is 1080 wide, more would only make the PNG heavier. */
export const SHARE_PHOTO_EDGE = 1080;
const QUALITY = 0.85;

/**
 * Scales a stored photo down for a story card and returns it as JPEG in Base64. Only called once
 * "Foto zeigen" is switched on (E4, E13). The manipulator leaves a copy in the cache; it goes right
 * away. A card that is shared stays in the cache as PNG (`shareBase64`), since the app it goes to
 * may still read it after the share sheet closes; the next share of the same card overwrites it and
 * "Alle Daten löschen" clears it.
 */
export async function loadSharePhoto(file: string): Promise<CardPhoto> {
  const original = await ImageManipulator.manipulate(photoUri(file)).renderAsync();
  let image = original;
  try {
    if (Math.max(original.width, original.height) > SHARE_PHOTO_EDGE) {
      image = await ImageManipulator.manipulate(original)
        .resize(original.width >= original.height ? { width: SHARE_PHOTO_EDGE } : { height: SHARE_PHOTO_EDGE })
        .renderAsync();
    }
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: QUALITY, base64: true });
    dropCopy(saved.uri);
    if (!saved.base64) throw new Error('The photo could not be read');
    return { base64: saved.base64, width: saved.width, height: saved.height };
  } finally {
    if (image !== original) image.release();
    original.release();
  }
}

function dropCopy(uri: string): void {
  try {
    const copy = new File(uri);
    if (copy.exists) copy.delete();
  } catch {
    // Left for "Alle Daten löschen", which clears the cache (`COPY_FOLDERS` in lib/export/files).
  }
}
