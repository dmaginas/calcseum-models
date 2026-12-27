import { expect, test } from 'vitest';
import { createMachine, readRegister, writeNibbles, writeRegister } from './machines';
import { Hp48gxAnnunciators } from './picture';
import { readPicture } from './picture-reader';
import { HardwareRegisters } from './registers';

/** REQ-03: the registers, hp48gx-hardware.md, section 2 with 2.1 to 2.5, 3.4, and 12.2, as HardwareRegistersTests.cs of Calcseum. */

/** Each line: first and last register, the value after a reset, and what F leaves. */
const table = `
100 102 0 F
103 103 0 E
104 107 0 F
108 108 0 0
109 109 1 F
10A 10A 0 0
10B 10C 0 F
10D 10D 0 7
10E 10E 0 F
10F 10F 0 0
110 110 0 F
111 111 8 8
112 112 0 0
113 119 0 0
11A 11A 0 6
11B 11B 0 F
11C 11C 0 C
11D 11D 0 1
11E 11F 0 F
120 127 0 F
128 128 F F
129 129 3 F
12A 12D 0 F
12E 12F 0 7
130 13F 0 F`;

const registers: [number, number, number][] = table.trim().split('\n').flatMap((line) => {
  const [first, last, start, written] = line.trim().split(' ').map((text) => Number.parseInt(text, 16)) as [number, number, number, number];
  return Array.from({ length: last - first + 1 }, (_, i): [number, number, number] => [first + i, start, written]);
});

test('the table names all 64 registers', () => expect(registers).toHaveLength(64));

test.each(registers)('register %s has its start value and keeps its bits', (address, start, written) => {
  const hardware = new HardwareRegisters();

  expect(hardware.read(address - 0x100)).toBe(start);
  hardware.write(address - 0x100, 0xf);
  expect(hardware.read(address - 0x100)).toBe(written);
});

/** Section 2.5: SON = 0 clears 112 and the rest of 110. */
test('the serial port is cleared when it is switched off', () => {
  const hardware = new HardwareRegisters();
  hardware.write(0x10, 0xf);
  hardware.write(0x12, 0xf);
  expect(hardware.read(0x12)).toBe(0xc);

  hardware.write(0x10, 0x7);
  expect([hardware.read(0x10), hardware.read(0x12)]).toEqual([0, 0]);
});

/** Sections 2.5 and 12.2: a program that sends must not wait for ever. */
test.each([
  [0x10, 0xc, 0x18, 2],
  [0x1c, 0x4, 0x19, 5],
])('an empty send buffer requests an interrupt (control %s)', (control, value, request, bits) => {
  const hardware = new HardwareRegisters();
  hardware.write(control, value);

  expect(hardware.isNint2Active(true)).toBe(true);
  expect(hardware.read(request)).toBe(bits);
  hardware.write(control, 0);
  expect(hardware.isNint2Active(false)).toBe(false);
  expect(hardware.read(request)).toBe(0);
});

/** Section 2, 118 and 119. */
test('the service requests show timer, key, and software interrupt', () => {
  const machine = createMachine();
  writeRegister(machine, 0x37, 8);
  writeRegister(machine, 0x2e, 2);
  expect([readRegister(machine, 0x18), readRegister(machine, 0x19)]).toEqual([4, 4]);

  writeRegister(machine, 0x2e, 0);
  writeRegister(machine, 0x0e, 1);
  expect([readRegister(machine, 0x18), readRegister(machine, 0x19)]).toEqual([0, 2]);

  writeRegister(machine, 0x0e, 0);
  machine.keys.set('A', true);
  machine.step();
  expect(readRegister(machine, 0x19)).toBe(0);
  machine.processor.out = 0x002;
  machine.step();
  expect(readRegister(machine, 0x19)).toBe(8);
});

/** Section 2.1. The signs of the table, in its order. */
test.each([
  [0x0b, 1, Hp48gxAnnunciators.LeftShift],
  [0x0b, 2, Hp48gxAnnunciators.RightShift],
  [0x0b, 4, Hp48gxAnnunciators.Alpha],
  [0x0b, 8, Hp48gxAnnunciators.Alert],
  [0x0c, 1, Hp48gxAnnunciators.Busy],
  [0x0c, 2, Hp48gxAnnunciators.Transmitting],
  [0x0c, 4, Hp48gxAnnunciators.None],
])('an annunciator needs its bit and both switches (offset %s, bit %s)', (offset, bit, expected) => {
  const annunciatorsOn = 8;
  const machine = createMachine();
  writeRegister(machine, 0x0c, annunciatorsOn);
  writeRegister(machine, offset, bit | (offset === 0x0c ? annunciatorsOn : 0));
  writeRegister(machine, 0x2f, 1);
  expect(readPicture(machine).annunciators).toBe(expected);

  writeRegister(machine, 0x2f, 0);
  expect(readPicture(machine).annunciators).toBe(Hp48gxAnnunciators.None);

  writeRegister(machine, 0x2f, 1);
  writeRegister(machine, 0x0c, offset === 0x0c ? bit : 0);
  expect(readPicture(machine).annunciators).toBe(Hp48gxAnnunciators.None);
});

/** Section 2.2: the check values of source C. */
test.each([
  ['A', 0x538d],
  ['Preston Brown', 0xf577],
])('the CRC of the text %s is right', (text, expected) => {
  const machine = createMachine();
  const nibbles = Array.from(text).flatMap((letter) => [letter.charCodeAt(0) & 0xf, letter.charCodeAt(0) >> 4]);
  writeNibbles(machine, 0x80000, ...nibbles);
  writeRegister(machine, 0x04, 0, 0, 0, 0);

  for (let i = 0; i < nibbles.length; i++) {
    machine.read(0x80000 + i);
  }

  expect(readRegister(machine, 0x04, 4)).toBe(expected);
});

/** Section 2.2: neither instructions nor registers count. The program runs in the RAM. */
test('the CRC counts only data', () => {
  const machine = createMachine();
  // D0=(5) 00100, C=DAT0 B, D0=(5) 80100, C=DAT0 B, with the letter A at 80100.
  writeNibbles(machine, 0x80000, 1, 0xb, 0, 0, 1, 0, 0, 1, 4, 0xe, 1, 0xb, 0, 0, 1, 0, 8, 1, 4, 0xe);
  writeNibbles(machine, 0x80100, 1, 4);
  writeRegister(machine, 0x00, 5, 5);
  machine.processor.pc = 0x80000;

  machine.step();
  machine.step();
  machine.step();
  expect(readRegister(machine, 0x04, 4)).toBe(0);
  machine.step();
  expect(readRegister(machine, 0x04, 4)).toBe(0x538d);
});

/** Section 3.4: 64 rows in 1/64 s, counted down. DA19 and M32 stay. */
test('the line counter follows the refresh', () => {
  const hardware = new HardwareRegisters();
  hardware.write(0x29, 0x8);
  const lines: number[] = [];
  for (let i = 0; i < 65; i++) {
    expect(hardware.read(0x29) & 0xc).toBe(8);
    lines.push(hardware.read(0x28) | ((hardware.read(0x29) & 3) << 4));
    hardware.countDown(HardwareRegisters.stepsPerSecond / 4096);
  }

  expect(lines).toEqual([...Array.from({ length: 64 }, (_, i) => 63 - i), 63]);
});
