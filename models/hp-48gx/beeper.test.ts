import { describe, expect, test } from 'vitest';
import type { BeeperChange } from './beeper';
import { Hp48gxEmulator } from './emulator';
import { unitsPerSecond } from './machine';
import { hasRom, OriginalProgram } from './original-program';
import { OwnRom } from './own-rom';
import { stateVersion } from './state-frame';

/**
 * REQ-21: the changes of the beeper, bit 11 of OUT (hp48gx-hardware.md, 4.2), as BeeperTests.cs of Calcseum. The tests with
 * the original program read `roms/gxrom-k` of Calcseum and are skipped without it.
 */

/** The tolerance of the story, an own choice. */
const tolerance = 0.02;

/** For the original program, which is slow while all tests run at the same time. */
const longTime = 120_000;

const beeper = 0x800;
const setShortOutput = '800';

/** hp48gx-hardware.md, 4.2: OUT=C sets all 12 bits, OUT=CS only bits 0–3. A write of the same level is no change. */
test('reports each change of bit 11 with the time of its instruction', () => {
  const rom = new OwnRom().goto(OwnRom.start).at(OwnRom.start);
  const changes: { address: number; isOn: boolean }[] = [];
  const output = (value: number, isOn?: boolean, code = OwnRom.setOutput) => {
    rom.loadC(value, 3);
    if (isOn !== undefined) {
      changes.push({ address: rom.here, isOn });
    }

    rom.add(code);
  };

  output(beeper, true);
  output(beeper | 0x00f);
  output(0x005, undefined, setShortOutput);
  output(0x1ff, false);
  output(0x1ff);
  output(beeper | 0x1ff, true);
  const end = rom.here;
  rom.goto(end);
  const emulator = new Hp48gxEmulator(rom.toRom());
  const { machine } = emulator;

  const times = new Map<number, number>();
  while (machine.processor.pc !== end) {
    times.set(machine.processor.pc, machine.time / unitsPerSecond);
    machine.step();
  }

  expect(emulator.takeBeeperChanges()).toEqual(changes.map(({ address, isOn }) => ({ time: times.get(address), isOn })));
  expect(emulator.time).toBe(machine.time / unitsPerSecond);
  expect(emulator.takeBeeperChanges()).toEqual([]);
});

/** New in the port: the emulator moves the origin of its time, but the changes count since the start. */
test('the times go on over many seconds', () => {
  const emulator = new Hp48gxEmulator(createLoop(2000).toRom());
  const changes: BeeperChange[] = [];
  for (let i = 0; i < 25; i++) {
    emulator.advance(100);
    changes.push(...emulator.takeBeeperChanges());
  }

  const halves = findHalfPeriods(changes);
  expect(Math.max(...halves) / Math.min(...halves)).toBeLessThan(1.01);
  expect(changes.at(-1)!.time).toBeGreaterThan(2.4);
  expect(emulator.time).toBeCloseTo(2.5, 3);
});

/** Own choice: nobody takes the changes, so only the newest are kept. */
test('keeps only the newest changes', () => {
  const emulator = new Hp48gxEmulator(createLoop().toRom());

  emulator.advance(3000);

  const changes = emulator.takeBeeperChanges();
  expect(changes).toHaveLength(65_536);
  expect(emulator.time - changes.at(-1)!.time).toBeGreaterThanOrEqual(0);
  expect(emulator.time - changes.at(-1)!.time).toBeLessThan(0.0001);
  expect(changes[0]!.time).toBeGreaterThan(1);
  expect(changes.slice(1).every(({ isOn }, i) => isOn !== changes[i]!.isOn)).toBe(true);
}, 60_000);

/** Own choice: the changes are not part of the kept state, and a restored state is no change. */
test('a restored state reports no change', () => {
  const rom = new OwnRom().goto(OwnRom.start).at(OwnRom.start);
  const loop = rom.here;
  const file = rom.loadC(beeper, 3).add(OwnRom.setOutput).goto(loop).toRom();
  const emulator = new Hp48gxEmulator(file);
  emulator.advance(10);

  const restored = Hp48gxEmulator.restore(file, { version: stateVersion, content: emulator.save() })!;
  expect(restored.time).toBe(0);
  restored.advance(10);

  expect(emulator.takeBeeperChanges()).toHaveLength(1);
  expect(restored.takeBeeperChanges()).toEqual([]);
});

describe.skipIf(!hasRom)('the original program', () => {
  /**
   * The AUR, entry BEEP: frequency in hertz and duration in seconds. Measured on revision K in hp48gx-hardware.md, 4.2; the
   * tolerance is the story's own choice.
   */
  test('440 1 BEEP plays 440 Hz for 1 s', () => {
    const program = OriginalProgram.startWithEmptyStack();
    program.emulator.takeBeeperChanges();

    program.press('440 SPC 1 SPC α α B E E P ENTER');

    const changes = program.emulator.takeBeeperChanges();
    expectNear(changes.at(-1)!.time - changes[0]!.time, 1);
    expectHalfPeriods(changes, 1 / (2 * 440));
  }, longTime);

  /**
   * hp48gx-behaviour.md, C42: `1 ENTER +` beeps with the message, and flag −56 set turns the error beep off (UG D-5). The
   * tone is the one measured on revision K in hp48gx-hardware.md, 4.2.
   */
  test('an error beeps until flag −56 is set', () => {
    const program = OriginalProgram.startWithEmptyStack();
    program.emulator.takeBeeperChanges();

    program.press('1 ENTER +');
    const changes = program.emulator.takeBeeperChanges();
    expect(program.read().shows('Too Few Arguments')).toBe(true);
    const length = changes.at(-1)!.time - changes[0]!.time;
    expect(length).toBeGreaterThanOrEqual(0.07 * (1 - tolerance));
    expect(length).toBeLessThanOrEqual(0.075 * (1 + tolerance));
    expectHalfPeriods(changes, 0.0003545);

    program.press('ON LS(DEL) 56 +/- SPC α α S F ENTER');
    program.emulator.takeBeeperChanges();
    program.press('1 ENTER +');
    expect(program.read().shows('Too Few Arguments')).toBe(true);
    expect(program.emulator.takeBeeperChanges()).toEqual([]);
  }, longTime);
});

/** Switches the bit up and down without an end, and waits so many rounds after each change. */
function createLoop(rounds = 0): OwnRom {
  const rom = new OwnRom().goto(OwnRom.start).at(OwnRom.start);
  const loop = rom.here;
  for (const output of [beeper, 0]) {
    rom.loadC(output, 3).add(OwnRom.setOutput);
    if (rounds > 0) {
      rom.loadC(rounds, 5);
      const wait = rom.here;
      rom.add('CE').gotoIf('5', wait); // C=C-1 A, and GONC back.
    }
  }

  return rom.goto(loop);
}

function findHalfPeriods(changes: readonly BeeperChange[]): number[] {
  return changes.slice(1).map(({ time }, i) => time - changes[i]!.time);
}

function expectNear(actual: number, expected: number): void {
  expect(actual).toBeGreaterThanOrEqual(expected * (1 - tolerance));
  expect(actual).toBeLessThanOrEqual(expected * (1 + tolerance));
}

function expectHalfPeriods(changes: readonly BeeperChange[], seconds: number): void {
  expect(changes.length).toBeGreaterThan(2);
  findHalfPeriods(changes).forEach((half) => expectNear(half, seconds));
}
