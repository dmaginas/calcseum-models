import { expect, test } from 'vitest';
import type { Hp48gxKey } from './key';
import { unitsPerSecond } from './machine';
import { createMachine, run, writeRegister } from './machines';
import { OwnRom } from './own-rom';

/**
 * REQ-03: keys, ON, and NINT, hp48gx-hardware.md, sections 2.4 and 5, as InterruptTests.cs of Calcseum. The timers are
 * in timer.test.ts.
 */

const allRows = 0x1ff;
const modulePulled = 8;

/** Sections 5.1 and 5.3: which key interrupts and wakes, for OUT and for INTOFF. */
test.each<[Hp48gxKey, number, boolean, boolean, boolean]>([
  ['Digit5', allRows, true, true, true],
  ['Digit5', allRows, false, false, true],
  ['Digit5', 0x001, true, false, false],
  ['On', allRows, true, true, true],
  ['On', 0x000, false, true, true],
])('a key interrupts and wakes (%s, OUT %s, interrupts on %s)', (key, output, areInterruptsOn, interrupts, wakes) => {
  for (const startsAsleep of [false, true]) {
    const machine = createMachine();
    machine.processor.out = output;
    machine.processor.areKeyInterruptsOn = areInterruptsOn;
    machine.processor.isAsleep = startsAsleep;
    machine.keys.set(key, true);

    machine.step();

    expect(machine.processor.isInInterrupt).toBe(interrupts);
    expect(machine.processor.pc).toBe(interrupts ? OwnRom.interrupt : 0);
    expect(machine.processor.isAsleep).toBe(startsAsleep && !wakes);
  }
});

/** Section 5.2: a key that is held interrupts once, ON again and again. */
test.each<[Hp48gxKey, boolean]>([
  ['Digit5', false],
  ['On', true],
])('a held key interrupts once and ON repeats (%s)', (key, repeats) => {
  const machine = createMachine();
  machine.processor.out = allRows;
  machine.keys.set(key, true);
  machine.step();

  machine.processor.isInInterrupt = false;
  machine.step();

  expect(machine.processor.isInInterrupt).toBe(repeats);
});

/** Sections 2.4, 5.1, and 5.3: SMP and SWINT pull NINT. It sets MP and does not wake. */
test.each([1, 2])('NINT interrupts and sets MP (bit %s)', (bit) => {
  const machine = createMachine();
  writeRegister(machine, 0x0e, bit);

  machine.step();
  expect(machine.processor.isInInterrupt).toBe(true);
  expect(machine.processor.hst).toBe(modulePulled);

  machine.processor.isInInterrupt = false;
  machine.processor.isAsleep = true;
  machine.step();
  expect(machine.processor.isAsleep).toBe(true);
});

test('a sleeping processor does nothing until the end of the time', () => {
  const machine = createMachine();
  machine.processor.isAsleep = true;

  run(machine, 1);

  expect(machine.processor.isAsleep).toBe(true);
  expect(machine.processor.time).toBe(0);
  expect(machine.time).toBe(unitsPerSecond);
});
