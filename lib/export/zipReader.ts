import { inflateSync, strFromU8 } from 'fflate';

/**
 * Reads single entries out of a ZIP without loading the whole file: first the central directory at
 * the end, then each entry only when asked for. A backup of another app with years of photos can be
 * hundreds of MB; read at once and unpacked at once it no longer fit into memory.
 */

/** Random access to the bytes of a file: `read` returns at most `length` bytes from `offset`. */
export interface ByteSource {
  readonly size: number;
  read(offset: number, length: number): Uint8Array;
}

/**
 * Files by name whose bytes are read only on `get`: a map to the outside, so the importers take it
 * like the map of an archive unpacked whole, but iterating the values reads every file, one at a
 * time. The importers only ever ask for the files they write.
 */
export class LazyFiles implements ReadonlyMap<string, Uint8Array> {
  constructor(
    /** Name to the key `load` knows it by (the path in the archive). */
    private readonly paths: ReadonlyMap<string, string>,
    private readonly load: (path: string) => Uint8Array | undefined,
  ) {}

  get size(): number {
    return this.paths.size;
  }

  has(name: string): boolean {
    return this.paths.has(name);
  }

  get(name: string): Uint8Array | undefined {
    const path = this.paths.get(name);
    return path === undefined ? undefined : this.load(path);
  }

  keys(): MapIterator<string> {
    return this.paths.keys();
  }

  *values(): MapIterator<Uint8Array> {
    for (const name of this.paths.keys()) yield this.get(name)!;
  }

  *entries(): MapIterator<[string, Uint8Array]> {
    for (const name of this.paths.keys()) yield [name, this.get(name)!];
  }

  [Symbol.iterator](): MapIterator<[string, Uint8Array]> {
    return this.entries();
  }

  forEach(callback: (value: Uint8Array, key: string, map: ReadonlyMap<string, Uint8Array>) => void, thisArg?: unknown): void {
    for (const [name, bytes] of this.entries()) callback.call(thisArg, bytes, name, this);
  }

  /** The same lazy reading under other names: `rename` gives a file's new name, or null to leave it out. */
  select(rename: (name: string) => string | null): LazyFiles {
    const paths = new Map<string, string>();
    for (const [name, path] of this.paths) {
      const renamed = rename(name);
      if (renamed !== null) paths.set(renamed, path);
    }
    return new LazyFiles(paths, this.load);
  }
}

export class ZipReadError extends Error {
  override readonly name = 'ZipReadError';
}

interface CentralEntry {
  method: number;
  compressedSize: number;
  size: number;
  localOffset: number;
}

const EOCD = 0x06054b50;
const EOCD64 = 0x06064b50;
const EOCD64_LOCATOR = 0x07064b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;
const ZIP64_EXTRA = 0x0001;
const MAX32 = 0xffffffff;
const MAX16 = 0xffff;
/** End record (22 bytes) plus the longest comment it may carry. */
const TAIL = 22 + MAX16;

const u16 = (bytes: Uint8Array, at: number) => bytes[at]! | (bytes[at + 1]! << 8);
const u32 = (bytes: Uint8Array, at: number) => (bytes[at]! | (bytes[at + 1]! << 8) | (bytes[at + 2]! << 16) | (bytes[at + 3]! << 24)) >>> 0;
/** 64-bit little endian as a number; exact below 2^53, far beyond any file a phone reads. */
const u64 = (bytes: Uint8Array, at: number) => u32(bytes, at) + u32(bytes, at + 4) * 2 ** 32;

function readExactly(source: ByteSource, offset: number, length: number): Uint8Array {
  if (offset < 0 || length < 0 || offset + length > source.size) throw new ZipReadError('ZIP-Datei unvollständig');
  const bytes = source.read(offset, length);
  if (bytes.length < length) throw new ZipReadError('ZIP-Datei unvollständig');
  return bytes.length === length ? bytes : bytes.subarray(0, length);
}

/** True when the source starts like a ZIP file ("PK\3\4"). */
export function sourceIsZip(source: ByteSource): boolean {
  if (source.size < 4) return false;
  const head = source.read(0, 4);
  return head.length >= 4 && u32(head, 0) === LOCAL;
}

/** Where the central directory lies, from the end record (or its ZIP64 counterpart). */
function findDirectory(source: ByteSource): { offset: number; size: number; count: number } {
  const tailLength = Math.min(source.size, TAIL);
  const tailStart = source.size - tailLength;
  const tail = readExactly(source, tailStart, tailLength);
  let at = -1;
  for (let i = tail.length - 22; i >= 0; i--) {
    if (u32(tail, i) === EOCD) {
      at = i;
      break;
    }
  }
  if (at < 0) throw new ZipReadError('ZIP-Datei nicht lesbar');
  let count = u16(tail, at + 10);
  let size = u32(tail, at + 12);
  let offset = u32(tail, at + 16);
  if (count === MAX16 || size === MAX32 || offset === MAX32) {
    const locatorAt = tailStart + at - 20;
    const locator = readExactly(source, locatorAt, 20);
    if (u32(locator, 0) !== EOCD64_LOCATOR) throw new ZipReadError('ZIP-Datei nicht lesbar');
    const record = readExactly(source, u64(locator, 8), 56);
    if (u32(record, 0) !== EOCD64) throw new ZipReadError('ZIP-Datei nicht lesbar');
    count = u64(record, 32);
    size = u64(record, 40);
    offset = u64(record, 48);
  }
  return { offset, size, count };
}

