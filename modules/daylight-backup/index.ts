import { requireOptionalNativeModule } from 'expo';

/**
 * Writes the backup ZIP natively on a background thread (`DaylightBackupModule.kt`): the JSON as
 * `daylight.json`, each photo under `photos/` (`ARCHIVE_JSON`, `ARCHIVE_PHOTOS` in
 * `lib/export/archive.ts`). Null where the native module is missing: iOS, the
 * web, Expo Go and Jest.
 */
export interface DaylightBackupModule {
  /**
   * Writes the ZIP into `target`, a `content://` document or a `file://` path, replacing what it
   * held. `photos` are `file://` URIs; a photo that is gone meanwhile is left out.
   */
  writeZip(target: string, json: string, photos: string[]): Promise<void>;
  /**
   * Renames `target` (a `content://` document or a `file://` path) within its folder and resolves
   * with the name it has afterwards: a provider adds " (1)" when the name is taken. Rejects when the
   * provider cannot rename.
   */
  rename(target: string, name: string): Promise<string>;
}

export default requireOptionalNativeModule<DaylightBackupModule>('DaylightBackup');
