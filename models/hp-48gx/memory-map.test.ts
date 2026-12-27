import { expect, test } from 'vitest';
import { Hp48gxMachine } from './machine';
import { writeNibbles } from './machines';
import { OwnRom } from './own-rom';

/** REQ-03: the controllers, hp48gx-hardware.md, sections 1.1 to 1.6, 7, and 12.2, as MemoryMapTests.cs of Calcseum. */

const upperRomBit = 8;

function createMachine(add?: (rom: OwnRom) => void): Hp48gxMachine {
  const rom = new OwnRom();
  add?.(rom);
  return new Hp48gxMachine(rom.toRom());
}

/** The places after the start of the original program: registers, RAM, bank switcher, and both ports. */
function configureAll(machine: Hp48gxMachine, port2: number): void {
  for (const value of [0x00100, 0xc0000, 0x80000, 0xff000, 0x7f000, 0xff000, 0x7e000, 0xff000, port2]) {
    machine.configure(value);
  }
}

/** Section 1.5, the table of C=ID, from one CONFIG to the next. */
test('configuration goes through the chain and identifies the next value', () => {
  const machine = createMachine();
  const values = [0x00100, 0xc0000, 0x80000, 0xff000, 0x7f000, 0xfe000, 0x7e000, 0xfd000, 0x7c000];
  const identities = [machine.identify()];

  for (const value of values) {
    machine.configure(value);
    identities.push(machine.identify());
  }

  expect(identities).toEqual([0x00019, 0x00003, 0x000f4, 0x00005, 0x000f6, 0x00007, 0x000f8, 0x00001, 0x000f2, 0x00000]);
});

/** Section 1.5: after UNCNFG the old values are still there. */
test('an unconfigured device can be restored with its identity', () => {
  const machine = createMachine();
  machine.configure(0x00123);
  machine.configure(0xc0fff);
  machine.configure(0x81234);
  machine.write(0x80005, 7);

  machine.unconfigure(0x9ffff);

  expect(machine.identify()).toBe(0xc0003);
  expect(machine.read(0x80005)).toBe(0);
  machine.configure(0xc0000);
  expect(machine.identify()).toBe(0x800f4);
  machine.configure(0x80000);
  expect(machine.read(0x80005)).toBe(7);

  machine.unconfigure(0x0013f);
  expect(machine.identify()).toBe(0x00119);
});

test('configuration has no effect if all are configured', () => {
  const machine = createMachine();
  configureAll(machine, 0xc0000);
  machine.write(0x80000, 5);

  machine.configure(0xc0000);
  machine.configure(0x40000);

  expect(machine.identify()).toBe(0);
  expect(machine.read(0x80000)).toBe(5);
});

/** Section 1.5: a half-configured device does not answer, and the chain does not go on behind it. */
test('a half-configured device does not answer', () => {
  const machine = createMachine((rom) => rom.at(0x80000).add('9'));
  machine.configure(0x00100);
  writeNibbles(machine, 0x00129, upperRomBit);
  machine.configure(0xc0000);

  machine.write(0x80000, 5);
  machine.unconfigure(0x80000);

  expect(machine.read(0x80000)).toBe(9);
  expect(machine.identify()).toBe(0x000f4);
});

/** Section 1.5, RESET: only the ROM stays. RAM and registers keep their contents. */
test('reset leaves only the ROM', () => {
  const machine = createMachine();
  configureAll(machine, 0x7e000);
  machine.write(0x80000, 5);
  machine.write(0x0011e, 3);

  machine.reset();

  // The ROM, which has zeros there, not the register.
  expect(machine.read(0x0011e)).toBe(0);
  expect(machine.identify()).toBe(0x00119);
  machine.configure(0x00200);
  expect(machine.read(0x0021e)).toBe(3);
  machine.configure(0xc0000);
  machine.configure(0x80000);
  expect(machine.read(0x80000)).toBe(5);
});

