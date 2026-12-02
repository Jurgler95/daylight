import { File, Paths } from 'expo-file-system';

/**
 * Where finished backtests outlive the app. Synchronous and tiny, so a start can read it before the
 * first screen asks for the outlook. Injectable for tests.
 */
export interface ResultStorage {
  read: () => string | null;
  write: (text: string) => void;
}

/**
 * One file in the app's private cache. Named `daylight-…`, so "Alle Daten löschen" removes it with
 * the other cached copies (`deleteCachedCopies`); Android may clear it at any time too, and then the
 * next start simply computes again.
 */
function cacheFile(): File {
  return new File(Paths.cache, 'daylight-outlook-results.json');
}

export const fileResultStorage: ResultStorage = {
  read: () => {
    try {
      const file = cacheFile();
      return file.exists ? file.textSync() : null;
    } catch {
      return null;
    }
  },
  write: (text) => {
    try {
      cacheFile().write(text);
    } catch {
      // Only a cache: without it the next start computes again.
    }
  },
};

let storage: ResultStorage = fileResultStorage;

/** FNV-1a over a string, 32 bits, from `seed`. */
function fnv(text: string, seed: number): number {
  let h = seed;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return h;
}

/**
 * A short stand-in for a signature, which holds the whole diary: two 32-bit hashes and the length,
 * so the file stays small and holds no diary text of its own.
 */
export function signatureKey(signature: string): string {
  return `${signature.length.toString(36)}.${fnv(signature, 2166136261).toString(36)}.${fnv(signature, 0x811c9dc5 ^ 0x5bd1e995).toString(36)}`;
}

/** At most this many results per kind; the outlook needs one, the hint today's and yesterday's. */
const KEEP = 3;

type Stored = Record<string, { key: string; value: unknown }[]>;

let memory: Stored | null = null;

/**
 * Tests: a storage of their own, or none (`null`) so nothing outlives a test. The copy in memory
 * goes with the old storage, so the next read starts from the new one, as after a restart.
 */
export function setResultStorage(next: ResultStorage | null): void {
  storage = next ?? { read: () => null, write: () => {} };
  memory = null;
}

function load(): Stored {
  if (memory) return memory;
  try {
    const parsed = JSON.parse(storage.read() ?? '{}') as unknown;
    memory = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Stored) : {};
  } catch {
    memory = {};
  }
  return memory;
}

/** The result stored for `signature` under `kind`, null when there is none. */
export function readResult<T>(kind: string, signature: string): T | null {
  const key = signatureKey(signature);
  const list = load()[kind];
  if (!Array.isArray(list)) return null;
  const hit = list.find((item) => item && item.key === key);
  return hit ? (hit.value as T) : null;
}

/** Keeps `value` for `signature` under `kind`, newest first, the oldest beyond `KEEP` dropped. */
export function writeResult(kind: string, signature: string, value: unknown): void {
  const key = signatureKey(signature);
  const stored = load();
  const list = Array.isArray(stored[kind]) ? stored[kind] : [];
  stored[kind] = [{ key, value }, ...list.filter((item) => item && item.key !== key)].slice(0, KEEP);
  storage.write(JSON.stringify(stored));
}

/** "Alle Daten löschen" and tests: nothing computed from the old diary stays, in memory or on disk. */
export function clearResults(): void {
  memory = {};
  storage.write('{}');
}
