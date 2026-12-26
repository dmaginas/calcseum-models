import type { Hp35Key } from './key';
import { keyCodes } from './key-code';
import { Hp35Processor } from './processor';
import { allDark, formatRegisters } from './register-display';
import type { Hp35Rom } from './rom';

/** In microseconds, so 3571 instructions make a second (hp35-processor.md, Time and start). */
export const instructionTime = 280;

/**
 * While a key is held, the original program switches the display off for 3 instructions again and again. Nobody sees
 * that on the device, but a screen can show such a moment for a whole frame. The limit is our own choice.
 */
const shortestDarkInstructions = 10;

interface PressedKey {
  readonly key: Hp35Key;
  isFetched: boolean;
  isReleased: boolean;
}

/**
 * The HP-35 with its original program, without a user interface and without a clock: the caller says how much time
 * passed. It is a port of the emulator in `src/Calcseum.Hp35` of Calcseum, and both pass `cases/hp-35-rom.json`.
 */
export class Hp35Emulator {
  readonly #processor: Hp35Processor;

  /**
   * The keys that the program has not fetched yet. The original would lose a key that is pressed during a calculation;
   * that they wait is our own decision, because a click is shorter than a press on a real key.
   */
  readonly #waitingKeys: PressedKey[] = [];

  /** The key that is down for the processor. */
  #downKey: PressedKey | undefined;

  /** The program has seen that no key is down, so it can tell the next key from the last one. */
  #isReadyForKey = false;

  /** The time that is too short for an instruction. */
  #remainingTime = 0;

  #lastLitDisplay = allDark;

  /** How long the display is off, counted up to `shortestDarkInstructions`. */
  #darkInstructions = 0;

  constructor(rom: Hp35Rom) {
    this.#processor = new Hp35Processor(rom);
  }

  /** The 15 positions as in `Hp35Calculator.display`. While it is dark, all are spaces. */
  get display(): string {
    if (this.#processor.isDisplayOn) {
      return this.#readRegisters();
    }

    return this.#darkInstructions < shortestDarkInstructions ? this.#lastLitDisplay : allDark;
  }

  press(key: Hp35Key): void {
    this.#waitingKeys.push({ key, isFetched: false, isReleased: false });
  }

  /** The user let the key go. The processor hears it only after the program has fetched the key. */
  release(key: Hp35Key): void {
    for (const pressed of [...this.#waitingKeys, this.#downKey]) {
      if (pressed?.key === key) {
        pressed.isReleased = true;
      }
    }
  }

  /** @param elapsed In microseconds. */
  advance(elapsed: number): void {
    this.#remainingTime += elapsed;
    while (this.#remainingTime >= instructionTime) {
      this.#remainingTime -= instructionTime;
      this.#step();
    }
  }

  #step(): void {
    if (!this.#downKey && this.#isReadyForKey && this.#waitingKeys.length > 0) {
      this.#downKey = this.#waitingKeys.shift()!;
      this.#isReadyForKey = false;
      this.#processor.pressKey(keyCodes[this.#downKey.key]);
    }

    const wasDisplayOn = this.#processor.isDisplayOn;
    const keyboardEvent = this.#processor.step();
    this.#updateDarkTime(wasDisplayOn);

    if (keyboardEvent === 'key fetched' && this.#downKey) {
      this.#downKey.isFetched = true;
    } else if (keyboardEvent === 'no key found') {
      this.#isReadyForKey = true;
    }

    if (this.#downKey?.isFetched && this.#downKey.isReleased) {
      this.#processor.releaseKey();
      this.#downKey = undefined;
    }
  }

  #updateDarkTime(wasDisplayOn: boolean): void {
    if (this.#processor.isDisplayOn) {
      this.#darkInstructions = 0;
      return;
    }

    if (wasDisplayOn) {
      this.#lastLitDisplay = this.#readRegisters();
    }

    this.#darkInstructions = Math.min(this.#darkInstructions + 1, shortestDarkInstructions);
  }

  #readRegisters(): string {
    return formatRegisters(this.#processor.a, this.#processor.b);
  }
}
