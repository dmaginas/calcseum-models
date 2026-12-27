import { expect, test } from 'vitest';
import type { Hp48gxMachine } from './machine';
import { createMachine, readRegister, run, writeNibbles, writeRegister } from './machines';

/** REQ-03: the timers, hp48gx-hardware.md, sections 2.6 and 12.2, as TimerTests.cs of Calcseum. */

const Run = 1;
const Interrupt = 2;
const Wake = 4;
const Request = 8;

function createSleeping(): Hp48gxMachine {
  const machine = createMachine();
  machine.processor.isAsleep = true;
  return machine;
}

test('the timers count 16 and 8192 steps in a second', () => {
  const machine = createSleeping();
  writeRegister(machine, 0x37, 0xf);
  writeRegister(machine, 0x38, 0xf, 0xf, 0xf, 0xf, 0xf, 0xf, 0xf, 0xf);
  writeRegister(machine, 0x2f, Run);

  run(machine, 0.5);
  expect([readRegister(machine, 0x37), readRegister(machine, 0x38, 4)]).toEqual([0x7, 0xefff]);
  run(machine, 0.5);
  expect([readRegister(machine, 0x37), readRegister(machine, 0x38, 4)]).toEqual([0xf, 0xdfff]);
  expect(readRegister(machine, 0x3c, 4)).toBe(0xffff);
});

/** The same speed as asleep, apart from the last instruction. */
test('the timers run while the processor works', () => {
  const machine = createMachine();
  writeRegister(machine, 0x38, 0, 0, 0, 4);
  writeRegister(machine, 0x2f, Run);

  run(machine, 1);

  expect(readRegister(machine, 0x38, 4)).toBe(0x4000 - 8192);
});

test('the timers stand still without RUN', () => {
  const machine = createSleeping();
  writeRegister(machine, 0x37, 5);
  writeRegister(machine, 0x38, 5);
  writeRegister(machine, 0x2e, Run);

  run(machine, 1);

  expect([readRegister(machine, 0x37), readRegister(machine, 0x38, 8)]).toEqual([5, 5]);
});

/** The event is the highest bit: 7 in TIMER1 comes after 8 steps, and 7 in TIMER2 too. */
test.each([
  [0x2e, 0x37, 16],
  [0x2f, 0x38, 8192],
])('the event comes at the highest bit (control %s)', (control, value, stepsPerSecond) => {
  const machine = createSleeping();
  writeRegister(machine, 0x38, 0xf, 0xf, 1);
  writeRegister(machine, value, ...(value === 0x37 ? [7] : [7, 0, 0]));
  writeRegister(machine, 0x2f, Run);
  writeRegister(machine, control, Run | Wake);

  run(machine, 7.0 / stepsPerSecond);
  expect(machine.processor.isAsleep).toBe(true);
  expect(readRegister(machine, control) & Request).toBe(0);

  run(machine, 1.5 / stepsPerSecond);
  expect(machine.processor.isAsleep).toBe(false);
  expect(readRegister(machine, control) & Request).toBe(Request);
});

/** SRQ needs INT or WKE, and it cannot be written. */
test.each([
  [Interrupt, Interrupt | Request],
  [Wake, Wake | Request],
  [Request | Run, Run],
])('a request needs a switch (written %s)', (written, read) => {
  const machine = createMachine();
  writeRegister(machine, 0x37, 8);
  writeRegister(machine, 0x2e, written);

  expect(readRegister(machine, 0x2e)).toBe(read);
});

/** INT: awake it interrupts. Asleep only WKE wakes, and then INT comes first. */
test.each([
  [false, Interrupt, false, true],
  [false, Wake, false, false],
  [true, Interrupt, true, false],
  [true, Wake, false, false],
  [true, Interrupt | Wake, false, true],
])('a timer interrupts and wakes (asleep %s, control %s)', (startsAsleep, control, isAsleep, isInInterrupt) => {
  for (const [controlOffset, highestNibble] of [[0x2e, 0x37], [0x2f, 0x3f]] as const) {
    const machine = createMachine();
    machine.processor.isAsleep = startsAsleep;
    writeRegister(machine, highestNibble, 8);
    writeRegister(machine, controlOffset, control);

    machine.step();

    expect([machine.processor.isAsleep, machine.processor.isInInterrupt]).toEqual([isAsleep, isInInterrupt]);
  }
});

test('the first data transfer after the wake-up clears WKE', () => {
  const machine = createSleeping();
  writeRegister(machine, 0x37, 8);
  writeRegister(machine, 0x2e, Wake);
  // A jump to the next code, then C=DAT0 B.
  writeNibbles(machine, 0x80000, 6, 3, 0, 0, 1, 4, 0xe);
  machine.processor.pc = 0x80000;

  machine.step();
  expect(readRegister(machine, 0x2e)).toBe(Wake | Request);
  machine.step();
  expect(readRegister(machine, 0x2e)).toBe(0);
});

/** The first transfer sets WKE again: it stays. */
test('a new WKE stays', () => {
  const machine = createSleeping();
  writeRegister(machine, 0x37, 8);
  writeRegister(machine, 0x2e, Wake);
  // DAT0=C with one nibble.
  writeNibbles(machine, 0x80000, 1, 5, 0xc, 0);
  machine.processor.pc = 0x80000;
  machine.processor.d0 = 0x0012e;
  machine.processor.c = BigInt(Wake);

  machine.step();

  expect(readRegister(machine, 0x2e)).toBe(Wake | Request);
});
