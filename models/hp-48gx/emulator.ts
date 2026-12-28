import type { BeeperChange } from './beeper';
import { CardSlots, formatSize, formatSizes } from './card-slots';
import { ClockSetting, ticksPerSecond, toTicks } from './clock-setting';
import type { Hp48gxKey } from './key';
import { KeyQueue } from './key-queue';
import { Hp48gxMachine, unitsPerSecond } from './machine';
import { type ObjectExchange, ObjectTransfer } from './object-transfer';
import type { Hp48gxPicture } from './picture';
import { readPicture } from './picture-reader';
import type { Hp48gxRom } from './rom-file';
import type { StateContent } from './state-frame';
import { StateError, StateReader } from './state-reader';
import { StateWriter } from './state-writer';

export type { BeeperChange } from './beeper';
export { Hp48gxAnnunciators, Hp48gxPicture } from './picture';
export { hp48gxKeys, type Hp48gxKey } from './key';
export type { ObjectExchange } from './object-transfer';
export { Hp48gxRom, parseRomFile, type RomFileResult } from './rom-file';

const unitsPerSecondBig = BigInt(unitsPerSecond);

/**
 * The HP 48GX: runs its original program. It reads no clock and no file: the caller gives the time and keeps the state.
 * Hp48gxEmulator.cs of Calcseum is the reference.
 */
export class Hp48gxEmulator {
  readonly #machine: Hp48gxMachine;
  readonly #keys: KeyQueue;
  readonly #clock: ClockSetting;
  readonly #transfer: ObjectTransfer;

  /** The time that the caller let pass, in units of the machine, on the same origin as the time of the machine. */
  #targetTime = 0;

  /** The time that is too short for a unit, in ticks times units of a second. */
  #remainder = 0n;

  /** Starts with an empty memory. */
  constructor(rom: Hp48gxRom) {
    this.#machine = new Hp48gxMachine(rom);
    this.#keys = new KeyQueue(this.#machine);
    this.#clock = new ClockSetting(this.#machine);
    this.#transfer = new ObjectTransfer(this.#machine, this.#keys, rom.revision);
  }

  /**
   * Goes on in a state that {@link save} or the C# engine gave. The result is undefined if this engine cannot read it. A
   * state of version 1, from before the cards, has empty slots.
   */
  static restore(rom: Hp48gxRom, { version, content }: StateContent): Hp48gxEmulator | undefined {
    const emulator = new Hp48gxEmulator(rom);
    const reader = new StateReader(content);
    try {
      emulator.#load(reader, version >= 2);
    } catch (error) {
      if (error instanceof StateError) {
        return undefined;
      }

      throw error;
    }

    return reader.isAtEnd ? emulator : undefined;
  }

