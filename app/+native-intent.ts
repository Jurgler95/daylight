import { linkArrived } from '@/lib/links/earlyLink';

/** Expo Router asks here for every link from outside. One that comes before the navigator stands waits (`lib/links/earlyLink.ts`). */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  return linkArrived(path, initial);
}
