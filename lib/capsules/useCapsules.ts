import { getDb } from '@/db';
import { listCapsules, type Capsule, type ClosedCapsule } from '@/db/repositories/capsules';
import type { DateString } from '@/lib/dates';
import { cached, useQuery } from '@/lib/store/dataVersion';

import { isWaiting } from './rules';

/** Every letter by the day it opens, read once per data version. Content only for the opened ones. */
export function readCapsules(): Capsule[] {
  return cached('capsules', () => listCapsules(getDb()));
}

export function useCapsules(): Capsule[] {
  return useQuery(readCapsules, []);
}

export function useCapsule(id: number): Capsule | undefined {
  return useQuery(() => readCapsules().find((capsule) => capsule.id === id), [id]);
}

/** The letters "Post von dir" on "Heute" announces, earliest first. */
export function useWaitingCapsules(today: DateString): ClosedCapsule[] {
  return useQuery(() => readCapsules().filter((capsule): capsule is ClosedCapsule => isWaiting(capsule, today)), [today]);
}
