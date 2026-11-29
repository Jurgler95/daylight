import type { Release } from '..';
import { compareVersions, groupForChangelog, initialSeen, releasesSince, whatsNewPoints } from '../whatsNew';

const r = (version: string, de: string[], store?: true): Release => ({ version, date: '2026-11-29', changes: { de, en: de }, ...(store ? { store } : {}) });

// Newest first, like RELEASES.
const RELEASES: Release[] = [
  r('1.2.1', ['Patch nach dem Store-Release']),
  r('1.2.0', ['Gebündelt A', 'Gebündelt B', 'Gebündelt C', 'Gebündelt D'], true),
  r('1.1.3', ['Wischen']),
  r('1.1.2', ['Blur', 'Archiv']),
  r('1.1.1', ['Fotos']),
  r('1.0.41', ['Alt'], true),
  r('1.0.40', ['Älter']),
];

describe('compareVersions', () => {
  it('compares by number, not by text', () => {
    expect(compareVersions('1.0.10', '1.0.9')).toBeGreaterThan(0);
    expect(compareVersions('1.1.0', '1.0.41')).toBeGreaterThan(0);
    expect(compareVersions('1.1.3', '1.1.3')).toBe(0);
  });
});

describe('releasesSince', () => {
  it('takes the GitHub versions between the seen and the running one, newest first', () => {
    expect(releasesSince('1.1.1', '1.1.3', RELEASES).map((x) => x.version)).toEqual(['1.1.3', '1.1.2']);
  });

  it('lets a store release stand for the versions it sums up', () => {
    expect(releasesSince('1.0.41', '1.2.1', RELEASES).map((x) => x.version)).toEqual(['1.2.1', '1.2.0']);
  });

  it('is empty when nothing is newer', () => {
    expect(releasesSince('1.2.1', '1.2.1', RELEASES)).toEqual([]);
    expect(releasesSince('1.2.1', '1.1.3', RELEASES)).toEqual([]);
  });
});

describe('whatsNewPoints', () => {
  it('takes the first point of each version before any second one, at most three', () => {
    expect(whatsNewPoints(releasesSince('1.1.0', '1.1.3', RELEASES), 'de')).toEqual(['Wischen', 'Blur', 'Fotos']);
    expect(whatsNewPoints(releasesSince('1.1.1', '1.1.3', RELEASES), 'de')).toEqual(['Wischen', 'Blur', 'Archiv']);
  });

  it('fills up from a store release after the newer patch', () => {
    expect(whatsNewPoints(releasesSince('1.0.41', '1.2.1', RELEASES), 'de')).toEqual(['Patch nach dem Store-Release', 'Gebündelt A', 'Gebündelt B']);
  });
});

describe('initialSeen', () => {
  it('starts a fresh install at the running version and an update at the one before', () => {
    expect(initialSeen('1.1.3', true, RELEASES)).toBe('1.1.3');
    expect(initialSeen('1.1.3', false, RELEASES)).toBe('1.1.2');
  });
});

describe('groupForChangelog', () => {
  it('folds the GitHub versions into the store release that sums them up', () => {
    const groups = groupForChangelog(RELEASES).map((g) => [g.release.version, g.included.map((x) => x.version)]);
    expect(groups).toEqual([
      ['1.2.1', []],
      ['1.2.0', ['1.1.3', '1.1.2', '1.1.1']],
      ['1.0.41', []],
      ['1.0.40', []],
    ]);
  });

  it('leaves GitHub versions after the newest store release on their own', () => {
    const groups = groupForChangelog(RELEASES.slice(2)).map((g) => g.release.version);
    expect(groups).toEqual(['1.1.3', '1.1.2', '1.1.1', '1.0.41', '1.0.40']);
  });
});