/** Section 1.4, priority: registers, RAM, port 1, bank switcher, port 2, ROM. All windows cover 7F000 here. */
test('unconfigure removes the device with the highest priority', () => {
  const machine = createMachine((rom) => rom.at(0x7f000).add('4'));
  for (const value of [0x7f000, 0xc0000, 0x40000, 0xff000, 0x7f000, 0xff000, 0x7f000, 0xff000, 0x7f000]) {
    machine.configure(value);
  }

  const expectNextIs = (identity: number, ...newPlace: number[]) => {
    machine.unconfigure(0x7f000);
    expect(machine.identify()).toBe(identity);
    newPlace.forEach((value) => machine.configure(value));
  };

  expectNextIs(0x7f019, 0x00100);
  expectNextIs(0xc0003, 0xc0000, 0x80000);
  expectNextIs(0xff007, 0xff000, 0x7e000);
  expectNextIs(0xff005, 0xff000, 0x7d000);
  expectNextIs(0xff001, 0xff000, 0x7c000);
  expect(machine.read(0x7f000)).toBe(4);
});

/** Section 1.5: the chip sees the low address bits, so a small window shows the part that the address selects. */
test('the window of the RAM shows the part that the address selects', () => {
  const machine = createMachine((rom) => rom.at(0x41000).add('6'));
  machine.configure(0x00100);
  machine.configure(0xc0000);
  machine.configure(0x80000);
  machine.write(0x83000, 5);

  machine.unconfigure(0x80000);
  machine.configure(0xff000);
  machine.configure(0x43000);

  expect(machine.read(0x43000)).toBe(5);
  expect(machine.read(0x41000)).toBe(6);
});

/** Section 1.2. */
test('DA19 shows the upper half of the ROM', () => {
  const machine = createMachine((rom) => rom.at(0x54321).add('3').at(0xd4321).add('7'));
  machine.configure(0x00100);

  expect([machine.read(0x54321), machine.read(0xd4321)]).toEqual([3, 3]);
  machine.write(0x00129, upperRomBit);
  expect([machine.read(0x54321), machine.read(0xd4321)]).toEqual([3, 7]);
});

/**
 * Sections 1.6, 7, and 12.2: a window without a chip reads as 0. The one of port 2 depends on DA19. The web model has
 * no cards, so both ports are always empty, as in this test of Calcseum.
 */
test('empty windows hide the ROM and read as zero', () => {
  const machine = createMachine((rom) => rom.at(0x7d000).add('1').at(0x7e000).add('2').at(0x7f000).add('3'));
  configureAll(machine, 0x7d000);
  machine.write(0x7d000, 9);
  machine.write(0x7e000, 9);
  machine.write(0x7f000, 9);

  expect([machine.read(0x7d000), machine.read(0x7e000), machine.read(0x7f000)]).toEqual([0, 0, 0]);
  machine.write(0x00129, upperRomBit);
  expect([machine.read(0x7d000), machine.read(0x7e000), machine.read(0x7f000)]).toEqual([1, 0, 0]);
});

test('the ROM ignores writes', () => {
  const machine = createMachine((rom) => rom.at(0x54321).add('3'));

  machine.write(0x54321, 9);

  expect(machine.read(0x54321)).toBe(3);
});

/** Section 1.5: the base of the registers has steps of 40 (hexadecimal), and they win against the RAM. */
test('the registers answer only in their 64 nibbles', () => {
  const machine = createMachine();
  machine.configure(0x8017f);
  machine.configure(0xc0000);
  machine.configure(0x80000);

  machine.write(0x8013f, 1);
  machine.write(0x8015e, 2);
  machine.write(0x80180, 3);

  expect([0x8013f, 0x80140, 0x8017f, 0x80180].map((address) => machine.isRegisterMemory(address)))
    .toEqual([false, true, true, false]);
  machine.unconfigure(0x80140);
  expect([machine.read(0x8013f), machine.read(0x8015e), machine.read(0x80180)]).toEqual([1, 0, 3]);
});
