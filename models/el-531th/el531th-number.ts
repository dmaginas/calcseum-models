import { DivideByZeroError, OverflowError } from './arithmetic-error';

/** The number of digits in the mantissa. */
export const digits = 14;
export const maxExponent = 99;
const minMantissa = 10_000_000_000_000n;
const maxMantissa = 99_999_999_999_999n;

/** 10 to a power from 0 on. */
export const powerOfTen = (power: number): bigint => 10n ** BigInt(power);

export const abs = (value: bigint): bigint => (value < 0n ? -value : value);

/** The digits of a number without its sign. */
export const countDigits = (value: bigint): number => abs(value).toString().length;

/**
 * A number of the EL-531TH: a sign, a mantissa of 14 digits, and an exponent from -99 to 99. Results are exact, then
 * rounded to 14 digits with ties away from zero.
 */
export class El531thNumber {
  static readonly zero = new El531thNumber(false, 0n, 0);

  /** False for zero. */
  readonly isNegative: boolean;

  /** Fourteen digits with the decimal point after the first one; 0 only for zero. */
  readonly mantissa: bigint;

  /** The power of ten of the first digit of the mantissa. */
  readonly exponent: number;

  private constructor(isNegative: boolean, mantissa: bigint, exponent: number) {
    this.isNegative = isNegative;
    this.mantissa = mantissa;
    this.exponent = exponent;
  }

  get isZero(): boolean {
    return this.mantissa === 0n;
  }

  get signedMantissa(): bigint {
    return this.isNegative ? -this.mantissa : this.mantissa;
  }

  equals(other: El531thNumber): boolean {
    return this.isNegative === other.isNegative && this.mantissa === other.mantissa && this.exponent === other.exponent;
  }

  /**
   * Creates significand × 10^powerOfTen, rounded. Below 10^-99 it is zero.
   * @throws OverflowError The number is 10^100 or more.
   */
  static create(significand: bigint | number, powerOfTen: number): El531thNumber {
    return El531thNumber.fromRatio(BigInt(significand), 1n, powerOfTen);
  }

  negate(): El531thNumber {
    return this.isZero ? this : new El531thNumber(!this.isNegative, this.mantissa, this.exponent);
  }

  /** @throws OverflowError The result is 10^100 or more. */
  add(right: El531thNumber): El531thNumber {
    // Zero has the exponent 0, so the difference is at most 198 and the exact sum stays small.
    const exponent = Math.min(this.exponent, right.exponent);
    const sum = this.signedMantissa * powerOfTen(this.exponent - exponent)
      + right.signedMantissa * powerOfTen(right.exponent - exponent);
    return El531thNumber.create(sum, exponent - (digits - 1));
  }

  /** @throws OverflowError The result is 10^100 or more. */
  subtract(right: El531thNumber): El531thNumber {
    return this.add(right.negate());
  }

  /** @throws OverflowError The result is 10^100 or more. */
  multiply(right: El531thNumber): El531thNumber {
    return El531thNumber.create(
      this.signedMantissa * right.signedMantissa, this.exponent + right.exponent - 2 * (digits - 1));
  }

  /** @throws DivideByZeroError, OverflowError */
  divide(right: El531thNumber): El531thNumber {
    if (right.isZero) {
      throw new DivideByZeroError();
    }

    return El531thNumber.fromRatio(this.signedMantissa, right.signedMantissa, this.exponent - right.exponent);
  }

  /** The quotient × 10^powerOfTen, rounded. */
  static fromRatio(numerator: bigint, denominator: bigint, powerOfTen: number): El531thNumber {
    if (numerator === 0n) {
      return El531thNumber.zero;
    }

    const isNegative = (numerator < 0n) !== (denominator < 0n);
    numerator = abs(numerator);
    denominator = abs(denominator);

    // The quotient gets 14 or 15 digits before the decimal point; with 15, one step less is right.
    let shift = digits - (countDigits(numerator) - countDigits(denominator));
    let [quotient, doubledRemainder, divisor] = divideShifted(numerator, denominator, shift);
    if (quotient > maxMantissa) {
      shift--;
      [quotient, doubledRemainder, divisor] = divideShifted(numerator, denominator, shift);
    }

    let mantissa = quotient;
    let exponent = powerOfTen - shift + (digits - 1);
    if (doubledRemainder >= divisor) {
      mantissa++;
      if (mantissa > maxMantissa) {
        mantissa = minMantissa;
        exponent++;
      }
    }

    if (exponent > maxExponent) {
      throw new OverflowError();
    }

    return exponent < -maxExponent ? El531thNumber.zero : new El531thNumber(isNegative, mantissa, exponent);
  }
}

function divideShifted(numerator: bigint, denominator: bigint, shift: number): [bigint, bigint, bigint] {
  if (shift >= 0) {
    numerator *= powerOfTen(shift);
  } else {
    denominator *= powerOfTen(-shift);
  }

  return [numerator / denominator, 2n * (numerator % denominator), denominator];
}
