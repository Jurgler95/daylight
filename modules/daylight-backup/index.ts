import { requireOptionalNativeModule } from 'expo';

/**
 * Writes the backup ZIP natively on a background thread (`DaylightBackupModule.kt`): the JSON as
 * `daylight.json`, each photo under `photos/`. Null where the native module is missing: iOS, the
 * web, Expo Go and Jest.
 */
export interface DaylightBackupModule {
  /**
   * Writes the ZIP into `target`, a `content://` document or a `file://` path, replacing what it
   * held. `photos` are `file://` URIs; a photo that is gone meanwhile is left out.
   */
  writeZip(target: string, json: string, photos: string[]): Promise<void>;
}

export default requireOptionalNativeModule<DaylightBackupModule>('DaylightBackup');
