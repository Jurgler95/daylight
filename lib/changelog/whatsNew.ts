import type { Language } from '@/lib/i18n/language';

import { changesIn, RELEASES, type Release } from './index';

/** How many points the sheet after an update shows at most; the rest is one tap away in the changelog. */
export const WHATS_NEW_POINTS = 3;

/** Negative when `a` is older than `b`, by the numbers of "major.minor.patch". */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/**
 * The releases that came after `seen` up to `current`, newest first. A store release in that range
 * already sums up everything since the store release before it, so the versions older than the
 * newest store release in the range drop out.
 */
export function releasesSince(seen: string, current: string, releases: readonly Release[] = RELEASES): Release[] {
  const range = releases
    .filter((r) => compareVersions(r.version, seen) > 0 && compareVersions(r.version, current) <= 0)
    .sort((a, b) => compareVersions(b.version, a.version));
  const store = range.findIndex((r) => r.store);
  return store === -1 ? range : range.slice(0, store + 1);
}

/**
 * The few points worth showing after an update: the first, most important point of each release
 * newest first, then the second of each, and so on, up to `max`.
 */
export function whatsNewPoints(releases: readonly Release[], language: Language, max = WHATS_NEW_POINTS): string[] {
  const lists = releases.map((r) => changesIn(r, language));
  const points: string[] = [];
  for (let round = 0; points.length < max && lists.some((list) => list.length > round); round++) {
    for (const list of lists) {
      const point = list[round];
      if (points.length < max && point !== undefined) points.push(point);
    }
  }
  return points;
}

/**
 * The version to remember before anything was shown: on a fresh install the running one, so a new
 * journal starts without the sheet; after an update from a version before the sheet existed the
 * release before the running one, so the sheet shows what this update brought.
 */
export function initialSeen(current: string, freshInstall: boolean, releases: readonly Release[] = RELEASES): string {
  if (freshInstall) return current;
  const older = releases.filter((r) => compareVersions(r.version, current) < 0).sort((a, b) => compareVersions(b.version, a.version));
  return older[0]?.version ?? current;
}

/**
 * Store releases with the GitHub-only versions they sum up: every version between a store release
 * and the store release before it. Versions older than the first store release stand alone.
 */
export function groupForChangelog(releases: readonly Release[] = RELEASES): { release: Release; included: Release[] }[] {
  const sorted = [...releases].sort((a, b) => compareVersions(b.version, a.version));
  const groups: { release: Release; included: Release[] }[] = [];
  let pending: Release[] = [];
  // Oldest first: GitHub-only versions gather until the next store release takes them in. Before the
  // first store release nothing is known to be summed up, so those stay on their own.
  let seenStore = false;
  for (const release of [...sorted].reverse()) {
    if (!release.store) {
      if (seenStore) pending.push(release);
      else groups.push({ release, included: [] });
      continue;
    }
    groups.push({ release, included: pending.reverse() });
    pending = [];
    seenStore = true;
  }
  // GitHub-only versions after the newest store release are not summed up yet.
  for (const release of pending) groups.push({ release, included: [] });
  return groups.reverse();
}
