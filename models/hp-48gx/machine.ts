import { type SaturnBus, SaturnLines, SaturnProcessor } from '../../shared/saturn/index.ts';
import { Beeper } from './beeper';
import { CardSlots } from './card-slots';
import { keyLines, KeyMatrix } from './key-matrix';
import { MemoryMap } from './memory-map';
import { loadProcessor, saveProcessor } from './processor-state';
import { HardwareRegisters } from './registers';
import type { Hp48gxRom } from './rom-file';
import type { StateReader } from './state-reader';
import type { StateWriter } from './state-writer';

/**
 * The processor makes 7,083,000 quarter cycles a second while the display is on, and 7,868,000 while it is off
 * (hp48gx-processor.md, Cycles). In this unit both take a whole number.
 */
export const unitsPerSecond = 7_083 * 7_868 * 1000;

const unitsWithDisplay = 7_868;
const unitsWithoutDisplay = 7_083;

/** A read of the first nibble of TIMER2 takes more quarter cycles (hp48gx-processor.md, Memory on the GX). */
const slowOffset = 0x38;
const slowReadTime = 5;

const stepsPerSecond = HardwareRegisters.stepsPerSecond;

/**
 * Everything around the processor: memory, registers, timers, and keys. The time is counted in units that fit both
 * speeds. Hp48gxMachine.cs of Calcseum is the reference.
 */
export class Hp48gxMachine implements SaturnBus {
  readonly registers = new HardwareRegisters();

  readonly keys = new KeyMatrix();

  readonly beeper = new Beeper();

  /** The two slots. After a change, {@link updateCards} tells the card detection. */
  readonly cards = new CardSlots();

  readonly processor: SaturnProcessor;

  readonly #memory: MemoryMap;

  /** The part of the next step of the timers that has passed, in 1/8192 of a unit. */
  #partOfStep = 0;

  #hasMovedData = false;

  /** The quarter cycles that the devices add to the instruction. */
  #extraTime = 0;

  /** The time in units. The emulator moves its origin back by whole seconds, so that it stays exact. */
  time = 0;

  /** The whole seconds by which the emulator moved the origin of the time. */
  movedSeconds = 0;

  constructor(rom: Hp48gxRom) {
    this.#memory = new MemoryMap(rom.nibbles, this.registers, this.cards);
    this.processor = new SaturnProcessor(this);
    this.processor.reset();
    this.beeper.start(this.processor.out);
  }

  /** The time since the start in seconds, wherever the origin is. */
  get seconds(): number {
    return this.movedSeconds + this.time / unitsPerSecond;
  }

  /** The latch of the bank switcher, bits 6 to 1 of the address (hp48gx-hardware.md, 1.3). */
  get bankLatch(): number {
    return this.#memory.latch;
  }

  /** The nibbles of the RAM, wherever the program has put it. */
  get ram(): Uint8Array {
    return this.#memory.ram;
  }

  /** The program sleeps and looks at no key but ON (hp48gx-hardware.md, 5.3, off). */
  get isSwitchedOff(): boolean {
    const processor = this.processor;
    return processor.isAsleep && processor.out === 0 && !processor.areKeyInterruptsOn;
  }

  get lines(): number {
    const registers = this.registers;
    const isAsleep = this.processor.isAsleep;
    return (registers.isNintActive ? SaturnLines.Nint : SaturnLines.None)
      | (registers.isNint2Active(isAsleep) ? SaturnLines.Nint2 : SaturnLines.None)
      | (isAsleep && registers.isWakeActive ? SaturnLines.Wake : SaturnLines.None);
  }

  /** Executes one instruction. While the processor sleeps, the time goes on to the next step of the timers. */
  step(): void {
    const processor = this.processor;
    const registers = this.registers;
    const wasAsleep = processor.isAsleep;
    if (wasAsleep) {
      registers.markWake();
    }

    registers.isKeyDown = (this.keys.read(processor.out) & keyLines) !== 0;
    this.#hasMovedData = false;
    this.#extraTime = 0;
    const unitsPerCycle = registers.isDisplayOn ? unitsWithDisplay : unitsWithoutDisplay;
    const before = processor.time;
    processor.step();
    if (this.#hasMovedData) {
      registers.finishTransfer();
    }

    this.#wait(wasAsleep && processor.isAsleep
      ? this.#unitsToNextStep()
      : (processor.time - before + this.#extraTime) * unitsPerCycle);
  }

  /** Reads a nibble for the display or for the code of an instruction, without an effect on the CRC. */
  fetch(address: number): number {
    return this.#memory.read(address);
  }

  read(address: number): number {
    this.#hasMovedData = true;
    const nibble = this.#memory.readData(address);
    if (!this.#memory.isRegister(address)) {
      this.registers.addToCrc(nibble);
    } else if ((address & 0x3f) === slowOffset) {
      this.#extraTime += slowReadTime;
    }

    return nibble;
  }

  write(address: number, nibble: number): void {
    this.#hasMovedData = true;
    this.#memory.write(address, nibble);
  }

  configure(address: number): void {
    this.#memory.configure(address);
  }

  unconfigure(address: number): void {
    this.#memory.unconfigure(address);
  }

  identify(): number {
    return this.#memory.identify();
  }

  reset(): void {
    this.#memory.reset();
  }

  /** No device of the HP 48GX answers SREQ?. The program reads the registers 118 and 119 instead. */
  requestService(): number {
    return 0;
  }

  readInput(output: number): number {
    return this.keys.read(output);
  }

  /** The processor keeps OUT and gives it to `readInput`. Only the beeper is noted, with the time at the start of the instruction. */
  setOutput(output: number): void {
    this.beeper.update(output, this.seconds);
  }

  isRegisterMemory(address: number): boolean {
    return this.#memory.isRegister(address);
  }

  save(writer: StateWriter): void {
    saveProcessor(this.processor, writer);
    this.registers.save(writer);
    this.#memory.save(writer);
    writer.int64(this.#partOfStep);
  }

  load(reader: StateReader): void {
    loadProcessor(this.processor, reader);
    this.registers.load(reader);
    this.#memory.load(reader);
    this.#partOfStep = Number(reader.int64());
    this.beeper.start(this.processor.out);
  }

  /** The slots changed: the card detection sees it when it next runs. */
  updateCards(): void {
    this.registers.cards = this.cards.status;
  }

  /** The part of the state that came with the cards (hp48gx-hardware.md, 12.4): the latch, the seen card bits, and the slots. */
  saveCards(writer: StateWriter): void {
    writer.byte(this.#memory.latch);
    writer.byte(this.registers.seenCards);
    this.cards.save(writer);
  }

  loadCards(reader: StateReader): void {
    this.#memory.latch = reader.byte() & 0x3f;
    this.registers.seenCards = reader.byte() & 0xf;
    this.cards.load(reader);
    this.updateCards();
  }

  #unitsToNextStep(): number {
    const missing = unitsPerSecond - this.#partOfStep;
    return Math.floor((missing + stepsPerSecond - 1) / stepsPerSecond);
  }

  #wait(units: number): void {
    this.time += units;
    // Below 2 × unitsPerSecond × 8192, about 9.1E14, so exact.
    const part = this.#partOfStep + units * stepsPerSecond;
    const steps = Math.floor(part / unitsPerSecond);
    this.#partOfStep = part - steps * unitsPerSecond;
    this.registers.countDown(steps);
  }
}
