import { expect, test } from 'vitest';
import { ClockSetting } from './clock-setting';
import type { Hp48gxMachine } from './machine';
import { createMachine, readRegister, run, writeNibbles, writeRegister } from './machines';
import { OwnRom } from './own-rom';

/**
 * REQ-11: setting the clock of the program, hp48gx-hardware.md, sections 6.1 and 12.3, as ClockTests.cs of Calcseum.
 * Its test SecondChangeReachesTheSwitchedOffProgram needs the original program; it is in original-program.test.ts.
 */

const stepsPerDay = 24 * 60 * 60 * 8192;

/** Section 6.1: 1970-01-01 is day 719528. */
const day1970 = 719_528 * stepsPerDay;

const eventTime = OwnRom.ram + 0x58;
const eventChecksum = OwnRom.ram + 0x65;
const switchOffTime = OwnRom.ram + 0x69;
const stepsToEvent = 16;

/** TIMER2 before a change. */
const stepsToFirstEvent = 0x50000;

const millisecondsPerDay = 24 * 60 * 60 * 1000;

/** The local time of the start of 1970, as `new DateTime(1970, 1, 1)` in C#. */
function date1970(days = 0, seconds = 0): Date {
  return new Date(1970, 0, 1 + days, 0, 0, seconds);
}

/** A sleeping program whose clock shows the start of 1970. */
function createSleeping(): Hp48gxMachine {
  const machine = createMachine();
  prepareClock(machine);
  return machine;
}

function prepareClock(machine: Hp48gxMachine): void {
  machine.processor.isAsleep = true;
  machine.processor.isInInterrupt = false;
  writeRegister(machine, 0x2f, 1);
  writeRegister(machine, 0x38, 0, 0, 0, 0, 5, 0, 0, 0);
  writeNumber(machine, eventTime, 13, day1970 + stepsToFirstEvent);
  writeNumber(machine, eventChecksum, 4, calculateChecksum(machine));
}

function readTime(machine: Hp48gxMachine): number {
  return readNumber(machine, eventTime, 13) - readRegister(machine, 0x38, 8);
}

/** The CRC as the program finds it: with the register of the hardware. */
function calculateChecksum(machine: Hp48gxMachine): number {
  writeRegister(machine, 0x04, 0, 0, 0, 0);
  for (let i = 0; i < 13; i++) {
    machine.read(eventTime + i);
  }

  return readRegister(machine, 0x04, 4);
}

function readNumber(machine: Hp48gxMachine, address: number, nibbles: number): number {
  let value = 0;
  for (let i = 0; i < nibbles; i++) {
    value += machine.fetch(address + i) * 16 ** i;
  }

  return value;
}

function writeNumber(machine: Hp48gxMachine, address: number, nibbles: number, value: number): void {
  writeNibbles(machine, address, ...Array.from({ length: nibbles }, (_, i) => Math.floor(value / 16 ** i) % 16));
}

test('sets the time, the timer, and the checksum', () => {
  const machine = createSleeping();
  const clock = new ClockSetting(machine);

  clock.set(date1970(2, 3));
  clock.update();

  expect(readRegister(machine, 0x38, 8)).toBe(stepsToEvent);
  expect(readNumber(machine, eventTime, 13)).toBe(day1970 + 2 * stepsPerDay + 3 * 8192 + stepsToEvent);
  expect(readNumber(machine, eventChecksum, 4)).toBe(calculateChecksum(machine));
});

test.each([2, -365])('adds %s days to the clock', (days) => {
  const machine = createSleeping();
  const clock = new ClockSetting(machine);
  const before = readTime(machine);

  clock.add(days * millisecondsPerDay);
  clock.update();

  expect(readTime(machine)).toBe(before + days * stepsPerDay);
  expect(readRegister(machine, 0x38, 8)).toBe(stepsToEvent);
  expect(readNumber(machine, eventChecksum, 4)).toBe(calculateChecksum(machine));
});

/** Section 6.1: TIMER2 has a sign, so a time that has passed is negative. */
test('a timer that has passed counts with its sign', () => {
  const machine = createSleeping();
  writeRegister(machine, 0x38, 0xb, 0xf, 0xf, 0xf, 0xf, 0xf, 0xf, 0xf);
  const clock = new ClockSetting(machine);

  clock.add(1000);
  clock.update();

  expect(readTime(machine)).toBe(day1970 + stepsToFirstEvent + 5 + 8192);
});

