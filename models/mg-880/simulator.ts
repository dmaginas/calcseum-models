import { silence, type Tone } from '../../shared/sound/tone';
import { Mg880Calculator } from './calculator';
import { Mg880Game } from './game';
import type { Mg880Key } from './key';
import { Mg880Melody } from './melody';
import type { SwitchPosition } from './switch-position';

const darkDisplay = '        ';
const songDisplay = '       ≡';

/**
 * The MG-880 without a user interface: its switch, its calculator, its game, and its melody mode, which share the keys, the
 * display, and the sound. The behaviour and its sources are in mg880-behaviour.md, see README.md.
 */
export class Mg880Simulator {
  readonly #calculator = new Mg880Calculator();
  readonly #game: Mg880Game;
  readonly #melody: Mg880Melody;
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
    this.#melody = new Mg880Melody(onTone);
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

  /** The rest of the note that the song plays now, for a listener who begins to hear it meanwhile. */
  get songTone(): Tone {
    return this.#melody.songTone;
  }

  /** The 8 positions; a decimal point belongs to the digit before it. The song shows only `≡`, three bars. */
  get display(): string {
    if (this.#switchPosition === 'off') {
      return darkDisplay;
    }

    if (this.#melody.isSongPlaying) {
      return songDisplay;
    }

    return this.#game.isOn ? this.#game.display : this.#calculator.display;
  }

  /** Between melody and CAL, the calculation and the memory stay. OFF clears everything but the high score. */
  moveSwitch(position: SwitchPosition): void {
    if (position === this.#switchPosition) {
      return;
    }

    this.#switchPosition = position;
    this.#melody.stop();
    this.#game.press('AC');
    if (position === 'off') {
      this.#calculator.press('AC');
    }
  }

  press(key: Mg880Key): void {
    if (this.#switchPosition === 'calculator') {
      this.#pressInCalculatorMode(key);
    } else if (this.#melody.isSongPlaying) {
      this.#pressDuringSong(key);
    } else if (this.#switchPosition === 'melody') {
      this.#pressInMelodyMode(key);
    }
  }

  /** The key goes up. Only a note of the melody mode ends with it. */
  release(key: Mg880Key): void {
    this.#melody.releaseKey(key);
  }

  /** Lets the time pass, in milliseconds. Only the game and the song need it. */
  advance(milliseconds: number): void {
    this.#game.advance(milliseconds);
    this.#melody.advance(milliseconds);
  }

  #pressInCalculatorMode(key: Mg880Key): void {
    if (key === 'AC') {
      this.#game.press(key);
      this.#calculator.press(key);
      this.#onTone(silence);
    } else if (this.#game.isOn) {
      this.#game.press(key);
    } else if (key !== 'GAME') {
      this.#calculator.press(key);
    } else if (!this.#calculator.isError) {
      this.#calculator.press('AC'); // The memory too.
      this.#game.press(key);
    }
  }

  #pressInMelodyMode(key: Mg880Key): void {
    if (key !== 'GAME') {
      this.#melody.pressKey(key);
      this.#calculator.press(key);
    } else if (!this.#calculator.isError) {
      this.#calculator.clearCalculation(); // The memory stays.
      this.#melody.startSong();
    }
  }

  #pressDuringSong(key: Mg880Key): void {
    if (Mg880Melody.isNoteKey(key)) {
      this.#pressInMelodyMode(key);
    } else if (key === 'GAME' || key === 'AC') {
      this.#melody.stop();
      if (key === 'AC') {
        this.#calculator.press(key);
      }
    }
  }
}