/** Sizes and offset that did not fit 32 bits, from the ZIP64 extra field, in the order the format fixes. */
function applyZip64(extra: Uint8Array, entry: CentralEntry): void {
  let at = 0;
  while (at + 4 <= extra.length) {
    const id = u16(extra, at);
    const length = u16(extra, at + 2);
    if (id === ZIP64_EXTRA) {
      let field = at + 4;
      const end = field + length;
      const next = () => {
        if (field + 8 > end) throw new ZipReadError('ZIP-Datei nicht lesbar');
        const value = u64(extra, field);
        field += 8;
        return value;
      };
      if (entry.size === MAX32) entry.size = next();
      if (entry.compressedSize === MAX32) entry.compressedSize = next();
      if (entry.localOffset === MAX32) entry.localOffset = next();
      return;
    }
    at += 4 + length;
  }
}

/**
 * Opens an archive by its central directory. Names lose a leading "/" (Daylio writes absolute
 * names); folders are left out. Throws `ZipReadError` when the file is no readable ZIP.
 */
export function openZip(source: ByteSource): LazyFiles {
  const directory = findDirectory(source);
  const bytes = readExactly(source, directory.offset, directory.size);
  const entries = new Map<string, CentralEntry>();
  let at = 0;
  for (let i = 0; i < directory.count; i++) {
    if (at + 46 > bytes.length || u32(bytes, at) !== CENTRAL) throw new ZipReadError('ZIP-Datei nicht lesbar');
    const nameLength = u16(bytes, at + 28);
    const extraLength = u16(bytes, at + 30);
    const commentLength = u16(bytes, at + 32);
    const entry: CentralEntry = {
      method: u16(bytes, at + 10),
      compressedSize: u32(bytes, at + 20),
      size: u32(bytes, at + 24),
      localOffset: u32(bytes, at + 42),
    };
    const nameStart = at + 46;
    if (nameStart + nameLength + extraLength > bytes.length) throw new ZipReadError('ZIP-Datei nicht lesbar');
    applyZip64(bytes.subarray(nameStart + nameLength, nameStart + nameLength + extraLength), entry);
    // Bit 11 marks UTF-8 names; without it the bytes are taken one by one, as fflate does.
    const utf8 = (u16(bytes, at + 8) & 0x800) !== 0;
    const name = strFromU8(bytes.subarray(nameStart, nameStart + nameLength), !utf8).replace(/^\/+/, '');
    if (name && !name.endsWith('/')) entries.set(name, entry);
    at = nameStart + nameLength + extraLength + commentLength;
  }

  const load = (name: string): Uint8Array | undefined => {
    const entry = entries.get(name);
    if (!entry) return undefined;
    const local = readExactly(source, entry.localOffset, 30);
    if (u32(local, 0) !== LOCAL) throw new ZipReadError('ZIP-Datei nicht lesbar');
    // The local header has its own name and extra lengths; the sizes come from the directory,
    // since a streamed archive (data descriptor) leaves them zero here.
    const dataStart = entry.localOffset + 30 + u16(local, 26) + u16(local, 28);
    const data = readExactly(source, dataStart, entry.compressedSize);
    // A copy, so a stored entry never pins the bytes it was cut from (a whole file in memory).
    if (entry.method === 0) return new Uint8Array(data);
    if (entry.method !== 8) throw new ZipReadError('ZIP-Datei mit unbekannter Kompression');
    try {
      return entry.size > 0 ? inflateSync(data, { out: new Uint8Array(entry.size) }) : inflateSync(data);
    } catch {
      throw new ZipReadError('ZIP-Datei nicht lesbar');
    }
  };
  return new LazyFiles(new Map([...entries.keys()].map((name) => [name, name])), load);
}

/** Files under new names (`rename` gives null to leave one out), still read lazily when they were. */
export function selectFiles(files: ReadonlyMap<string, Uint8Array>, rename: (name: string) => string | null): ReadonlyMap<string, Uint8Array> {
  if (files instanceof LazyFiles) return files.select(rename);
  const selected = new Map<string, Uint8Array>();
  for (const [name, bytes] of files) {
    const renamed = rename(name);
    if (renamed !== null) selected.set(renamed, bytes);
  }
  return selected;
}

/** A source over bytes already in memory (tests, and files that came in whole). */
export function memorySource(bytes: Uint8Array): ByteSource {
  return { size: bytes.length, read: (offset, length) => bytes.subarray(offset, offset + length) };
}
