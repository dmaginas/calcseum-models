import { DivideByZeroError, OverflowError } from './arithmetic-error';

/** The digits inside (decided 2026-12-28). */
export const innerDigits = 12;

/** The digits of the display. */
export const shownDigits = 8;

export const maxExponent = 99;

/** 10 to a power from 0 on. */
export const powerOfTen = (power: number): bigint => 10n ** BigInt(power);

export const abs = (value: bigint): bigint => (value < 0n ? -value : value);

/** The digits of a number without its sign; 1 for 0. */
export const countDigits = (value: bigint): number => abs(value).toString().length;

/** value × 10^power, cut towards zero. */
export const shift = (value: bigint, power: number): bigint =>
  power >= 0 ? value * powerOfTen(power) : value / powerOfTen(-power);

/**
 * An exact decimal number with at most 12 significant digits: `mantissa` × 10^`exponent`. The mantissa has no zeros at its
 * end, so that each value has one form. Its size is 0, or from 10^-99 up to below 10^100.
 */
export class Cfx400Number {
  static readonly zero = new Cfx400Number(0n, 0);
  static readonly one = new Cfx400Number(1n, 0);

  /** The signed digits, without zeros at the end. */
  readonly mantissa: bigint;

  /** The power of ten of the last digit of `mantissa`. */
  readonly exponent: number;

  private constructor(mantissa: bigint, exponent: number) {
    this.mantissa = mantissa;
    this.exponent = exponent;
  }

  get isZero(): boolean {
    return this.mantissa === 0n;
  }

  get isNegative(): boolean {
    return this.mantissa < 0n;
  }

  /** The power of ten of the first digit: 0 for 5, 2 for 123, −3 for 0.001. */
  get magnitude(): number {
    return this.isZero ? 0 : countDigits(this.mantissa) - 1 + this.exponent;
  }

  /**
   * Rounds numerator ÷ denominator × 10^power to 12 digits, a tie away from zero (decided 2026-12-28). A size from 10^100
   * on is an error; one below 10^-99 becomes 0.
   * @throws OverflowError, DivideByZeroError
   */
  static round(numerator: bigint, denominator = 1n, power = 0): Cfx400Number {
    if (denominator === 0n) {
      throw new DivideByZeroError();
    }

    if (numerator === 0n) {
      return Cfx400Number.zero;
    }

    const isNegative = numerator < 0n !== denominator < 0n;
    numerator = abs(numerator);
    denominator = abs(denominator);

    // The quotient gets 13 digits: 12 and the one that decides the rounding.
    let places = innerDigits + 1 - (countDigits(numerator) - countDigits(denominator));
    let quotient: bigint;
    while (true) {
      quotient = places >= 0
        ? numerator * powerOfTen(places) / denominator
        : numerator / (denominator * powerOfTen(-places));
      const count = countDigits(quotient);
      if (count === innerDigits + 1) {
        break;
      }

      places += innerDigits + 1 - count;
    }

    const mantissa = (quotient + 5n) / 10n;
    return Cfx400Number.create(isNegative ? -mantissa : mantissa, power - places + 1);
  }

  /**
   * mantissa × 10^exponent, rounded if it has more than 12 digits.
   * @throws OverflowError The number is too large.
   */
  static create(mantissa: bigint, exponent: number): Cfx400Number {
    if (mantissa === 0n) {
      return Cfx400Number.zero;
    }

    while (mantissa % 10n === 0n) {
      mantissa /= 10n;
      exponent++;
    }

    if (countDigits(mantissa) > innerDigits) {
      return Cfx400Number.round(mantissa, 1n, exponent);
    }

    const number = new Cfx400Number(mantissa, exponent);
    if (number.magnitude > maxExponent) {
      throw new OverflowError();
    }

    return number.magnitude < -maxExponent ? Cfx400Number.zero : number;
  }

  static fromInteger(value: bigint): Cfx400Number {
    return Cfx400Number.create(value, 0);
  }

  negate(): Cfx400Number {
    return this.isZero ? this : new Cfx400Number(-this.mantissa, this.exponent);
  }

  abs(): Cfx400Number {
    return this.isNegative ? this.negate() : this;
  }

  /** @throws OverflowError */
  add(right: Cfx400Number): Cfx400Number {
    if (this.isZero) {
      return right;
    }

    if (right.isZero) {
      return this;
    }

    const exponent = Math.min(this.exponent, right.exponent);
    return Cfx400Number.round(this.scale(exponent) + right.scale(exponent), 1n, exponent);
  }

  /** @throws OverflowError */
  subtract(right: Cfx400Number): Cfx400Number {
    return this.add(right.negate());
  }

  /** @throws OverflowError */
  multiply(right: Cfx400Number): Cfx400Number {
    return Cfx400Number.round(this.mantissa * right.mantissa, 1n, this.exponent + right.exponent);
  }

  /** @throws OverflowError, DivideByZeroError */
  divide(right: Cfx400Number): Cfx400Number {
    return Cfx400Number.round(this.mantissa, right.mantissa, this.exponent - right.exponent);
  }

  equals(other: Cfx400Number): boolean {
    return this.mantissa === other.mantissa && this.exponent === other.exponent;
  }

  /** Below 0, 0, or above 0, as this number is smaller, equal, or larger. */
  compareTo(other: Cfx400Number): number {
    const exponent = Math.min(this.exponent, other.exponent);
    const difference = this.scale(exponent) - other.scale(exponent);
    return difference < 0n ? -1 : difference > 0n ? 1 : 0;
  }

  /** The integer value, or undefined for a fraction: without zeros at the end, a negative exponent means a fraction. */
  toInteger(): bigint | undefined {
    return this.exponent >= 0 ? this.scale(0) : undefined;
  }

  /** The number × 10^places, cut towards zero. */
  toFixed(places: number): bigint {
    return shift(this.mantissa, this.exponent + places);
  }

  /**
   * The text of the display: a number from 0.01 up to below 10^8 in size as it is, any other in scientific notation. Both
   * are cut to 8 digits, not rounded, and lose the zeros at the end of the decimals.
   */
  format(): { digits: string; exponent: string } {
    if (this.isZero) {
      return { digits: '0.', exponent: '' };
    }

    const magnitude = this.magnitude;
    const sign = this.isNegative ? '-' : '';
    if (magnitude >= -2 && magnitude < shownDigits) {
      const places = shownDigits - Math.max(magnitude + 1, 1);
      return { digits: sign + withPoint(abs(this.toFixed(places)), places), exponent: '' };
    }

    const mantissa = abs(shift(this.mantissa, shownDigits - countDigits(this.mantissa)));
    const exponent = (magnitude < 0 ? '-' : '') + String(Math.abs(magnitude)).padStart(2, '0');
    return { digits: sign + withPoint(mantissa, shownDigits - 1), exponent };
  }

  /** All digits, for the kept state: `-125E-2`. */
  toString(): string {
    return `${this.mantissa}E${this.exponent}`;
  }

  /** The mantissa for the exponent given, which is not above `exponent`. */
  scale(exponent: number): bigint {
    return this.mantissa * powerOfTen(this.exponent - exponent);
  }
}

/** The digits with a point before the last places, without zeros at the end of the decimals. */
function withPoint(digits: bigint, places: number): string {
  const text = digits.toString().padStart(places + 1, '0');
  return `${text.slice(0, text.length - places)}.${text.slice(text.length - places).replace(/0+$/, '')}`;
}
