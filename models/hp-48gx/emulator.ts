import { ClockSetting, ticksPerSecond, toTicks } from './clock-setting';
import type { Hp48gxKey } from './key';
import { KeyQueue } from './key-queue';
import { Hp48gxMachine, unitsPerSecond } from './machine';
import type { Hp48gxPicture } from './picture';
import { readPicture } from './picture-reader';
import type { Hp48gxRom } from './rom-file';

export { Hp48gxAnnunciators, Hp48gxPicture } from './picture';
export { hp48gxKeys, type Hp48gxKey } from './key';
export { Hp48gxRom, parseRomFile, type RomFileResult } from './rom-file';

const unitsPerSecondBig = BigInt(unitsPerSecond);

/**
 * The HP 48GX: runs its original program. It reads no clock and no file: the caller gives the time. Hp48gxEmulator.cs
 * of Calcseum is the reference, without cards, sound, objects, and kept state.
 */
export class Hp48gxEmulator {
  readonly #machine: Hp48gxMachine;
  readonly #keys: KeyQueue;
  readonly #clock: ClockSetting;

  /** The time that the caller let pass, in units of the machine, on the same origin as the time of the machine. */
  #targetTime = 0;

  /** The time that is too short for a unit, in ticks times units of a second. */
  #remainder = 0n;

  /** The whole seconds by which the origin of the time moved. */
  #movedSeconds = 0;

  /** Starts with an empty memory. */
  constructor(rom: Hp48gxRom) {
    this.#machine = new Hp48gxMachine(rom);
    this.#keys = new KeyQueue(this.#machine);
    this.#clock = new ClockSetting(this.#machine);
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
    while (machine.time < this.#targetTime) {
      keys.update();
      clock.update();
      machine.step();
    }

    // A number is exact only to 2^53 units, about 45 hours, so the origin moves on by whole seconds.
    const seconds = Math.floor(Math.min(machine.time, this.#targetTime) / unitsPerSecond);
    if (seconds > 0) {
      const moved = seconds * unitsPerSecond;
      machine.time -= moved;
      this.#targetTime -= moved;
      keys.moveTime(moved);
      this.#movedSeconds += seconds;
    }
  }

  readPicture(): Hp48gxPicture {
    return readPicture(this.#machine);
  }

  /** The program sleeps and looks at no key but ON: the calculator is off. */
  get isSwitchedOff(): boolean {
    return this.#machine.isSwitchedOff;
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
    return this.#movedSeconds * unitsPerSecond + this.#machine.time;
  }
}
