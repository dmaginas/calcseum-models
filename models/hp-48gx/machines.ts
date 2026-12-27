import { Hp48gxMachine, unitsPerSecond } from './machine';
import { OwnRom } from './own-rom';
import { Hp48gxPicture } from './picture';

/** Machines whose devices stand where the original program puts them. Machines.cs of Calcseum is the reference. */

/** The registers at 00100 and the RAM at 80000. The ROM contains a loop at 00000, the interrupt address, and 00200. */
export function createMachine(): Hp48gxMachine {
  const rom = new OwnRom().goto(0).at(OwnRom.interrupt).goto(OwnRom.interrupt).at(OwnRom.start).goto(OwnRom.start);
  const machine = new Hp48gxMachine(rom.toRom());
  machine.configure(OwnRom.registers);
  machine.configure(0xc0000);
  machine.configure(OwnRom.ram);
  return machine;
}

/** Writes a register; the offset counts from the base. */
export function writeRegister(machine: Hp48gxMachine, offset: number, ...nibbles: number[]): void {
  writeNibbles(machine, OwnRom.registers + offset, ...nibbles);
}

export function readRegister(machine: Hp48gxMachine, offset: number, nibbles = 1): number {
  let value = 0;
  for (let i = 0; i < nibbles; i++) {
    // Multiplication instead of a shift, so that 8 nibbles stay positive.
    value += machine.fetch(OwnRom.registers + offset + i) * 16 ** i;
  }

  return value;
}

export function writeNibbles(machine: Hp48gxMachine, address: number, ...nibbles: number[]): void {
  for (let i = 0; i < nibbles.length; i++) {
    machine.write(address + i, nibbles[i]!);
  }
}

/** Lets the machine run for this part of a second. */
export function run(machine: Hp48gxMachine, seconds: number): void {
  const end = machine.time + Math.trunc(seconds * unitsPerSecond);
  while (machine.time < end) {
    machine.step();
  }
}

/** The dark pixels, row by row, as [x, y] (Pictures.cs of Calcseum). */
export function findDarkPixels(picture: Hp48gxPicture): [number, number][] {
  const pixels: [number, number][] = [];
  for (let y = 0; y < Hp48gxPicture.height; y++) {
    for (let x = 0; x < Hp48gxPicture.width; x++) {
      if (picture.isDark(x, y)) {
        pixels.push([x, y]);
      }
    }
  }

  return pixels;
}

/** Sorts pixels row by row, as the C# tests do with OrderBy((Y, X)). */
export function sortPixels(pixels: [number, number][]): [number, number][] {
  return [...pixels].sort((p, q) => p[1] - q[1] || p[0] - q[0]);
}
