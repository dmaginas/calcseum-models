import { format, type Mg880Number, positions, zero } from './number';

/** A number that the user is typing. It is never negative and keeps the zeros at its end. */
export class NumberEntry {
  #value = zero;
  #hasPoint = false;

  get value(): Mg880Number {
    return this.#value;
  }

  appendDigit(digit: number): void {
    if (!this.#isFull) {
      const { units, places } = this.#value;
      this.#value = { units: units * 10n + BigInt(digit), places: this.#hasPoint ? places + 1 : 0 };
    }
  }

  appendPoint(): void {
    this.#hasPoint = true;
  }

  get #isFull(): boolean {
    return format(this.#value).length > positions; // The point takes no position.
  }
}
