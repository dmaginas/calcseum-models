import { Mg880Calculator } from './calculator';
import { Mg880Game } from './game';
import type { Mg880Key } from './key';
import type { SwitchPosition } from './switch-position';
import { silence, type Tone } from './tone';

const darkDisplay = '        ';

/**
 * The MG-880 without a user interface: its switch, its calculator, and its game, which share the keys and the display. The
 * melody mode is still missing. The behaviour and its sources are in mg880-behaviour.md, see README.md.
 */
export class Mg880Simulator {
  readonly #calculator = new Mg880Calculator();
  readonly #game: Mg880Game;
  readonly #onTone: (tone: Tone) => void;
  #switchPosition: SwitchPosition = 'calculator';

  /**
   * @param nextDigit Gives the next invader of the game, 0 to 9.
   * @param highScore The high score of earlier games.
   * @param onTone A new tone starts now and replaces the one before. The engine plays nothing itself.
   */
  constructor(nextDigit: () => number, highScore = 0, onTone: (tone: Tone) => void = () => {}) {
    this.#onTone = onTone;
    this.#game = new Mg880Game(nextDigit, highScore, onTone);
  }

  get switchPosition(): SwitchPosition {
    return this.#switchPosition;
  }

  get highScore(): number {
    return this.#game.highScore;
  }

  /** The sign `GAME OVER` at the top left of the display. */
  get isGameOver(): boolean {
    return this.#game.isGameOver;
  }

  /** The sign `K`: an operation has a constant. */
  get hasConstant(): boolean {
    return this.#calculator.hasConstant;
  }

  /** The sign `M`: the memory is not 0. */
  get hasMemory(): boolean {
    return this.#calculator.hasMemory;
  }

  /** The 8 positions; a decimal point belongs to the digit before it. */
  get display(): string {
    if (this.#switchPosition === 'off') {
      return darkDisplay;
    }

    return this.#game.isOn ? this.#game.display : this.#calculator.display;
  }

  /** OFF clears everything but the high score. */
  moveSwitch(position: SwitchPosition): void {
    if (position !== this.#switchPosition) {
      this.#switchPosition = position;
      this.#clear();
    }
  }

  press(key: Mg880Key): void {
    if (this.#switchPosition === 'off') {
      return;
    }

    if (key === 'AC') {
      this.#clear();
    } else if (this.#game.isOn) {
      this.#game.press(key);
    } else if (key !== 'GAME') {
      this.#calculator.press(key);
    } else if (!this.#calculator.isError) {
      this.#calculator.press('AC'); // The memory too.
      this.#game.press(key);
    }
  }

  /** Lets the time pass, in milliseconds. Only the game needs it. */
  advance(milliseconds: number): void {
    this.#game.advance(milliseconds);
  }

  #clear(): void {
    this.#game.press('AC');
    this.#calculator.press('AC');
    this.#onTone(silence);
  }
}
