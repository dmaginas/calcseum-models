import { describe, expect, test } from 'vitest';
import type { BeeperChange } from './beeper';
import { BeeperTones, type ToneStep } from './beeper-tones';
import { Hp48gxEmulator } from './emulator';
import { hasRom, OriginalProgram } from './original-program';
import { OwnRom } from './own-rom';

/**
 * REQ-21: the changes of the beeper become tones of a square wave (hp48gx-hardware.md, 4.2), as BeeperTonesTests.cs of
 * Calcseum. How they are grouped, and when a tone counts as running, are own choices of the story. Unlike there, an open
 * tone goes on until the output hears its length. The times here are in milliseconds, those of the tones in seconds.
 */

/** The changes of a square wave: the first goes up, the last ends the length. */
function createWave(start: number, frequency: number, length: number, isFirstOn = true): BeeperChange[] {
  const halves = Math.round((length / 1000) * 2 * frequency);
  return Array.from({ length: halves + 1 }, (_, i) =>
    ({ time: (start + (length * i) / halves) / 1000, isOn: isFirstOn === (i % 2 === 0) }));
}

/** Each part as frequency in hertz and length in milliseconds; an open one has no length. */
const describeTone = (step: ToneStep | undefined) =>
  step?.tone.map(({ startFrequency, seconds }) =>
    [Number(startFrequency.toFixed(1)), seconds === undefined ? 'open' : Number((seconds * 1000).toFixed(2))]);

/** Gives the changes in steps up to these times, and collects what the output has to do. */
function run(tones: BeeperTones, changes: readonly BeeperChange[], ...times: number[]) {
  let last = -Infinity;
  return times.map((time) => {
    const now = time / 1000;
    const step = tones.next(changes.filter((change) => change.time > last && change.time <= now), now);
    last = now;
    return step;
  });
}

const milliseconds = (step: ToneStep | undefined) => step!.after! * 1000;

test('a square wave becomes one part of the same frequency and length', () => {
  const tones = new BeeperTones();

  const step = tones.next(createWave(5, 440, 100), 0.15);

  expect(step!.after).toBeUndefined();
  expect(step!.tone).toHaveLength(1);
  const [part] = step!.tone;
  expect(part!.startFrequency).toBeCloseTo(440, 2);
  expect(part!.endFrequency).toBeCloseTo(440, 2);
  expect(part!.volume).toBe(1);
  expect(part!.seconds).toBeCloseTo(0.1, 5);
  expect(tones.next([], 0.17)).toBeUndefined();
});

test('each frequency gets its own part', () => {
  const changes = [...createWave(0, 1000, 50), ...createWave(50, 600, 50).slice(1)];

  expect(describeTone(new BeeperTones().next(changes, 0.2))).toEqual([[1000, 50], [600, 50]]);
});

/** Also a short pause that is longer than two half periods. */
test.each([60, 5])('a pause of %i ms between two tones in one step is silent', (pause) => {
  const changes = [...createWave(0, 1000, 20), ...createWave(20 + pause, 1000, 20, false)];

  const step = new BeeperTones().next(changes, 0.2);

  expect(describeTone(step)).toEqual([[1000, 20], [0, pause], [1000, 20]]);
  expect(step!.tone.map(({ volume }) => volume)).toEqual([1, 0, 1]);
});

/** Here the port differs: the output keeps the open tone, and at its end hears its whole length. */
test('a running tone stays open until it stops, whatever the steps', () => {
  const changes = createWave(3, 500, 100);

  // 17 ms after 16.5 ms: a step without a change, shorter than two half periods.
  const [first, ...others] = run(new BeeperTones(), changes, 16.5, 17, 33.5, 50, 100, 150, 170);

  expect(first!.after).toBeUndefined();
  expect(describeTone(first)).toEqual([[500, 'open']]);
  expect(others.map((step) => step === undefined)).toEqual([true, true, true, true, false, true]);
  expect(milliseconds(others[4])).toBeCloseTo(100, 5);
  expect(others[4]!.tone).toEqual([]);
});

test('an open tone that stops between two steps ends with its whole length', () => {
  const [first, second, third] = run(new BeeperTones(), createWave(0, 500, 16), 16.5, 33, 50);

  expect(describeTone(first)).toEqual([[500, 'open']]);
  expect(milliseconds(second)).toBeCloseTo(16, 5);
  expect(second!.tone).toEqual([]);
  expect(third).toBeUndefined();
});

