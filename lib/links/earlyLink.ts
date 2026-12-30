/**
 * A link tapped while the app is still loading. The router drops link events until its navigator
 * stands, which waits for the database and the settings. Such a link is kept here and opened by the
 * app shell as soon as the navigator is there, on top of whatever the app was started with, so the
 * newest tap always wins.
 */

/** The navigator that stands, by the token it got. A new one can stand before the old one is gone. */
let standing: symbol | null = null;
let initial: string | null = null;
let early: string | null = null;
/** The link the app started with, until a navigator stands and has opened it. */
let unopened: { url: string; at: number } | null = null;

/**
 * How long a start link waits for a rebuilt activity (unfolding while loading). Longer means the app
 * was left before it had loaded, and a later start from the icon must not bring the old link back.
 */
export const UNOPENED_MS = 60_000;

/** Every link the system hands over (`app/+native-intent.ts`). Null keeps it from the router for now. */
export function linkArrived(url: string, isInitial: boolean): string | null {
  if (isInitial) {
    let start = url;
    if (standing === null) {
      // Android rebuilt the activity before the link opened, and `withFreshLinks` emptied its intent.
      if (unopened && linkPath(url) === '/' && Date.now() - unopened.at < UNOPENED_MS) start = unopened.url;
      else unopened = linkPath(url) === '/' ? null : { url, at: Date.now() };
    }
    initial = start;
    // The start already read the newer link: once is enough.
    if (early === start) early = null;
    return start;
  }
  if (standing !== null) return url;
  early = url === initial ? null : url;
  return null;
}

/** The navigator stands. Gives the link that came too early, once, and the token to hand back when it goes. */
export function navigatorReady(): { link: string | null; token: symbol } {
  const token = Symbol('navigator');
  standing = token;
  const link = early;
  early = null;
  unopened = null;
  return { link, token };
}

/**
 * That navigator is gone, for example while Android rebuilds the activity: links wait again. An old
 * one that goes only after the next one stands changes nothing.
 */
export function navigatorGone(token: symbol): void {
  if (standing !== token) return;
  standing = null;
  initial = null;
}

/** "daylight://entry/new?date=…" as the path the router takes: "/entry/new?date=…". */
export function linkPath(url: string): string {
  return `/${url.replace(/^[a-z][a-z0-9+.-]*:\/*/i, '').replace(/^\/+/, '')}`;
}
