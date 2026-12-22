import {
  CLOSED,
  OPEN_PARTS,
  OPEN_SCRIPT,
  OPEN_STEPS,
  openPose,
  partStep,
  progressAt,
  SEAL_SCRIPT,
  SEAL_STEPS,
  sealPose,
  touchesBetween,
  WAITING,
  type Places,
  type Pose,
  type Script,
  type Step,
} from '../script';

/** The two scenes as numbers: without gaps, without jumps, and always ending in the same picture. */
const PLACES: Places = { outside: 90, above: -160, inside: -24, fit: 0.8 };
const FRAME = 1000 / 60;

const seal: Step[] = Object.values(SEAL_STEPS);
const open: Step[] = [...Object.values(OPEN_STEPS), ...Array.from({ length: OPEN_PARTS }, (_, index) => partStep(index))];

/** Moments at which nothing at all moves. */
function gaps(steps: Step[], duration: number): number[] {
  const still: number[] = [];
  for (let ms = 0; ms < duration; ms += 10) if (!steps.some(({ from, to }) => from <= ms && ms < to)) still.push(ms);
  return still;
}

describe.each([
  ['sealing', SEAL_SCRIPT, seal],
  ['opening', OPEN_SCRIPT, open],
] as const)('the script of %s', (_name, script: Script, steps) => {
  it('has no gap and ends with its last step', () => {
    expect(gaps([...steps], script.duration)).toEqual([]);
    expect(Math.min(...steps.map(({ from }) => from))).toBe(0);
    expect(Math.max(...steps.map(({ to }) => to))).toBe(script.duration);
    for (const { from, to } of steps) expect(to).toBeGreaterThan(from);
  });

  it('is felt in order, each touch once, and one landmark at most', () => {
    const at = script.touches.map((touch) => touch.at);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(script.touches.filter(({ touch }) => touch === 'landmark')).toHaveLength(1);
    const felt = [];
    for (let ms = -FRAME; ms < script.duration + FRAME; ms += FRAME) felt.push(...touchesBetween(script, ms, ms + FRAME));
    expect(felt).toEqual(script.touches.map(({ touch }) => touch));
  });
});

it('seals in exactly two seconds', () => expect(SEAL_SCRIPT.duration).toBe(2000));

describe('the picture', () => {
  it('ends sealing as the closed envelope and starts opening from it', () => {
    const inPocket = { letterY: PLACES.inside, letterScale: PLACES.fit };
    expect(sealPose(SEAL_SCRIPT.duration, PLACES)).toEqual({ ...CLOSED, ...inPocket, sealScale: expect.closeTo(1, 6) });
    expect(openPose(0, PLACES)).toEqual({ ...CLOSED, ...inPocket });
  });

  it('shows no letter before its place is measured, only the envelope to be opened', () => {
    expect(WAITING.open).toEqual({ ...CLOSED, letterOpacity: 0 });
    expect(WAITING.seal).toMatchObject({ letterOpacity: 0, envelopeOpacity: 0, sealOpacity: 0, words: 0 });
  });

  it('ends opening with the letter flat in its place and nothing of the envelope left', () => {
    expect(openPose(OPEN_SCRIPT.duration, PLACES)).toMatchObject({
      letterOpacity: 0,
      letterY: expect.closeTo(PLACES.outside, 6),
      letterScale: 1,
      lower: 0,
      upper: 0,
      envelopeOpacity: 0,
      sealOpacity: 0,
      halvesOpacity: 0,
      lightOpacity: 0,
      glow: 0,
      words: 0,
    });
  });

  it('is flat and in place before the real sheet takes over', () => {
    expect(openPose(OPEN_STEPS.page.from + 10, PLACES)).toMatchObject({ letterOpacity: 1, letterY: expect.closeTo(PLACES.outside, 6), letterScale: 1, lower: 0, upper: 0 });
  });

  it.each([
    ['sealing', sealPose, SEAL_SCRIPT],
    ['opening', openPose, OPEN_SCRIPT],
  ] as const)('moves in small steps while %s', (_name, pose, script) => {
    // The breaking seal is the one hard cut: the whole sun and its two halves show the same.
    const cuts: (keyof Pose)[] = ['sealOpacity', 'halvesOpacity', 'lightOpacity'];
    let before = pose(0, PLACES);
    for (let ms = 5; ms <= script.duration; ms += 5) {
      const now = pose(ms, PLACES);
      for (const key of Object.keys(now) as (keyof Pose)[]) {
        const most = key.endsWith('Y') ? 14 : 0.12;
        if (pose === openPose && cuts.includes(key)) continue;
        expect({ key, ms, small: Math.abs(now[key] - before[key]) < most }).toEqual({ key, ms, small: true });
      }
      before = now;
    }
  });

  it('never shows the letter in front of a closed flap', () => {
    for (let ms = 0; ms <= SEAL_SCRIPT.duration; ms += 5) {
      const { flap, letterY } = sealPose(ms, PLACES);
      if (flap < 1) expect(letterY).toBeCloseTo(PLACES.inside, 6);
    }
    for (let ms = 0; ms <= OPEN_SCRIPT.duration; ms += 5) {
      const { letterY, flap } = openPose(ms, PLACES);
      // The flap is past upright, so turned up behind the letter, before the letter reaches the edge.
      if (letterY < PLACES.inside - 20) expect(flap).toBeGreaterThan(0.5);
    }
  });
});

it('holds a step at exactly 0 before and exactly 1 after it', () => {
  for (const step of [...seal, ...open]) {
    expect(progressAt(step.from, step)).toBe(0);
    expect(progressAt(step.to, step)).toBe(1);
  }
});