test('another pitch follows in the same tone, and its length counts from the first start', () => {
  const changes = [...createWave(0, 1000, 50), ...createWave(50, 600, 50).slice(1)];

  const steps = run(new BeeperTones(), changes, 30, 60, 90, 120);

  expect(describeTone(steps[0])).toEqual([[1000, 'open']]);
  expect(milliseconds(steps[1])).toBeCloseTo(50, 5);
  expect(describeTone(steps[1])).toEqual([[600, 'open']]);
  expect(steps[2]).toBeUndefined();
  expect(milliseconds(steps[3])).toBeCloseTo(100, 5);
  expect(steps[3]!.tone).toEqual([]);
});

test('a pause and another tone in the step in which the open tone stops', () => {
  const changes = [...createWave(0, 1000, 20), ...createWave(25, 1000, 50)];

  const steps = run(new BeeperTones(), changes, 16, 32, 48, 80);

  expect(milliseconds(steps[1])).toBeCloseTo(20, 5);
  expect(describeTone(steps[1])).toEqual([[0, 5], [1000, 'open']]);
  expect(steps[2]).toBeUndefined();
  expect(milliseconds(steps[3])).toBeCloseTo(75, 5);
});

test('a pause that ends in a later step is not played', () => {
  const changes = [...createWave(0, 1000, 20), ...createWave(60, 1000, 50)];

  const steps = run(new BeeperTones(), changes, 16, 32, 48, 80, 120);

  expect(milliseconds(steps[1])).toBeCloseTo(20, 5);
  expect(steps[1]!.tone).toEqual([]);
  expect(steps[2]).toBeUndefined();
  expect(steps[3]!.after).toBeUndefined();
  expect(describeTone(steps[3])).toEqual([[1000, 'open']]);
  expect(milliseconds(steps[4])).toBeCloseTo(50, 5);
});

/** A level that stays is no tone, also when the bit is up. */
test('a single change is silence', () => {
  const tones = new BeeperTones();

  expect(tones.next([{ time: 0.003, isOn: true }], 0.016)).toBeUndefined();
  expect(tones.next([{ time: 0.5, isOn: false }], 0.516)).toBeUndefined();
  expect(tones.next([], 0.533)).toBeUndefined();
});

test('a tone that starts after silence begins at its first change', () => {
  const tones = new BeeperTones();
  expect(tones.next([], 0.016)).toBeUndefined();

  expect(describeTone(tones.next(createWave(20, 2000, 5), 0.05))).toEqual([[2000, 5]]);
});

