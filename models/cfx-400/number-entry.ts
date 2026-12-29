import { Cfx400Number, shownDigits } from './cfx400-number';

/**
 * A number that the user is typing: up to 8 digits with a point, and after EXP an exponent of 2 digits
 * (cfx400-behaviour.md, Entry and clearing). The zero before the point is one of the 8 digits.
 */
export class NumberEntry {
  #integer = '';
  #decimals: string | undefined;
  #isNegative = false;
  #exponent: number | undefined;
  #isExponentNegative = false;

  /** EXP without a typed number takes 1 (own choice, as on other Casio calculators). */
  static startWithExponent(): NumberEntry {
    const entry = new NumberEntry();
    entry.#integer = '1';
    entry.startExponent();
    return entry;
  }

  /** The digits as typed, with the zeros at their end, and the exponent: `0.50`, or `10.` and `-05`. */
  get text(): { digits: string; exponent: string } {
    const digits = `${this.#isNegative ? '-' : ''}${this.#integer || '0'}.${this.#decimals ?? ''}`;
    const exponent = this.#exponent === undefined
      ? ''
      : (this.#isExponentNegative ? '-' : '') + String(this.#exponent).padStart(2, '0');
    return { digits, exponent };
  }

  /** @throws OverflowError The number is 10^100 or larger. */
  get value(): Cfx400Number {
    const decimals = this.#decimals ?? '';
    const digits = BigInt(`${this.#integer}${decimals}0`);
    const exponent = (this.#isExponentNegative ? -1 : 1) * (this.#exponent ?? 0) - decimals.length - 1;
    return Cfx400Number.round(this.#isNegative ? -digits : digits, 1n, exponent);
  }

  /** Digits beyond 8 do nothing. In the exponent, a third digit pushes out the first (decided 2026-12-28). */
  appendDigit(digit: number): void {
    if (this.#exponent !== undefined) {
      this.#exponent = (this.#exponent * 10 + digit) % 100;
    } else if (Math.max(this.#integer.length, 1) + (this.#decimals?.length ?? 0) < shownDigits) {
      if (this.#decimals !== undefined) {
        this.#decimals += digit;
      } else if (this.#integer !== '' || digit !== 0) {
        this.#integer += digit;
      }
    }
  }

  /** A second point does nothing, and so does a point in the exponent. */
  appendPoint(): void {
    if (this.#exponent === undefined) {
      this.#decimals ??= '';
    }
  }

  /** A second EXP does nothing. */
  startExponent(): void {
    this.#exponent ??= 0;
  }

  /** After EXP, +/− changes the sign of the exponent. */
  changeSign(): void {
    if (this.#exponent !== undefined) {
      this.#isExponentNegative = !this.#isExponentNegative;
    } else {
      this.#isNegative = !this.#isNegative;
    }
  }
}
