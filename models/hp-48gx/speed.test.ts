import { expect, test } from 'vitest';
import { Hp48gxEmulator } from './emulator';
import { type Hp48gxMachine, unitsPerSecond } from './machine';
import { createMachine, readRegister, run, writeNibbles, writeRegister } from './machines';
import { OwnRom } from './own-rom';

/** REQ-10: the speed, hp48gx-processor.md, Cycles, as SpeedTests.cs of Calcseum. */

const displayOn = 8;

// The time of a quarter cycle in units of the machine.
const unitsWithDisplay = 7_868;
const unitsWithoutDisplay = 7_083;

const longestInstruction = 200;

/** Executes this code in the RAM, with the address in D0. */
function execute(machine: Hp48gxMachine, address: number, ...code: number[]): void {
  const place = OwnRom.ram + 0x1000;
  writeNibbles(machine, place, ...code);
  machine.processor.pc = place;
  machine.processor.d0 = address;
  machine.step();
}

/** "7,868,000 per second with the display off and 7,083,000 with the display on". TIMER2 does not depend on it. */
test.each([
  [displayOn, displayOn, 7_083_000],
  [0, 0, 7_868_000],
  [displayOn, 0, (7_083_000 + 7_868_000) / 2],
  [0, displayOn, (7_083_000 + 7_868_000) / 2],
])('a second has the quarter cycles of the display (%s, then %s)', (firstHalf, secondHalf, expected) => {
  const machine = createMachine();
  writeRegister(machine, 0x38, 0, 0, 0, 4);
  writeRegister(machine, 0x2f, 1);

  writeRegister(machine, 0, firstHalf);
  run(machine, 0.5);
  writeRegister(machine, 0, secondHalf);
  run(machine, 0.5);

  expect(machine.processor.time).toBeGreaterThanOrEqual(Math.trunc(expected) - longestInstruction);
  expect(machine.processor.time).toBeLessThanOrEqual(Math.trunc(expected) + longestInstruction);
  expect(readRegister(machine, 0x38, 4)).toBe(0x4000 - 8192);
});

/** Own choice, hp48gx-hardware.md, 12.2: DON counts as it is before the instruction. */
test.each([
  [displayOn, 0, unitsWithDisplay],
  [0, displayOn, unitsWithoutDisplay],
])('the instruction that switches the display has the speed before (%s to %s)', (before, after, units) => {
  const machine = createMachine();
  writeRegister(machine, 0, before);
  machine.processor.c = BigInt(after);

  // DAT0=C with one nibble: 52 + 2 quarter cycles in the registers.
  execute(machine, OwnRom.registers, 1, 5, 0xc, 0);

  expect(readRegister(machine, 0)).toBe(after);
  expect(machine.time).toBe(54 * units);
});

/**
 * Memory on the GX: "Reading the address 00138 costs 5 more", on top of 54 + 2n in the registers. A read that begins
 * before it: hp48gx-hardware.md, 12.2.
 */
test.each([
  [0x00138, 1, 56 + 5],
  [0x00139, 1, 56],
  [0x00138, 8, 70 + 5],
  [0x00137, 2, 58 + 5],
  [0x80038, 1, 61],
])('a read of the first nibble of TIMER2 is slow (address %s, %s nibbles)', (address, nibbles, expected) => {
  const machine = createMachine();

  // A=DAT0 with this number of nibbles.
  execute(machine, address, 1, 5, 0xa, nibbles - 1);

  expect(machine.time).toBe(expected * unitsWithoutDisplay);
});

test('a write of TIMER2 is not slow', () => {
  const machine = createMachine();

  execute(machine, 0x00138, 1, 5, 0xc, 0);

  expect(machine.time).toBe(54 * unitsWithoutDisplay);
});

/** What Save() of the C# engine compares: the time, the processor, the registers, and the RAM. */
function readState(emulator: Hp48gxEmulator) {
  const machine = emulator.machine;
  const processor = machine.processor;
  return {
    elapsedUnits: emulator.elapsedUnits,
    machineTime: machine.time,
    processor: {
      a: processor.a, b: processor.b, c: processor.c, d: processor.d, r: Array.from({ length: 5 }, (_, i) => processor.r[i]),
      d0: processor.d0, d1: processor.d1, pc: processor.pc, p: processor.p, st: processor.st, hst: processor.hst,
      out: processor.out, returnStack: processor.returnStack, carry: processor.carry, isDecimal: processor.isDecimal,
      time: processor.time, isAsleep: processor.isAsleep, isInInterrupt: processor.isInInterrupt,
      areKeyInterruptsOn: processor.areKeyInterruptsOn, keyInterruptState: processor.keyInterruptState,
    },
    registers: Array.from({ length: 0x40 }, (_, i) => machine.registers.read(i)),
    clock: machine.registers.clock,
    ram: machine.ram.slice(),
  };
}

/**
 * One long step and many short ones let the same time pass; a long one does not overflow. Calcseum compares Save();
 * the web model keeps no state, so the test compares the time, the processor, the registers, and the RAM.
 */
test('advance loses no time', () => {
  const rom = new OwnRom().goto(0).toRom();
  const once = new Hp48gxEmulator(rom);
  const often = new Hp48gxEmulator(rom);

  once.advance(20_000);
  for (let i = 0; i < 20_000; i++) {
    often.advance(1);
  }

  expect(readState(often)).toEqual(readState(once));
  // Seconds of emulated time take seconds in Node too.
}, 60_000);

/**
 * New in the port (plan, Design Notes, Time): a number is exact only to 2^53, so the emulator moves the origin of the
 * machine time back by whole seconds after each advance. The time since the start still grows.
 */
test('the origin of the machine time moves back by whole seconds', () => {
  const emulator = new Hp48gxEmulator(new OwnRom().goto(0).toRom());
  let elapsed = 0;
  for (let second = 1; second <= 5; second++) {
    emulator.advance(1000);
    expect(emulator.machine.time).toBeLessThan(2 * unitsPerSecond);
    expect(emulator.elapsedUnits).toBeGreaterThan(elapsed);
    expect(emulator.elapsedUnits).toBeGreaterThanOrEqual(second * unitsPerSecond);
    expect(emulator.elapsedUnits).toBeLessThan(second * unitsPerSecond + longestInstruction * unitsWithDisplay);
    elapsed = emulator.elapsedUnits;
  }

  emulator.advance(12_500);
  expect(emulator.machine.time).toBeLessThan(2 * unitsPerSecond);
  expect(emulator.elapsedUnits).toBeGreaterThanOrEqual(17.5 * unitsPerSecond);
  // Seconds of emulated time take seconds in Node too.
}, 60_000);
