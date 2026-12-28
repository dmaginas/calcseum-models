import { MemoryController } from './controller';
import { packNibbles, unpackNibbles } from './nibbles';
import type { HardwareRegisters } from './registers';
import type { StateReader } from './state-reader';
import type { StateWriter } from './state-writer';

const ramSize = 1 << 18;
const lowerRomHalf = 0x7ffff;
const pageBits = 12;

/**
 * Which device answers at an address: ROM, RAM, hardware registers, or an empty port (hp48gx-hardware.md, section 1).
 * MemoryMap.cs of Calcseum is the reference. Both slots are empty here: the ports read 0, and with DA19 = 1 the ROM
 * answers in the window of port 2 (12.2).
 */
export class MemoryMap {
  readonly #rom: Uint8Array;
  readonly #registers: HardwareRegisters;

  /** The nibbles of the RAM, wherever the program has put it. */
  readonly ram = new Uint8Array(ramSize);

  readonly #registerController = new MemoryController(0x19, 0x19, 0xfffc0);
  readonly #ramController = new MemoryController(0x03, 0xf4);
  readonly #bankSwitcherController = new MemoryController(0x05, 0xf6);
  readonly #port1Controller = new MemoryController(0x07, 0xf8);
  readonly #port2Controller = new MemoryController(0x01, 0xf2);

  readonly #chain = [
    this.#registerController, this.#ramController, this.#bankSwitcherController, this.#port1Controller,
    this.#port2Controller,
  ];

  /** The controllers with windows of whole pages, the highest priority first. */
  readonly #priorities = [this.#ramController, this.#port1Controller, this.#bankSwitcherController, this.#port2Controller];

  /** The controller that is selected in each page of 1000 nibbles, undefined for the ROM. */
  readonly #pages = new Array<MemoryController | undefined>(0x100000 >> pageBits).fill(undefined);

  constructor(rom: Uint8Array, registers: HardwareRegisters) {
    this.#rom = rom;
    this.#registers = registers;
  }

  isRegister(address: number): boolean {
    return this.#registerController.isSelected(address);
  }

  /**
   * Fetches and data reads alike. The latch of the bank switcher, which `MemoryMap.ReadData` of C# sets on a data read
   * in its window, is left out with the cards; story 10 needs it back, with a `readData` for the reads of the program.
   */
  read(address: number): number {
    if (this.#registerController.isSelected(address)) {
      return this.#registers.read(address & 0x3f);
    }

    const controller = this.#pages[address >> pageBits];
    if (controller === this.#ramController) {
      return this.ram[address & (ramSize - 1)]!;
    }

    // With DA19 = 1 the pin of port 2 carries the address line of the ROM.
    const isUpperRomVisible = this.#registers.isUpperRomVisible;
    if (controller === undefined || (controller === this.#port2Controller && isUpperRomVisible)) {
      return this.#rom[isUpperRomVisible ? address : address & lowerRomHalf]!;
    }

    // The bank switcher and the empty ports.
    return 0;
  }

  write(address: number, nibble: number): void {
    if (this.#registerController.isSelected(address)) {
      this.#registers.write(address & 0x3f, nibble & 0xf);
      return;
    }

    if (this.#pages[address >> pageBits] === this.#ramController) {
      this.ram[address & (ramSize - 1)] = nibble & 0xf;
    }
  }

  configure(value: number): void {
    this.#findUnconfigured()?.configure(value);
    this.#selectPages();
  }

  unconfigure(address: number): void {
    const controller = this.isRegister(address) ? this.#registerController : this.#pages[address >> pageBits];
    controller?.unconfigure();
    this.#selectPages();
  }

  identify(): number {
    return this.#findUnconfigured()?.identity ?? 0;
  }

  /** The bus command RESET. The registers and the RAM keep their contents. */
  reset(): void {
    for (const controller of this.#chain) {
      controller.unconfigure();
    }

    this.#selectPages();
  }

  save(writer: StateWriter): void {
    for (const controller of this.#chain) {
      controller.save(writer);
    }

    writer.bytes(packNibbles(this.ram));
  }

  load(reader: StateReader): void {
    for (const controller of this.#chain) {
      controller.load(reader);
    }

    unpackNibbles(reader.bytes(ramSize / 2), this.ram);
    this.#selectPages();
  }

  #findUnconfigured(): MemoryController | undefined {
    return this.#chain.find((controller) => !controller.isConfigured);
  }

  #selectPages(): void {
    for (let page = 0; page < this.#pages.length; page++) {
      const address = page << pageBits;
      this.#pages[page] = this.#priorities.find((controller) => controller.isSelected(address));
    }
  }
}
