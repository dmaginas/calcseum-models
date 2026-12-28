import { expect, test } from 'vitest';
import { Hp48gxEmulator } from './emulator';
import type { Hp48gxMachine } from './machine';
import { readRegister, writeRegister } from './machines';
import { createCardContent, OwnRom } from './own-rom';
import { stateVersion } from './state-frame';

/**
 * REQ-23, REQ-24, REQ-25, INV-3: the slots with a program of our own, as CardTests.cs of Calcseum. The cards go in and
 * out through `Hp48gxEmulator` as bytes only; the tests look at the machine behind it. The sections are those of
 * hp48gx-hardware.md.
 */

const kilobyte = 1024;
const megabyte = 1024 * kilobyte;
const bankSize = 128 * kilobyte;

const cardDetect = 0x0e;
const cardStatus = 0x0f;
const lineCount = 0x29;
const timer2Control = 0x2f;
const detectionOn = 8;
const moved = 2;
const upperRomBit = 8;

/** Where the tests put port 1 and port 2: each window has 128 KB. */
const port1 = 0xc0000;
const port2 = 0x40000;
const bankSwitcher = 0x7f000;

/** The empty card part of a state: the latch, the seen card bits, and the size 0 for each slot (section 12.4). */
const emptyCardPart = 1 + 1 + 4 + 4;

const offRom = createSwitchedOff().toRom();

/** Section 1.1 and story 6: slot 1 up to 128 KB, slot 2 up to 4 MB. */
test('the slots take the sizes of the story', () => {
  expect(Hp48gxEmulator.cardSizes(1)).toEqual([32 * kilobyte, 128 * kilobyte]);
  expect(Hp48gxEmulator.cardSizes(2))
    .toEqual([32 * kilobyte, 128 * kilobyte, 512 * kilobyte, megabyte, 2 * megabyte, 4 * megabyte]);
  for (const slot of [0, 3]) {
    expect(() => Hp48gxEmulator.cardSizes(slot)).toThrow(RangeError);
  }
});

/** Section 2.4: with ECDT, 10F has bits 1 and 3 for port 1 and bits 0 and 2 for port 2; each card is writable. */
test.each([
  [1, 32 * kilobyte, 0xa],
  [1, 128 * kilobyte, 0xa],
  [2, 32 * kilobyte, 0x5],
  [2, 128 * kilobyte, 0x5],
  [2, 512 * kilobyte, 0x5],
  [2, megabyte, 0x5],
  [2, 2 * megabyte, 0x5],
  [2, 4 * megabyte, 0x5],
])('the card status shows the card (slot %s, %s bytes)', (slot, size, status) => {
  const emulator = createSwitchedOffEmulator();
  expect(readCardStatus(emulator, true)).toBe(0);

  expect(emulator.insertCard(slot, undefined, size)).toBeUndefined();

  expect(readCardStatus(emulator, true)).toBe(status);
  expect(readCardStatus(emulator, false)).toBe(0);
  expect(emulator.insertCard(3 - slot, undefined, 32 * kilobyte)).toBeUndefined();
  expect(readCardStatus(emulator, true)).toBe(0xf);
  expect(emulator.removeCard(slot)).toBeUndefined();
  expect(readCardStatus(emulator, true)).toBe(0xf - status);
});

/** Section 2.4: a change sets SMP once, while ECDT and RUN of TIMER2 are set; the program clears it. */
test('a change of a slot sets SMP once', () => {
  const emulator = createSwitchedOffEmulator();
  const machine = emulator.machine;
  writeRegister(machine, timer2Control, 1);
  writeRegister(machine, cardDetect, detectionOn);

  emulator.insertCard(1, undefined, 32 * kilobyte);
  emulator.advance(10);
  expect(readRegister(machine, cardDetect)).toBe(detectionOn | moved);

  writeRegister(machine, cardDetect, detectionOn);
  emulator.advance(10);
  expect(readRegister(machine, cardDetect)).toBe(detectionOn);

  emulator.removeCard(1);
  emulator.advance(10);
  expect(readRegister(machine, cardDetect)).toBe(detectionOn | moved);
});