/** REQ-21 and REQ-22, own choices: what sounds when the page ends the tone does not come back. */
describe('the rest of a tone that ended early is not heard', () => {
  test('but the next one is, after a pause', () => {
    const changes = [...createWave(0, 1000, 100), ...createWave(110, 1000, 50)];
    const tones = new BeeperTones();
    expect(describeTone(tones.next(changes.filter(({ time }) => time <= 0.03), 0.03))).toEqual([[1000, 'open']]);

    tones.skip();

    const steps = run(tones, changes.filter(({ time }) => time > 0.03), 50, 90, 130, 200);
    expect(steps.slice(0, 2)).toEqual([undefined, undefined]);
    expect(steps[2]!.after).toBeUndefined();
    expect(describeTone(steps[2])).toEqual([[1000, 'open']]);
    expect(milliseconds(steps[3])).toBeCloseTo(50, 5);
  });

  test('and silence after it is noticed without a change', () => {
    const tones = new BeeperTones();
    tones.next(createWave(0, 1000, 30), 0.0305);
    tones.skip();

    const steps = run(tones, createWave(60, 1000, 20), 40, 100);

    expect(steps[0]).toBeUndefined();
    expect(describeTone(steps[1])).toEqual([[1000, 20]]);
  });

  /** The first tone of all, and one after another tone and a silence */
  test.each([[[]], [createWave(0, 1000, 20)]])('also if only its first change was seen', (before) => {
    const tones = new BeeperTones();
    tones.next(before, 0.09);
    const changes = [...createWave(100, 1000, 100), ...createWave(210, 1000, 20)];
    expect(tones.next(changes.slice(0, 1), 0.1002)).toBeUndefined();

    tones.skip();

    const steps = run(tones, changes.slice(1), 130, 190, 205, 300);
    expect(steps.slice(0, 3)).toEqual([undefined, undefined, undefined]);
    expect(describeTone(steps[3])).toEqual([[1000, 20]]);
  });

  test('but a single change long ago is no tone', () => {
    const tones = new BeeperTones();
    tones.next([{ time: 0.01, isOn: true }], 0.1);
    tones.skip();

    expect(describeTone(tones.next(createWave(101, 1000, 20, false), 0.15))).toEqual([[1000, 20]]);
  });

  test('and nothing is skipped if no tone sounds', () => {
    const tones = new BeeperTones();
    tones.next(createWave(0, 1000, 20), 0.1);
    tones.skip();

    expect(describeTone(tones.next(createWave(101, 1000, 20), 0.15))).toEqual([[1000, 20]]);
  });

  test('also if the program starts in it, as in a kept state', () => {
    const changes = [...createWave(0.4, 1000, 100), ...createWave(150, 1000, 20)];

    const steps = run(new BeeperTones(true), changes, 0.5, 16, 90, 110, 200);

    expect(steps.slice(0, 4)).toEqual([undefined, undefined, undefined, undefined]);
    expect(describeTone(steps[4])).toEqual([[1000, 20]]);
  });

  test('and a program that starts without one is heard after 50 ms', () => {
    const tones = new BeeperTones(true);
    expect(tones.next([], 0.06)).toBeUndefined();

    expect(describeTone(tones.next(createWave(61, 1000, 20), 0.1))).toEqual([[1000, 20]]);
  });
});

/** Lets the emulator run in frames, and lists what the output has to do. */
function play(emulator: Hp48gxEmulator, seconds: number, key: 'Enter' | 'Digit1'): ToneStep[] {
  const tones = new BeeperTones();
  tones.next(emulator.takeBeeperChanges(), emulator.time);
  const steps: ToneStep[] = [];
  emulator.press(key);
  for (let time = 0; time < seconds; time += 1 / 60) {
    if (time >= 0.05) {
      emulator.release(key);
    }

    emulator.advance(1000 / 60);
    const step = tones.next(emulator.takeBeeperChanges(), emulator.time);
    if (step) {
      steps.push(step);
    }
  }

  return steps;
}

/** The program of our own that the browser tests use. */
test('own-rom.ts: two tones with a pause of 0.1 s', () => {
  const rom = OwnRom.createBeeper({ frequency: 440, seconds: 0.2 }, { frequency: 0, seconds: 0.1 }, { frequency: 880, seconds: 0.2 });
  const emulator = new Hp48gxEmulator(rom.toRom());
  emulator.advance(100);

  const steps = play(emulator, 1, 'Digit1');

  expect(steps.map(({ tone }) => Math.round((tone[0]?.startFrequency ?? 0) / 20) * 20)).toEqual([440, 0, 880, 0]);
  expect(steps.map(({ after }) => (after === undefined ? 0 : Math.round(after * 100) / 100))).toEqual([0, 0.2, 0, 0.2]);
  expect(emulator.isIdle).toBe(true);
});

/**
 * The AUR, entry BEEP, with the original program in frames: one tone of 440 Hz for 1 s, each within 2 %. Skipped without
 * `roms/gxrom-k`.
 */
test.skipIf(!hasRom)('440 1 BEEP of the original program is one tone', () => {
  const program = OriginalProgram.startWithEmptyStack();
  program.press('440 SPC 1 SPC α α B E E P');

  const steps = play(program.emulator, 3, 'Enter');

  expect(steps).toHaveLength(2);
  const [start, end] = steps;
  expect(start!.after).toBeUndefined();
  expect(start!.tone).toHaveLength(1);
  expect(start!.tone[0]!.seconds).toBeUndefined();
  expect(Math.abs(start!.tone[0]!.startFrequency - 440)).toBeLessThan(440 * 0.02);
  expect(end!.tone).toEqual([]);
  expect(Math.abs(end!.after! - 1)).toBeLessThan(0.02);
}, 60_000);
