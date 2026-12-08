import { AppState } from 'react-native';

/**
 * Work on the JavaScript thread in slices, so taps get through in between: the automatic backup
 * checks the fingerprint of the JSON this way. The ZIP with the photos is written natively.
 */

/** Longest stretch a run may hold the JavaScript thread before it pauses. */
export const SLICE_MS = 12;

/** The run was given up: "Alle Daten löschen", the backup turned off or moved to another folder. */
export class Cancelled extends Error {
  override readonly name = 'Cancelled';
}

/**
 * Lets taps and frames come first. In the foreground that is the next turn of the event loop. In the
 * background there is nothing on screen to keep responsive, and React Native holds every timer
 * while the app is not in front, so a pause there would stop the run until the app is opened again:
 * the run carries straight on, as it did before it worked in slices. A pause that has begun ends as
 * soon as the app leaves the front, too, since its timer would no longer fire.
 */
export function nextTurn(): Promise<void> {
  if (AppState.currentState !== 'active') return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      subscription.remove();
      resolve();
    };
    const timer = setTimeout(done, 0);
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'active') done();
    });
  });
}

/**
 * A `tick` to call between steps: it pauses once the current slice is used up and gives up
 * (`Cancelled`) when the run is no longer wanted. `sliceMs` 0 pauses at every tick (tests).
 */
export function slicer(pause: () => Promise<void> = nextTurn, wanted: () => boolean = () => true, sliceMs: number = SLICE_MS): () => Promise<void> {
  let started = Date.now();
  return async () => {
    if (sliceMs > 0 && Date.now() - started < sliceMs) return;
    await pause();
    if (!wanted()) throw new Cancelled();
    started = Date.now();
  };
}
