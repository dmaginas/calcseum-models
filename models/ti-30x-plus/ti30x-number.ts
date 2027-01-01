import { abs, countDigits, powerOfTen } from './big-integer';
import { Rational } from './rational';
import { Ti30xException } from './ti30x-error';

/**
 * A decimal number of the TI-30X Plus: at most 13 digits, rounded with ties away from zero (section Digits; the rounding
 * of ties is an own choice). Below 1E-99 it is 0 (D10); from 1E100 on it is an overflow (own choice beside D9 and D10).
 */
export class Ti30xNumber {
  /** The digits the calculator keeps, also in `ans`. */
  static readonly digits = 13;
  static readonly maxExponent = 99;
  static readonly zero = new Ti30xNumber(0n, 0);

  /** The digits with their sign, without the zeros at the end; 0 only for zero. */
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

  /** The power of ten of the first digit; 0 for zero. */
  get firstExponent(): number {
    return this.isZero ? 0 : this.exponent + countDigits(this.mantissa) - 1;
  }

  /** @throws Ti30xException Overflow. */
  static fromRational(value: Rational): Ti30xNumber {
    const number = Ti30xNumber.roundTo(value, Ti30xNumber.digits);
    const first = number.firstExponent;
    if (first > Ti30xNumber.maxExponent) {
      throw new Ti30xException('Overflow');
    }

    return first < -Ti30xNumber.maxExponent ? Ti30xNumber.zero : number;
  }

  /** The value rounded to this number of significant digits, without the limits of the range. */
  static roundTo(value: Rational, digits: number): Ti30xNumber {
    if (value.isZero) {
      return Ti30xNumber.zero;
    }

    const last = value.magnitude() - digits + 1;
    return Ti30xNumber.normalize(roundScaled(value, -last), last);
  }

  /** The value rounded to this number of digits after the point; it may be 0. */
  static roundToPlaces(value: Rational, places: number): Ti30xNumber {
    return Ti30xNumber.normalize(roundScaled(value, places), -places);
  }

  toRational(): Rational {
    return this.exponent >= 0
      ? Rational.fromInteger(this.mantissa * powerOfTen(this.exponent))
      : Rational.createDecimal(this.mantissa, -this.exponent);
  }

  private static normalize(mantissa: bigint, exponent: number): Ti30xNumber {
    if (mantissa === 0n) {
      return Ti30xNumber.zero;
    }

    while (mantissa % 10n === 0n) {
      mantissa /= 10n;
      exponent++;
    }

    return new Ti30xNumber(mantissa, exponent);
  }
}

/** value × 10^scale, rounded to a whole number with ties away from zero. */
function roundScaled(value: Rational, scale: number): bigint {
  const numerator = abs(value.numerator) * (scale > 0 ? powerOfTen(scale) : 1n);
  const denominator = value.denominator * (scale < 0 ? powerOfTen(-scale) : 1n);
  let whole = numerator / denominator;
  if (2n * (numerator - (whole * denominator)) >= denominator) {
    whole++;
  }

  return value.numerator < 0n ? -whole : whole;
}