  /**
   * The whole state as bytes, without the ROM and without held keys: the content that `state-frame.ts` surrounds with the
   * version and the hashes (hp48gx-hardware.md, 12.4).
   */
  save(): Uint8Array<ArrayBuffer> {
    const writer = new StateWriter();
    const machine = this.#machine;
    machine.save(writer);
    this.#clock.save(writer);
    writer.int64(this.#targetTime - machine.time);
    writer.int64(this.#remainder);
    machine.saveCards(writer);
    return writer.toBytes();
  }

  /** The key goes down. Presses and releases take effect in their order, as fast as the program can follow. */
  press(key: Hp48gxKey): void {
    this.#keys.press(key);
  }

  release(key: Hp48gxKey): void {
    this.#keys.release(key);
  }

  /** Lets this time pass in the calculator. */
  advance(milliseconds: number): void {
    const total = toTicks(milliseconds) * unitsPerSecondBig + this.#remainder;
    const units = total / ticksPerSecond;
    this.#remainder = total - units * ticksPerSecond;
    this.#targetTime += Number(units);

    const machine = this.#machine;
    const keys = this.#keys;
    const clock = this.#clock;
    const transfer = this.#transfer;
    while (machine.time < this.#targetTime) {
      keys.update();
      clock.update();
      transfer.update();
      machine.step();
    }

    // A number is exact only to 2^53 units, about 45 hours, so the origin moves on by whole seconds.
    const seconds = Math.floor(Math.min(machine.time, this.#targetTime) / unitsPerSecond);
    if (seconds > 0) {
      const moved = seconds * unitsPerSecond;
      machine.time -= moved;
      this.#targetTime -= moved;
      keys.moveTime(moved);
      transfer.moveTime(moved);
      machine.movedSeconds += seconds;
    }
  }

  /**
   * Puts the object of a binary or a text file on level 1 of the stack (hp48gx-objects.md, 3.7), as soon as the program
   * waits for a key at the stack, and presses ON so that the display shows it. Text is parsed by the ROM, not evaluated.
   * The exchange is done at once if it is refused. At most one waits; it is not part of the kept state.
   */
  loadObject(file: Uint8Array): ObjectExchange {
    return this.#transfer.load(file);
  }

  /** Gives the object on level 1 as a binary file, as soon as the program waits for a key at the stack. */
  saveObject(): ObjectExchange {
    return this.#transfer.save();
  }

  /** Ends an exchange that has not yet changed the memory, with a reason. A started parse of a text is finished first. */
  cancelExchange(): void {
    this.#transfer.cancel();
  }

  /**
   * The memory is between two states: a text is parsed, or the engine still presses its own keys. A state from now would
   * keep that. An exchange that only waits does not count.
   */
  get isExchanging(): boolean {
    return this.#transfer.isExchanging;
  }

  /** The time of the machine in seconds, on the same base as {@link BeeperChange.time}. It starts at 0, also after {@link restore}. */
  get time(): number {
    return this.#machine.seconds;
  }

  /**
   * The changes of the beeper since the last call, oldest first. If nobody takes them, only the newest
   * 65,536 are kept. They are not part of the state.
   */
  takeBeeperChanges(): BeeperChange[] {
    return this.#machine.beeper.take();
  }

  readPicture(): Hp48gxPicture {
    return readPicture(this.#machine);
  }

  /** The program sleeps and looks at no key but ON: the calculator is off. */
  get isSwitchedOff(): boolean {
    return this.#machine.isSwitchedOff;
  }

  /** The sizes in bytes of the cards that the slot 1 or 2 takes, the smallest first (hp48gx-hardware.md, 1.1). */
  static cardSizes(slot: number): readonly number[] {
    return CardSlots.sizes(slot);
  }

  /**
   * Undefined if a card of this size in bytes can go into slot 1 or 2 now, otherwise the reason, in the order of
   * {@link insertCard}: the calculator is on, the slot holds a card, or the slot does not take the size, and then the
   * reason names the allowed sizes. A caller can check a file this way before it reads it.
   */
  checkCardSize(slot: number, size: number): string | undefined {
    const sizes = CardSlots.sizes(slot);
    if (!this.isSwitchedOff) {
      return `Switch the HP 48GX off before you insert a card into slot ${slot}.`;
    }

    if (this.hasCard(slot)) {
      return `Slot ${slot} already holds a card. Remove it first.`;
    }

    return sizes.includes(size)
      ? undefined
      : `Slot ${slot} takes cards of ${formatSizes(sizes)}, not of ${formatSize(size)}.`;
  }

  /**
   * Puts a card into slot 1 or 2. The content is bytes with the lower nibble first, as in a card file, or undefined for a
   * new card of zeros. The result is undefined, or the reason why nothing changed. The program sees the card when it next
   * looks (hp48gx-hardware.md, 2.4).
   * @param size The size of the card in bytes; if there is a content, its length.
   */
  insertCard(slot: number, content: Uint8Array | undefined, size: number): string | undefined {
    const reason = this.checkCardSize(slot, size);
    if (reason !== undefined) {
      return reason;
    }

    if (content && content.length !== size) {
      throw new RangeError('The content must have the given size.');
    }

    this.#machine.cards.insert(slot, content ? new Uint8Array(content) : new Uint8Array(size));
    this.#machine.updateCards();
    return undefined;
  }

  /** Takes the card out of slot 1 or 2; its content is gone. The result is undefined, or the reason why nothing changed. */
  removeCard(slot: number): string | undefined {
    const isEmpty = !this.hasCard(slot);
    if (!this.isSwitchedOff) {
      return `Switch the HP 48GX off before you remove the card from slot ${slot}.`;
    }

    if (isEmpty) {
      return `Slot ${slot} holds no card.`;
    }

    this.#machine.cards.remove(slot);
    this.#machine.updateCards();
    return undefined;
  }

  /** A copy of the card in slot 1 or 2, as bytes with the lower nibble first, or undefined if the slot is empty. */
  readCard(slot: number): Uint8Array<ArrayBuffer> | undefined {
    return this.#machine.cards.get(slot)?.slice();
  }

  hasCard(slot: number): boolean {
    return this.#machine.cards.get(slot) !== undefined;
  }

  /** The program sleeps, and no press or release waits for it: it has done its work. */
  get isIdle(): boolean {
    return this.#machine.processor.isAsleep && !this.#keys.isWaiting;
  }

  /** Sets the clock of the calculator to the local time of this date, as soon as its program sleeps. */
  setClock(local: Date): void {
    this.#clock.set(local);
  }

  /** Adds time to the clock that the calculator missed. It can be negative. */
  addTime(milliseconds: number): void {
    this.#clock.add(milliseconds);
  }

  /** The machine, for the tests that read its memory. */
  get machine(): Hp48gxMachine {
    return this.#machine;
  }

  /** The time since the start in units of the machine, for the tests. It is exact for about 45 hours. */
  get elapsedUnits(): number {
    return this.#machine.movedSeconds * unitsPerSecond + this.#machine.time;
  }

  #load(reader: StateReader, hasCards: boolean): void {
    const machine = this.#machine;
    machine.load(reader);
    this.#clock.load(reader);
    this.#targetTime = Number(reader.int64());
    this.#remainder = reader.int64();
    if (hasCards) {
      machine.loadCards(reader);
    }

    // If a key was down, the program has to see that it is not any more, before the next one goes down.
    this.#keys.waitAfterRelease();
  }
}
