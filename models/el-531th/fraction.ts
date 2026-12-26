import { DivideByZeroError } from './arithmetic-error';
import { abs, digits, El531thNumber, powerOfTen } from './el531th-number';

/** A numerator or a denominator with more digits is lost (own choice). */
const largestPart = 9_999_999_999n;

/** From 2 on, a base with a larger exponent, and also its root, needs more than `largestPart`. */
const largestExponent = 34n;

const sign = (value: bigint): bigint => (value < 0n ? -1n : value > 0n ? 1n : 0n);

function greatestCommonDivisor(a: bigint, b: bigint): bigint {
  a = abs(a);
  b = abs(b);
  while (b !== 0n) {
    [a, b] = [b, a % b];
  }

  return a;
}

/** An exact fraction in lowest terms. The sign belongs to the numerator, and the denominator is above 0. */
export class Fraction {
  readonly numerator: bigint;
  readonly denominator: bigint;

  private constructor(numerator: bigint, denominator: bigint) {
    this.numerator = numerator;
    this.denominator = denominator;
  }

  get isWhole(): boolean {
    return this.denominator === 1n;
  }

  /**
   * The value, rounded to 14 digits.
   * @throws OverflowError The value is 10^100 or more.
   */
  get number(): El531thNumber {
    return El531thNumber.fromRatio(this.numerator, this.denominator, 0);
  }

  equals(other: Fraction): boolean {
    return this.numerator === other.numerator && this.denominator === other.denominator;
  }

  /** @throws DivideByZeroError The denominator is zero. */
  static create(numerator: bigint | number, denominator: bigint | number): Fraction {
    const [top, bottom] = [BigInt(numerator), BigInt(denominator)];
    if (bottom === 0n) {
      throw new DivideByZeroError();
    }

    const divisor = greatestCommonDivisor(top, bottom) * sign(bottom);
    return new Fraction(top / divisor, bottom / divisor);
  }

  /** The exact value of a decimal number. */
  static fromNumber(number: El531thNumber): Fraction {
    const power = number.exponent - (digits - 1);
    return power >= 0
      ? new Fraction(number.signedMantissa * powerOfTen(power), 1n)
      : Fraction.create(number.signedMantissa, powerOfTen(-power));
  }

  /**
   * The simplest fraction that equals a number other than 0, rounded to 14 digits. No other one has a smaller
   * numerator or denominator, so if this one is too long for the display, all are.
   */
  static findSimplest(number: El531thNumber): Fraction {
    // The limits of the rounding are half a unit of the last digit away, below a power of ten only a tenth of it.
    const power = number.exponent - digits;
    const middle = number.mantissa * 20n;
    const isPowerOfTen = number.mantissa === El531thNumber.create(1, 0).mantissa;
    const low = middle - (isPowerOfTen ? 1n : 10n);
    const high = middle + 10n;
    const scale = powerOfTen(Math.abs(power)); // One unit is 10^power ÷ 2.
    const [numerator, denominator] = power >= 0
      ? findSimplestBetween(low * scale, 2n, high * scale, 2n)
      : findSimplestBetween(low, 2n * scale, high, 2n * scale);
    const simplest = new Fraction(number.isNegative ? -numerator : numerator, denominator);
    return simplest.number.equals(number) ? simplest : Fraction.fromNumber(number);
  }

  negate(): Fraction {
    return new Fraction(-this.numerator, this.denominator);
  }

  add(right: Fraction): Fraction {
    return Fraction.create(
      this.numerator * right.denominator + right.numerator * this.denominator, this.denominator * right.denominator);
  }

  subtract(right: Fraction): Fraction {
    return this.add(right.negate());
  }

  multiply(right: Fraction): Fraction {
    return Fraction.create(this.numerator * right.numerator, this.denominator * right.denominator);
  }

  /** @throws DivideByZeroError The divisor is zero. */
  divide(right: Fraction): Fraction {
    return Fraction.create(this.numerator * right.denominator, this.denominator * right.numerator);
  }

  /** Null if the numerator or the denominator has more than 10 digits. */
  orLost(): Fraction | null {
    return abs(this.numerator) <= largestPart && this.denominator <= largestPart ? this : null;
  }

  /** This fraction to the power of another one; null if the result is not a fraction or gets too long. */
  power(exponent: Fraction): Fraction | null {
    if (exponent.numerator === 0n) {
      return Fraction.create(1, 1);
    }

    const numerator = findRoot(this.numerator, exponent.denominator);
    const denominator = findRoot(this.denominator, exponent.denominator);
    if (numerator === null || denominator === null || (numerator === 0n && exponent.numerator < 0n)) {
      return null;
    }

    // 0, 1, and −1 take every exponent.
    let power = abs(exponent.numerator);
    if (power > largestExponent) {
      if (denominator !== 1n || abs(numerator) > 1n) {
        return null;
      }

      power = power % 2n === 0n ? 2n : 1n;
    }

    const result = Fraction.create(numerator ** power, denominator ** power);
    return (exponent.numerator < 0n ? Fraction.create(result.denominator, result.numerator) : result).orLost();
  }
}

/** The whole number whose power `index` is `value`, or null. */
function findRoot(value: bigint, index: bigint): bigint | null {
  const size = abs(value);
  const isEven = index % 2n === 0n;
  if (index === 1n || size <= 1n) {
    return value < 0n && isEven ? null : value;
  }

  if (index > largestExponent || (value < 0n && isEven)) {
    return null;
  }

  // At most 10 digits, so the root as a double is at most a tiny bit away from the whole number.
  const root = BigInt(Math.round(Math.pow(Number(size), 1 / Number(index))));
  return root ** index === size ? root * sign(value) : null;
}

/** The fraction with the smallest denominator from a/b to c/d, both above 0. */
function findSimplestBetween(a: bigint, b: bigint, c: bigint, d: bigint): [bigint, bigint] {
  const whole = a / b;
  const rest = a % b;
  if (rest === 0n) {
    return [whole, 1n];
  }

  if ((whole + 1n) * d <= c) {
    return [whole + 1n, 1n];
  }

  const [numerator, denominator] = findSimplestBetween(d, c - whole * d, b, rest);
  return [whole * numerator + denominator, numerator];
}