/** Section 2.4: without ECDT or without RUN, the detection waits; it sees the change when both are set. */
test.each([
  [0, detectionOn],
  [1, 0],
])('the detection waits for ECDT and RUN (RUN %s, 10E %s)', (run, detection) => {
  const emulator = createSwitchedOffEmulator();
  const machine = emulator.machine;
  writeRegister(machine, timer2Control, run);
  writeRegister(machine, cardDetect, detection);

  emulator.insertCard(2, undefined, 128 * kilobyte);
  emulator.advance(10);
  expect(readRegister(machine, cardDetect)).toBe(detection);

  writeRegister(machine, timer2Control, 1);
  writeRegister(machine, cardDetect, detectionOn);
  emulator.advance(10);
  expect(readRegister(machine, cardDetect)).toBe(detectionOn | moved);
});

/**
 * REQ-24, sections 1.4 and 1.5: port 1 shows the bytes of the file, the lower nibble first, and again in a larger
 * window. It can be written, and the change is in the card, but not in the bytes that the caller gave.
 */
test('port 1 shows its card where CE2 is configured', () => {
  const emulator = createSwitchedOffEmulator();
  const machine = emulator.machine;
  const content = createCardContent(32 * kilobyte, 1);
  const given = content.slice();
  emulator.insertCard(1, given, given.length);
  configurePorts(machine);

  expect(machine.read(port1)).toBe(content[0]! & 0xf);
  expect(machine.read(port1 + 1)).toBe(content[0]! >> 4);
  expect(machine.read(port1 + 0xffff)).toBe(content.at(-1)! >> 4);
  // A card of 32 KB repeats in the window of 128 KB.
  expect(machine.read(port1 + 0x10000)).toBe(content[0]! & 0xf);

  machine.write(port1 + 3, 0xc);
  const expected = content.slice();
  expected[1] = (content[1]! & 0xf) | 0xc0;
  expectSame(emulator.readCard(1), expected);
  expectSame(given, content);
});

/**
 * Section 1.3: a data read of 7F040 + 2n selects bank n of port 2, 7F000 switches it off. A fetch of code does not move
 * the latch. Port 2 answers only with DA19 = 0.
 */
test('the bank switcher selects the bank of port 2', () => {
  const emulator = createSwitchedOffEmulator();
  const machine = emulator.machine;
  const content = createCardContent(512 * kilobyte, 2);
  emulator.insertCard(2, content, content.length);
  configurePorts(machine);

  expect(machine.read(port2 + 0x123)).toBe(0);
  for (let bank = 0; bank < 4; bank++) {
    machine.read(bankSwitcher + 0x40 + 2 * bank);
    expect(machine.bankLatch).toBe(0x20 | bank);
    expect(machine.read(port2 + 2 * 0x91 + 1)).toBe(content[bank * bankSize + 0x91]! >> 4);
  }

  machine.fetch(bankSwitcher + 0x40);
  expect(machine.bankLatch).toBe(0x23);

  machine.write(port2 + 0x10, 0x7);
  const expected = content.slice();
  expected[3 * bankSize + 8] = (content[3 * bankSize + 8]! & 0xf0) | 0x7;
  expectSame(emulator.readCard(2), expected);

  // Bank 5 of a card with 4 banks repeats bank 1.
  machine.read(bankSwitcher + 0x40 + 2 * 5);
  expect(machine.read(port2)).toBe(content[bankSize]! & 0xf);

  writeRegister(machine, lineCount, upperRomBit);
  expect(machine.read(port2)).toBe(0xd);
  machine.write(port2, ~content[bankSize]! & 0xf);
  writeRegister(machine, lineCount, 0);

  machine.read(bankSwitcher);
  expect(machine.bankLatch).toBe(0);
  expect(machine.read(port2 + 1)).toBe(0);
  machine.write(port2 + 0x20, 0x9);
  expectSame(emulator.readCard(2), expected);
});

