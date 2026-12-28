import type { CardSlots } from './card-slots';
import { MemoryController } from './controller';
import { packNibbles, unpackNibbles } from './nibbles';
import type { HardwareRegisters } from './registers';
import type { StateReader } from './state-reader';
import type { StateWriter } from './state-writer';

const ramSize = 1 << 18;
const lowerRomHalf = 0x7ffff;
const pageBits = 12;

/** A bank of port 2 has 128 KB (hp48gx-hardware.md, 1.3). */
const bankBits = 18;

/** Bit 6 of the address in the latch: port 2 is on. */
const bankEnable = 0x20;

/**
 * Which device answers at an address: ROM, RAM, hardware registers, a card, or an empty port (hp48gx-hardware.md,
 * section 1). MemoryMap.cs of Calcseum is the reference.
 */
export class MemoryMap {
  readonly #rom: Uint8Array;
  readonly #registers: HardwareRegisters;
  readonly #cards: CardSlots;

  /**
   * The latch of the bank switcher: bits 6 to 1 of the address of the last data read in its window, so bank 0 to 31 of
   * port 2 and BEN (hp48gx-hardware.md, 1.3). It is 0 after the start.
   */
  latch = 0;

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

  constructor(rom: Uint8Array, registers: HardwareRegisters, cards: CardSlots) {
    this.#rom = rom;
    this.#registers = registers;
    this.#cards = cards;
  }

  isRegister(address: number): boolean {
    return this.#registerController.isSelected(address);
  }

  /**
   * A read of the program through a pointer. In the window of the bank switcher it moves the latch; a fetch of code or of
   * the display does not.
   */
  readData(address: number): number {
    if (this.#pages[address >> pageBits] === this.#bankSwitcherController && !this.isRegister(address)) {
      this.latch = (address >> 1) & 0x3f;
    }

    return this.read(address);
  }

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

    if (controller === this.#port1Controller) {
      return this.#cards.read(1, address);
    }

    // The bank switcher, and port 2 while it is off, read as 0.
    return controller === this.#port2Controller && this.#isBankEnabled ? this.#cards.read(2, this.#findInBank(address)) : 0;
  }

  write(address: number, nibble: number): void {
    if (this.#registerController.isSelected(address)) {
      this.#registers.write(address & 0x3f, nibble & 0xf);
      return;
    }

    const controller = this.#pages[address >> pageBits];
    if (controller === this.#ramController) {
      this.ram[address & (ramSize - 1)] = nibble & 0xf;
    } else if (controller === this.#port1Controller) {
      this.#cards.write(1, address, nibble);
    } else if (controller === this.#port2Controller && !this.#registers.isUpperRomVisible && this.#isBankEnabled) {
      this.#cards.write(2, this.#findInBank(address), nibble);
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

  get #isBankEnabled(): boolean {
    return (this.latch & bankEnable) !== 0;
  }

  /** The nibble of the card in slot 2 that the address means in the bank of the latch. */
  #findInBank(address: number): number {
    return ((this.latch & 0x1f) << bankBits) | (address & ((1 << bankBits) - 1));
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
