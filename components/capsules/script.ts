/**
 * The two scenes of a letter as data, pure: what moves when, and what the picture looks like at any
 * moment. One clock per scene runs from 0 to 1; `sealPose` and `openPose` turn it into positions.
 * All functions are worklets, so the same numbers are drawn on the UI thread and checked in tests.
 */

export type Ease = 'linear' | 'inQuad' | 'outQuad' | 'inOutQuad' | 'outCubic' | 'inOutCubic';

export interface Step {
  /** Milliseconds from the start of the scene. */
  from: number;
  to: number;
  ease: Ease;
}

export type Touch = 'on' | 'tick' | 'landmark' | 'confirm';

export interface Script {
  duration: number;
  /** What the hand feels, at the moment it happens in the picture. */
  touches: readonly { at: number; touch: Touch }[];
}

const step = (from: number, to: number, ease: Ease): Step => ({ from, to, ease });

export const SEAL_STEPS = {
  /** The page leaves, the letter alone stays and shrinks. */
  page: step(0, 200, 'outQuad'),
  /** The sky comes up slowly behind it, while the letter is folded. */
  sky: step(80, 560, 'inOutQuad'),
  letterIn: step(0, 110, 'outQuad'),
  shrink: step(0, 200, 'outQuad'),
  /** While it is folded the letter is lifted, so the envelope rises below it and not through it. */
  lift: step(180, 640, 'inOutCubic'),
  lower: step(200, 480, 'inOutCubic'),
  upper: step(420, 700, 'inOutCubic'),
  envelope: step(550, 850, 'outCubic'),
  slide: step(850, 1150, 'inOutCubic'),
  flap: step(1150, 1420, 'inOutQuad'),
  seal: step(1420, 1560, 'inQuad'),
  give: step(1560, 1600, 'outQuad'),
  settle: step(1560, 1700, 'outQuad'),
  words: step(1700, 2000, 'outQuad'),
} as const;

export const SEAL_SCRIPT: Script = {
  duration: 2000,
  touches: [
    { at: 200, touch: 'tick' },
    { at: 420, touch: 'tick' },
    { at: 1560, touch: 'landmark' },
  ],
};

export const OPEN_STEPS = {
  press: step(0, 140, 'outQuad'),
  words: step(0, 260, 'outQuad'),
  /** The envelope comes back up as the seal gives way. */
  release: step(140, 340, 'outQuad'),
  halves: step(140, 480, 'outQuad'),
  halvesOut: step(300, 480, 'linear'),
  /** The broken sun sets its light free: it spreads quickly and fades slowly. */
  light: step(140, 760, 'outCubic'),
  lightOut: step(260, 760, 'linear'),
  flap: step(400, 720, 'inOutQuad'),
  rise: step(680, 1120, 'outCubic'),
  sink: step(1050, 1350, 'inOutCubic'),
  upper: step(1250, 1500, 'inOutCubic'),
  lower: step(1420, 1680, 'inOutCubic'),
  grow: step(1650, 1870, 'outQuad'),
  /** The sky gives way to the page while the letter grows into its place. */
  sky: step(1560, 1900, 'inOutQuad'),
  /** The real sheet comes up over the letter, which lies exactly where it lies. */
  page: step(1860, 1950, 'linear'),
  /** The real card lets the page shine through a little, so what lies below it goes softly too. */
  letterOut: step(1950, 2130, 'linear'),
  stamp: step(1950, 2130, 'inQuad'),
} as const;

/** What stands below the letter arrives one after the other. */
const PART_FROM = 2130;
const PART_GAP = 80;
const PART_MS = 300;
/** Photos, predictions, questions, the button. */
export const OPEN_PARTS = 4;

export function partStep(index: number): Step {
  'worklet';
  const from = PART_FROM + index * PART_GAP;
  return { from, to: from + PART_MS, ease: 'outQuad' };
}

export const OPEN_SCRIPT: Script = {
  duration: PART_FROM + (OPEN_PARTS - 1) * PART_GAP + PART_MS,
  touches: [
    { at: 0, touch: 'on' },
    { at: 140, touch: 'landmark' },
    { at: 680, touch: 'tick' },
    { at: 1250, touch: 'tick' },
    { at: 2130, touch: 'confirm' },
  ],
};

export function eased(ease: Ease, x: number): number {
  'worklet';
  switch (ease) {
    case 'inQuad':
      return x * x;
    case 'outQuad':
      return 1 - (1 - x) * (1 - x);
    case 'inOutQuad':
      return x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x);
    case 'outCubic':
      return 1 - (1 - x) ** 3;
    case 'inOutCubic':
      return x < 0.5 ? 4 * x ** 3 : 1 - 4 * (1 - x) ** 3;
    default:
      return x;
  }
}

/** How far a step has come at `ms`, eased, from exactly 0 before it to exactly 1 after it. */
export function progressAt(ms: number, { from, to, ease }: Step): number {
  'worklet';
  if (ms <= from) return 0;
  if (ms >= to) return 1;
  return eased(ease, (ms - from) / (to - from));
}

/** The touches passed between two frames; the first frame of all counts from before 0. */
export function touchesBetween(script: Script, before: number, now: number): Touch[] {
  'worklet';
  return script.touches.filter(({ at }) => at > before && at <= now).map(({ touch }) => touch);
}