/** Section 1.3: the latch reaches the last bank of the largest card. */
test('bank 31 is the end of a card of 4 MB', () => {
  const emulator = createSwitchedOffEmulator();
  const machine = emulator.machine;
  emulator.insertCard(2, undefined, 4 * megabyte);
  configurePorts(machine);

  machine.read(bankSwitcher + 0x40 + 2 * 31);
  machine.write(port2 + 0x3efff, 0xb);

  expect(machine.read(port2 + 0x3efff)).toBe(0xb);
  const card = emulator.readCard(2)!;
  expect(card.findIndex((value) => value !== 0)).toBe(31 * bankSize + (0x3efff >> 1));
});

/** Own choice, section 12.6: a new card holds zeros. `readCard` gives a copy. */
test('a new card holds zeros, and a read gives a copy', () => {
  const emulator = createSwitchedOffEmulator();
  expect(emulator.readCard(1)).toBeUndefined();
  expect(emulator.hasCard(1)).toBe(false);

  emulator.insertCard(1, undefined, 128 * kilobyte);
  expect(emulator.hasCard(1)).toBe(true);
  expect(emulator.hasCard(2)).toBe(false);
  const card = emulator.readCard(1)!;
  expectSame(card, new Uint8Array(128 * kilobyte));

  card[0] = 5;
  expect(emulator.readCard(1)![0]).toBe(0);
});

/**
 * REQ-23: only while off (section 5.3, off), not into a used slot, not out of an empty slot; nothing changes after a
 * refusal. Source: the requirements Only while off and Slot in use of story 6; the texts are those of the C# engine.
 */
test('refusals name the reason and change nothing', () => {
  const on = new Hp48gxEmulator(OwnRom.createBusy().toRom());
  on.advance(10);
  expect(on.isSwitchedOff).toBe(false);
  expect(on.insertCard(1, undefined, 32 * kilobyte)).toBe('Switch the HP 48GX off before you insert a card into slot 1.');
  expect(on.removeCard(2)).toBe('Switch the HP 48GX off before you remove the card from slot 2.');
  expect(on.checkCardSize(2, 64 * kilobyte)).toBe('Switch the HP 48GX off before you insert a card into slot 2.');
  expect(on.readCard(1)).toBeUndefined();

  const off = createSwitchedOffEmulator();
  expect(off.isSwitchedOff).toBe(true);
  expect(off.removeCard(2)).toBe('Slot 2 holds no card.');
  const content = createCardContent(32 * kilobyte, 3);
  off.insertCard(2, content, content.length);
  expect(off.insertCard(2, undefined, 128 * kilobyte)).toBe('Slot 2 already holds a card. Remove it first.');
  expect(off.checkCardSize(2, 64 * kilobyte)).toBe('Slot 2 already holds a card. Remove it first.');
  expectSame(off.readCard(2), content);
  expect(off.hasCard(1)).toBe(false);
});

/**
 * REQ-24: a size that the slot does not take is refused, and the reason names the allowed sizes. Source: the requirement
 * Wrong size of the story and the sizes of section 12.6; the texts are those of the C# engine.
 */
test.each([
  [1, 64 * kilobyte, 'Slot 1 takes cards of 32 KB or 128 KB, not of 64 KB.'],
  [1, 512 * kilobyte, 'Slot 1 takes cards of 32 KB or 128 KB, not of 512 KB.'],
  [2, 8 * megabyte, 'Slot 2 takes cards of 32 KB, 128 KB, 512 KB, 1 MB, 2 MB, or 4 MB, not of 8 MB.'],
  [2, 1000, 'Slot 2 takes cards of 32 KB, 128 KB, 512 KB, 1 MB, 2 MB, or 4 MB, not of 1000 bytes.'],
  [2, 1, 'Slot 2 takes cards of 32 KB, 128 KB, 512 KB, 1 MB, 2 MB, or 4 MB, not of 1 byte.'],
  [2, 0, 'Slot 2 takes cards of 32 KB, 128 KB, 512 KB, 1 MB, 2 MB, or 4 MB, not of 0 bytes.'],
])('a wrong size names the allowed sizes (slot %s, %s bytes)', (slot, size, reason) => {
  const emulator = createSwitchedOffEmulator();

  expect(emulator.insertCard(slot, new Uint8Array(size), size)).toBe(reason);
  expect(emulator.checkCardSize(slot, size)).toBe(reason);
  expect(emulator.readCard(slot)).toBeUndefined();
  expect(emulator.checkCardSize(slot, 32 * kilobyte)).toBeUndefined();
  expect(emulator.checkCardSize(2, 4 * megabyte * 1024)).toBeDefined();
});

