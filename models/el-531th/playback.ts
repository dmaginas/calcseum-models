import type { Calculation } from './calculation';
import { maxEquationLength } from './equation';

/** The stored equations with their = or % and their answers. If they get too long, the oldest ones go. */
export class Playback {
  readonly #stored: Calculation[] = [];

  /** The place of the equation in the display; behind the last one while the user enters a new one. */
  #place = 0;

  get hasEarlier(): boolean {
    return this.#place > 0;
  }

  get hasLater(): boolean {
    return this.#place < this.#stored.length - 1;
  }

  clear(): void {
    this.#stored.length = 0;
    this.#place = 0;
  }

  store(calculation: Calculation): void {
    this.#stored.push(calculation);
    while (this.#stored.reduce((sum, stored) => sum + stored.equation.length + stored.ending.length, 0) > maxEquationLength) {
      this.#stored.shift();
    }

    this.#place = this.#stored.length - 1;
  }

  /** The user enters an equation, so the display shows none of the stored ones. */
  leave(): void {
    this.#place = this.#stored.length;
  }

  showOldest(): Calculation | null {
    return this.#show(0);
  }

  showEarlier(): Calculation | null {
    return this.#show(this.#place - 1);
  }

  /** During an entry there is no later one; then it is the newest. */
  showLater(): Calculation | null {
    return this.#show(this.#place === this.#stored.length ? this.#place - 1 : this.#place + 1);
  }

  #show(place: number): Calculation | null {
    if (place < 0 || place >= this.#stored.length) {
      return null;
    }

    this.#place = place;
    return this.#stored[place]!;
  }
}