/** Where the letter lies, as distances of its middle from the middle of the envelope. */
export interface Places {
  /** Where the letter starts before it is sealed, or lies in the end once it is opened. */
  outside: number;
  /** Folded, just above the envelope. */
  above: number;
  /** Folded, in the pocket. */
  inside: number;
  /** Scale at which the folded letter fits the envelope. */
  fit: number;
}

export interface Pose {
  letterOpacity: number;
  letterY: number;
  letterScale: number;
  /** 0 lies flat, 1 is folded over. */
  lower: number;
  upper: number;
  envelopeOpacity: number;
  envelopeY: number;
  envelopeScale: number;
  /** 0 closed, 1 turned up. */
  flap: number;
  sealOpacity: number;
  sealScale: number;
  /** The spiral pressed into the seal. */
  mark: number;
  /** How far the two halves of the seal came apart, and how much of them is left to see. */
  halves: number;
  halvesOpacity: number;
  /** The light from the broken seal: how far it spread, and how strong it is. */
  light: number;
  lightOpacity: number;
  /** The sunshine behind the envelope. */
  glow: number;
  date: number;
  words: number;
}

/** A closed envelope with its seal: the last picture of sealing and the first of opening. */
export const CLOSED: Pose = {
  letterOpacity: 1,
  letterY: 0,
  letterScale: 1,
  lower: 1,
  upper: 1,
  envelopeOpacity: 1,
  envelopeY: 0,
  envelopeScale: 1,
  flap: 0,
  sealOpacity: 1,
  sealScale: 1,
  mark: 1,
  halves: 0,
  halvesOpacity: 0,
  light: 0,
  lightOpacity: 0,
  glow: 1,
  date: 1,
  words: 1,
};

/** Before the places are measured. The letter stays out of sight: at its full size it is wider than the envelope. */
export const WAITING: Record<'seal' | 'open', Pose> = {
  seal: { ...CLOSED, letterOpacity: 0, envelopeOpacity: 0, sealOpacity: 0, glow: 0, date: 0, words: 0 },
  open: { ...CLOSED, letterOpacity: 0 },
};

export function sealPose(ms: number, places: Places): Pose {
  'worklet';
  const { outside, above, inside, fit } = places;
  const seal = progressAt(ms, SEAL_STEPS.seal);
  const settle = progressAt(ms, SEAL_STEPS.settle);
  const envelope = progressAt(ms, SEAL_STEPS.envelope);
  const words = progressAt(ms, SEAL_STEPS.words);
  return {
    letterOpacity: progressAt(ms, SEAL_STEPS.letterIn),
    letterY: outside + (above - outside) * progressAt(ms, SEAL_STEPS.lift) + (inside - above) * progressAt(ms, SEAL_STEPS.slide),
    letterScale: 1 + (fit - 1) * progressAt(ms, SEAL_STEPS.shrink),
    lower: progressAt(ms, SEAL_STEPS.lower),
    upper: progressAt(ms, SEAL_STEPS.upper),
    envelopeOpacity: envelope,
    // Gives two points under the seal and comes back.
    envelopeY: 60 * (1 - envelope) + 2 * (progressAt(ms, SEAL_STEPS.give) - settle),
    envelopeScale: 1,
    flap: 1 - progressAt(ms, SEAL_STEPS.flap),
    sealOpacity: seal,
    sealScale: 1.5 - 0.56 * seal + 0.06 * settle,
    mark: settle,
    halves: 0,
    halvesOpacity: 0,
    light: 0,
    lightOpacity: 0,
    // The sunshine is only whole once the sun sits on the envelope.
    glow: 0.55 * envelope + 0.45 * settle,
    date: words,
    words,
  };
}

export function openPose(ms: number, places: Places): Pose {
  'worklet';
  const { outside, above, inside, fit } = places;
  const broken = ms >= OPEN_STEPS.halves.from;
  const sink = progressAt(ms, OPEN_STEPS.sink);
  return {
    letterOpacity: 1 - progressAt(ms, OPEN_STEPS.letterOut),
    letterY: inside + (above - inside) * progressAt(ms, OPEN_STEPS.rise) + (outside - above) * sink,
    letterScale: fit + (1 - fit) * progressAt(ms, OPEN_STEPS.grow),
    lower: 1 - progressAt(ms, OPEN_STEPS.lower),
    upper: 1 - progressAt(ms, OPEN_STEPS.upper),
    envelopeOpacity: 1 - sink,
    envelopeY: 110 * sink,
    envelopeScale: 1 - 0.03 * (progressAt(ms, OPEN_STEPS.press) - progressAt(ms, OPEN_STEPS.release)),
    flap: progressAt(ms, OPEN_STEPS.flap),
    sealOpacity: broken ? 0 : 1,
    sealScale: 1,
    mark: 1,
    halves: progressAt(ms, OPEN_STEPS.halves),
    halvesOpacity: broken ? 1 - progressAt(ms, OPEN_STEPS.halvesOut) : 0,
    light: progressAt(ms, OPEN_STEPS.light),
    lightOpacity: broken ? 1 - progressAt(ms, OPEN_STEPS.lightOut) : 0,
    glow: 1 - sink,
    date: 1,
    words: 1 - progressAt(ms, OPEN_STEPS.words),
  };
}
