import { signOf } from './big-integer';
import { Rational } from './rational';
import { Ti30xNumber } from './ti30x-number';
import { Ti30xResult } from './ti30x-result';

/** The unit of angles of the MODE menu, in which angles go in and come out (p. 23). */
export type AngleUnit = 'Degree' | 'Radian' | 'Gradian';

/**
 * The notation of the MODE menu. Scientific has one digit before the point and a power of ten, Engineering one to three
 * digits before the point and an exponent that is a multiple of 3.
 */
export type Notation = 'Normal' | 'Scientific' | 'Engineering';

/** At most 10 digits are shown (section Digits). */
const shown = 10;

/** The form in which a decimal result is shown (sections Modes and Own choices of story 11). */
export class NumberFormat {
  /** NORMAL and FLOAT. */
  static readonly default = new NumberFormat('Normal', null);

  readonly notation: Notation;

  /** The digits after the point with FIX, 0 to 9; null for FLOAT. */
  readonly decimals: number | null;

  constructor(notation: Notation, decimals: number | null) {
    this.notation = notation;
    this.decimals = decimals;
  }

  with({ notation = this.notation, decimals = this.decimals }: Partial<Pick<NumberFormat, 'notation' | 'decimals'>>): NumberFormat {
    return new NumberFormat(notation, decimals);
  }

  equals(other: NumberFormat): boolean {
    return this.notation === other.notation && this.decimals === other.decimals;
  }

  /** @param number The value of the result with its 13 digits. */
  format(number: Rational): string {
    if (this.notation !== 'Normal') {
      return this.#formatWithExponent(number, this.notation === 'Engineering' ? 3 : 1);
    }

    if (this.decimals === null) {
      return Ti30xResult.formatDecimal(number);
    }

    // A value too large for 10 digits gets an exponent; a small one stays in normal notation (own choice).
    const rounded = this.#round(number);
    return rounded.firstExponent < shown ? this.#write(rounded) : this.#formatWithExponent(number, 1);
  }

  /** @param step The exponent is a multiple of it, and up to so many digits stand before the point. */
  #formatWithExponent(number: Rational, step: number): string {
    let exponent = Math.floor((number.isZero ? 0 : number.magnitude()) / step) * step;
    let mantissa = this.#round(number.divide(Rational.powerOfTen(exponent)));
    if (mantissa.firstExponent >= step) {
      // Rounding gave 10 or 1000: the exponent grows.
      exponent += step;
      mantissa = this.#round(Rational.fromInteger(signOf(mantissa.mantissa)));
    }

    return `${this.#write(mantissa)}E${exponent}`;
  }

  /** Rounded to 10 digits, or with FIX to its decimals as far as 10 digits have room for them. */
  #round(number: Rational): Ti30xNumber {
    return this.decimals === null
      ? Ti30xNumber.roundTo(number, shown)
      : Ti30xNumber.roundToPlaces(number, this.#places(number.isZero ? 0 : number.magnitude()));
  }

  /** With FIX, zeros fill the decimals. Rounding can add a digit before the point, and so take a decimal. */
  #write(number: Ti30xNumber): string {
    const text = Ti30xResult.formatFixed(number);
    const places = this.decimals === null ? 0 : this.#places(number.firstExponent);
    if (places === 0) {
      return text;
    }

    const point = text.indexOf('.');
    return point < 0 ? `${text}.${'0'.repeat(places)}` : text.padEnd(point + 1 + places, '0');
  }

  /**
   * The decimals of FIX that fit beside the digits before the point; the 0 of a number below 1 counts.
   * @param firstExponent The power of ten of the first digit.
   */
  #places(firstExponent: number): number {
    return Math.min(Math.max(shown - 1 - Math.max(firstExponent, 0), 0), this.decimals ?? 0);
  }
}
