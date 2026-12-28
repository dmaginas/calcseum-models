import { expect } from 'vitest';
import type { Tone } from '../../shared/sound/tone';
import { createDigitQueue } from './digits';
import type { Mg880Key } from './key';
import { Mg880Simulator } from './simulator';

/** A helper for the tests: plays the game with a time and invaders that the test chooses. */
export class Player {
  readonly game: Mg880Simulator;

  /** The invaders that came without the UFOs, in all rounds. */
  digitCount = 0;

  #tones: Tone[] = [];

  /** @param digits The invaders without the UFOs; after them come zeros. Spaces do not count. */
  constructor(digits = '', highScore = 0) {
    const nextDigit = createDigitQueue(digits.replaceAll(' ', ''));
    this.game = new Mg880Simulator(
      () => {
        this.digitCount++;
        return nextDigit();
      },
      highScore,
      (tone) => this.#tones.push(tone),
    );
  }

  /** GAME, the high score, and `16-30`; then the first invader is there. */
  static inRound1(digits = '', highScore = 0): Player {
    const player = new Player(digits, highScore);
    player.startGame();
    return player;
  }

  get display(): string {
    return this.game.display;
  }

  /** The tones since the last call, in the form of `describeTone`. */
  takeTones(): string[] {
    return this.#tones.splice(0).map(describeTone);
  }

  startGame(): void {
    this.press('GAME');
    this.wait(4);
  }

  press(...keys: Mg880Key[]): void {
    keys.forEach((key) => this.game.press(key));
  }

  /** Whole milliseconds, so that the rounding of the seconds does not matter. */
  wait(seconds: number): void {
    this.game.advance(Math.round(seconds * 1000));
  }

  aim(sight: string): void {
    for (let i = 0; i < 11 && this.display[0] !== sight; i++) {
      this.press('.');
    }

    expect(this.display[0]).toBe(sight);
  }

  /** Waits until the left one of the equal invaders is at a place, counted from the right from 1, and hits it. */
  hitAt(invader: string, place: number): void {
    this.waitFor(invader, place);
    this.aim(invader);
    this.press('+');
    this.waitUntilLit();
  }

  waitFor(invader: string, place: number): void {
    this.waitUntil(() => this.display[0] !== ' ' && this.display.indexOf(invader, 2) === 8 - place);
  }

  waitUntilLit(): void {
    this.waitUntil(() => this.display.trim() !== '');
  }

  waitUntil(condition: () => boolean): void {
    for (let i = 0; i < 6000 && !condition(); i++) {
      this.wait(0.01);
    }

    if (!condition()) {
      throw new Error(`This did not come within a minute. The display shows '${this.display}'.`);
    }
  }

  /** Fires without a pause, then waits until the dark time of the last shot is over. */
  fire(shots: number): void {
    for (let i = 0; i < shots; i++) {
      this.press('+');
    }

    this.waitUntilLit();
  }

  /** Clears a round of zeros: each is hit when it is alone, for 60 points in stage 1 and 100 in stage 2. */
  clearRoundOfZeros(): void {
    const place = this.display.endsWith(' ') ? 2 : 1;
    for (let i = 0; i < 16; i++) {
      this.hitAt('0', place);
    }
  }

  clearRounds(rounds: number): void {
    for (let i = 0; i < rounds; i++) {
      this.clearRoundOfZeros();
      this.wait(2);
    }
  }

  /** The display shows the score only between the rounds, so the player loses a life for it. */
  findScore(): number {
    this.waitUntil(() => this.display.startsWith('  ') && this.display[2] !== ' ');
    return Number(this.display);
  }

  expectDarkFor(seconds: number, after: string): void {
    expect(this.display).toBe('        ');
    this.wait(seconds - 0.001);
    expect(this.display).toBe('        ');
    this.wait(0.001);
    expect(this.display).toBe(after);
  }
}

/**
 * The parts of a tone with frequency, volume, and length: `495 100% 0.03s`. A sweep has two frequencies, a gap has none, and
 * an open part has no length. No parts are `silence`.
 */
export function describeTone(tone: Tone): string {
  return tone.map(({ startFrequency, endFrequency, volume, seconds }) => {
    const frequency = startFrequency === endFrequency ? startFrequency : `${startFrequency}-${endFrequency}`;
    const sound = volume === 0 ? 'gap' : `${frequency} ${Math.round(volume * 100)}%`;
    return seconds === undefined ? `${sound} open` : `${sound} ${seconds}s`;
  }).join(', ') || 'silence';
}