/** Section 6.1: only asleep and outside of an interrupt. Section 12.3: RUN and a valid time are needed too. */
test.each(['awake', 'interrupt', 'stopped', 'checksum', 'no time'])('a change waits until the program allows it: %s', (obstacle) => {
  const machine = createSleeping();
  const clock = new ClockSetting(machine);
  switch (obstacle) {
    case 'awake':
      machine.processor.isAsleep = false;
      break;
    case 'interrupt':
      machine.processor.isInInterrupt = true;
      break;
    case 'stopped':
      writeRegister(machine, 0x2f, 0);
      break;
    case 'checksum':
      writeNibbles(machine, eventChecksum, readNumber(machine, eventChecksum, 1) ^ 1);
      break;
    default:
      writeNibbles(machine, eventTime, ...new Array<number>(17).fill(0));
      break;
  }

  const timer = readRegister(machine, 0x38, 8);
  const memory = machine.ram.slice();
  clock.set(date1970(1));
  clock.update();
  expect(readRegister(machine, 0x38, 8)).toBe(timer);
  expect(machine.ram).toEqual(memory);

  // The time that passes meanwhile counts.
  run(machine, 1);
  prepareClock(machine);
  clock.update();
  expect(readTime(machine)).toBe(day1970 + stepsPerDay + 8192);
});

/** Section 12.3: switched off, the program sleeps with OUT = 0 and INTOFF, and then an interrupt in service does not matter. */
test.each([
  [0, false, true],
  [0x1ff, false, false],
  [0, true, false],
])('an interrupt in service holds a change back unless switched off (OUT %s, interrupts on %s)', (output, areKeyInterruptsOn, isChanged) => {
  const machine = createSleeping();
  machine.processor.isInInterrupt = true;
  machine.processor.out = output;
  machine.processor.areKeyInterruptsOn = areKeyInterruptsOn;
  const before = readTime(machine);
  const clock = new ClockSetting(machine);

  clock.add(1000);
  clock.update();

  expect(readTime(machine)).toBe(before + (isChanged ? 8192 : 0));
});

test('waiting changes add up until a new time replaces them', () => {
  const machine = createSleeping();
  const before = readTime(machine);
  machine.processor.isAsleep = false;
  const clock = new ClockSetting(machine);

  clock.add(60 * 60 * 1000);
  clock.update();
  clock.add(2 * 60 * 60 * 1000);
  machine.processor.isAsleep = true;
  clock.update();
  expect(readTime(machine)).toBe(before + stepsPerDay / 8);

  clock.add(5 * millisecondsPerDay);
  clock.set(date1970());
  clock.add(millisecondsPerDay);
  clock.update();
  expect(readTime(machine)).toBe(day1970 + stepsPerDay);

  // Nothing waits any more.
  const memory = machine.ram.slice();
  writeRegister(machine, 0x38, 9);
  clock.update();
  expect(machine.ram).toEqual(memory);
  expect(readRegister(machine, 0x38)).toBe(9);
});

/** 50 µs are shorter than a step of TIMER2. */
test('a time below a step is not lost', () => {
  const machine = createSleeping();
  const before = readTime(machine);
  const clock = new ClockSetting(machine);

  for (let i = 0; i < 20_000; i++) {
    clock.add(0.05);
    clock.update();
  }

  expect(readTime(machine)).toBe(before + 8192);
});

/** Own choice, section 12.3: the time of the automatic switch-off moves too, but 0 means none. */
test.each([
  [1, 5_000_000, 5_000_000 + stepsPerDay],
  [-1, stepsPerDay + 7, 7],
  [1, 0, 0],
])('the switch-off moves with the clock (%s days, from %s)', (days, before, after) => {
  const machine = createSleeping();
  writeNumber(machine, switchOffTime, 13, before);
  const clock = new ClockSetting(machine);

  clock.add(days * millisecondsPerDay);
  clock.update();

  expect(readNumber(machine, switchOffTime, 13)).toBe(after);
});
