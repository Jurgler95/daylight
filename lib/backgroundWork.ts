/**
 * Long computations on the JavaScript thread (outlook, hint for tomorrow, links) in short slices with
 * a real pause in between. A pause of 0 ms is none: React Native runs due timers before ordinary
 * rendering, so slices that follow each other at once can hold back a screen that was just tapped.
 */

/** Longest stretch at a time, half a frame at 60 Hz. */
export const WORK_SLICE_MS = 8;
/** Free time after each slice, about a frame: one computation leaves two thirds of the thread to the app, two at once a third. */
export const WORK_PAUSE_MS = 16;

/**
 * Calls `step` until it returns true (finished), never within the current call. `cancelled` is asked
 * before each slice. A single step longer than a slice cannot be interrupted, so steps should be small.
 */
export function runInSlices(step: () => boolean, cancelled: () => boolean): void {
  const slice = () => {
    if (cancelled()) return;
    const started = performance.now();
    do {
      if (step()) return;
    } while (performance.now() - started < WORK_SLICE_MS);
    setTimeout(slice, WORK_PAUSE_MS);
  };
  setTimeout(slice, 0);
}
