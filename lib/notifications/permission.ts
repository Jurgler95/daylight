import { create } from 'zustand';

/**
 * Whether the system lets Daylight show notifications, as last read; null until the first read. In
 * state because it can change outside the app: granted later in the system settings, everything planned
 * has to be set then. `client.ts` writes it on every read and after every request.
 */
export const useNotificationPermission = create<{ granted: boolean | null }>(() => ({ granted: null }));