/** REQ-25, section 12.4: the cards, their content, the latch, and the seen card bits are kept. */
test('cards are kept in the state', () => {
  const emulator = createSwitchedOffEmulator();
  const card1 = createCardContent(128 * kilobyte, 4);
  const card2 = createCardContent(megabyte, 5);
  emulator.insertCard(1, card1, card1.length);
  emulator.insertCard(2, card2, card2.length);
  configurePorts(emulator.machine);
  emulator.machine.read(bankSwitcher + 0x4e);
  writeRegister(emulator.machine, timer2Control, 1);
  writeRegister(emulator.machine, cardDetect, detectionOn);
  emulator.advance(10);
  const state = emulator.save();
  const before = state.slice();

  const copy = Hp48gxEmulator.restore(offRom, { version: stateVersion, content: state })!;

  expectSame(copy.save(), state);
  expectSame(copy.readCard(1), card1);
  expectSame(copy.readCard(2), card2);
  const machine = copy.machine;
  expect(machine.bankLatch).toBe(0x27);
  expect(machine.fetch(port2 + 0x80)).toBe(card2[7 * bankSize + 0x40]! & 0xf);

  // The change was seen before the state was taken, so no second SMP comes.
  writeRegister(machine, cardDetect, detectionOn);
  copy.advance(10);
  expect(readRegister(machine, cardDetect)).toBe(detectionOn);

  // The card is a copy, not a view of the state.
  machine.write(port2 + 0x80, ~card2[7 * bankSize + 0x40]! & 0xf);
  expectSame(state, before);
});

/**
 * REQ-25, section 12.4: a state without cards has an empty card part. The same content without it, as version 1, goes on
 * without cards and is saved again as version 2.
 */
test('a state of version 1 goes on without cards', () => {
  const state = createSwitchedOffEmulator().save();
  expectSame(state.subarray(-emptyCardPart), new Uint8Array(emptyCardPart));

  const copy = Hp48gxEmulator.restore(offRom, { version: 1, content: state.subarray(0, -emptyCardPart) })!;

  expect(copy.hasCard(1)).toBe(false);
  expect(copy.hasCard(2)).toBe(false);
  expectSame(copy.save(), state);
});

/**
 * A program that switches the calculator off at once: OUT = 0, INTOFF, SHUTDN (section 5.3, off). The upper half of the
 * ROM has a D under port 2.
 */
function createSwitchedOff(): OwnRom {
  const rom = new OwnRom().at(port2).add('D').at(0).goto(OwnRom.start).at(OwnRom.start).add('20', OwnRom.reset)
    .loadC(OwnRom.registers, 5).add(OwnRom.configure)
    .add(OwnRom.maskKeys);
  const sleep = rom.here;
  return rom.add(OwnRom.sleep).goto(sleep).at(OwnRom.interrupt).add(OwnRom.returnFromInterrupt);
}

function createSwitchedOffEmulator(): Hp48gxEmulator {
  const emulator = new Hp48gxEmulator(offRom);
  emulator.advance(10);
  return emulator;
}

/** The RAM at 80000, the bank switcher at 7F000, port 1 at C0000, port 2 at 40000 (own choice for the tests). */
function configurePorts(machine: Hp48gxMachine): void {
  for (const value of [0xc0000, 0x80000, 0xff000, bankSwitcher, 0xc0000, port1, 0xc0000, port2]) {
    machine.configure(value);
  }

  expect(machine.identify()).toBe(0);
}

function readCardStatus(emulator: Hp48gxEmulator, isDetecting: boolean): number {
  writeRegister(emulator.machine, cardDetect, isDetecting ? detectionOn : 0);
  return readRegister(emulator.machine, cardStatus);
}

/** `toEqual` is slow for so many bytes. */
function expectSame(actual: Uint8Array | undefined, expected: Uint8Array): void {
  expect(actual?.length).toBe(expected.length);
  expect(actual!.findIndex((value, i) => value !== expected[i])).toBe(-1);
}
