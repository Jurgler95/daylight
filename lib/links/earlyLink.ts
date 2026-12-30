/**
 * A link tapped while the app is still loading. The router drops link events until its navigator
 * stands, which waits for the database and the settings. Such a link is kept here and opened by the
 * app shell as soon as the navigator is there, on top of whatever the app was started with, so the
 * newest tap always wins.
 */
let ready = false;
let initial: string | null = null;
let early: string | null = null;

/** Every link the system hands over (`app/+native-intent.ts`). Null keeps it from the router for now. */
export function linkArrived(url: string, isInitial: boolean): string | null {
  if (isInitial) {
    initial = url;
    // The start already read the newer link: once is enough.
    if (early === url) early = null;
    return url;
  }
  if (ready) return url;
  early = url === initial ? null : url;
  return null;
}

/** The navigator stands. Gives the link that came too early, once. */
export function navigatorReady(): string | null {
  ready = true;
  const url = early;
  early = null;
  return url;
}

/** The navigator is gone, for example while Android rebuilds the activity: links wait again. */
export function navigatorGone(): void {
  ready = false;
  initial = null;
}

/** "daylight://entry/new?date=…" as the path the router takes: "/entry/new?date=…". */
export function linkPath(url: string): string {
  return `/${url.replace(/^[a-z][a-z0-9+.-]*:\/*/i, '').replace(/^\/+/, '')}`;
}
