import { expect, test } from 'vitest';
import type { Hp48gxMachine } from './machine';
import { createMachine, findDarkPixels, readRegister, sortPixels, writeRegister } from './machines';
import { OwnRom } from './own-rom';
import { Hp48gxAnnunciators } from './picture';
import { readPicture } from './picture-reader';

/** REQ-04: the picture, hp48gx-hardware.md, sections 3 to 3.3, as PictureTests.cs of Calcseum. The pictures are our own. */

const displayOn = 8;
const main = 0x80400;
const menu = 0x81000;
const row = OwnRom.row;

function createPictureMachine(control: number, lineOffset: number, lastRow: number): Hp48gxMachine {
  const machine = createMachine();
  writeRegister(machine, 0x00, control);
  writeRegister(machine, 0x20, ...split(main, 5));
  writeRegister(machine, 0x25, ...split(lineOffset, 3));
  writeRegister(machine, 0x28, ...split(lastRow, 2));
  writeRegister(machine, 0x30, ...split(menu, 5));
  return machine;
}

function split(value: number, nibbles: number): number[] {
  return Array.from({ length: nibbles }, (_, i) => (value >> (4 * i)) & 0xf);
}

/** Sets bits of the RAM, counted from this address. */
function setPixels(machine: Hp48gxMachine, address: number, ...bits: number[]): void {
  for (const bit of bits) {
    const nibble = address + Math.trunc(bit / 4);
    machine.write(nibble, machine.fetch(nibble) | (1 << (bit % 4)));
  }
}

function expectPixels(machine: Hp48gxMachine, ...expected: [number, number][]): void {
  expect(findDarkPixels(readPicture(machine))).toEqual(sortPixels(expected));
}

test('the pixels lie in the bits from left to right', () => {
  const machine = createPictureMachine(displayOn, 0, 63);
  setPixels(machine, main, 0, 5, 130);
  setPixels(machine, main + 63 * row, 1);

  expectPixels(machine, [0, 0], [5, 0], [130, 0], [1, 63]);
});

/** Section 3.1: from an offset of 4 on, two more nibbles belong to each row. */
test.each([
  [3, row],
  [4, row + 2],
  [7, row + 2],
])('the offset %s moves the picture to the left', (offset, step) => {
  const machine = createPictureMachine(displayOn | offset, 0, 63);
  setPixels(machine, main, offset - 1, offset, offset + 130);
  setPixels(machine, main + step, offset + 9);

  expectPixels(machine, [0, 0], [130, 0], [9, 1]);
});

/** Section 3.1: the line offset has a sign and is rounded down to an even number; the start too. */
test.each([
  [6, row + 6],
  [7, row + 6],
  [-4, row - 4],
  [-2 * row, -row],
])('the line offset %s changes the step between the rows', (lineOffset, step) => {
  const machine = createPictureMachine(displayOn, lineOffset, 63);
  writeRegister(machine, 0x20, 1);
  setPixels(machine, main + 10 * step, 100);

  expect(readPicture(machine).isDark(100, 10)).toBe(true);
});

/** Section 3.2: v + 1 rows of the main picture, then the menu without both offsets. */
test.each([55, 2])('the menu follows the main picture with the last row %s', (lastRow) => {
  const machine = createPictureMachine(displayOn | 4, 6, lastRow);
  const step = row + 6 + 2;
  setPixels(machine, main + lastRow * step, 4 + 20);
  setPixels(machine, main + (lastRow + 1) * step, 4 + 30);
  setPixels(machine, menu, 0);
  setPixels(machine, menu + row, 7);

  expectPixels(machine, [20, lastRow], [0, lastRow + 1], [7, lastRow + 2]);
});

test.each([0, 1, 63])('the smallest and largest height show no menu (last row %s)', (lastRow) => {
  const machine = createPictureMachine(displayOn, 0, lastRow);
  setPixels(machine, main + 63 * row, 3);
  setPixels(machine, menu, 0);

  expectPixels(machine, [3, 63]);
});

/** Section 3, DON. The signs do not depend on it (2.1). */
test('the display without DON is empty', () => {
  const machine = createPictureMachine(0, 0, 55);
  setPixels(machine, main, 0, 1, 2);
  setPixels(machine, menu, 0, 1, 2);
  writeRegister(machine, 0x0b, 4, 8);
  writeRegister(machine, 0x2f, 1);

  expectPixels(machine);
  expect(readPicture(machine).annunciators).toBe(Hp48gxAnnunciators.Alpha);
});

test('the picture is a copy and does not count in the CRC', () => {
  const machine = createPictureMachine(displayOn, 0, 55);
  const picture = readPicture(machine);

  setPixels(machine, main, 0);

  expect(picture.isDark(0, 0)).toBe(false);
  expect(readPicture(machine).isDark(0, 0)).toBe(true);
  expect(readRegister(machine, 0x04, 4)).toBe(0);
});
