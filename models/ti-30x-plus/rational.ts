import { abs, commonDecimalDivisor, countDigits, greatestCommonDivisor, powerOfTen, signOf } from './big-integer';
import { Ti30xException } from './ti30x-error';

/** An exact fraction in lowest terms. The sign belongs to the numerator, and the denominator is above 0. */
export class Rational {
  static readonly zero = new Rational(0n, 1n);
  static readonly one = new Rational(1n, 1n);

  readonly numerator: bigint;
  readonly denominator: bigint;

  /** The denominator is known to divide a power of ten, so the next step is quickly reduced. */
  readonly #isDecimal: boolean;

  private constructor(numerator: bigint, denominator: bigint, isDecimal = denominator === 1n) {
    this.numerator = numerator;
    this.denominator = denominator;
    this.#isDecimal = isDecimal;
  }

  get isZero(): boolean {
    return this.numerator === 0n;
  }

  get isWhole(): boolean {
    return this.denominator === 1n;
  }

  /** -1, 0, or 1. */
  get sign(): number {
    return signOf(this.numerator);
  }

  /** @throws Ti30xException Division by 0. */
  static create(numerator: bigint, denominator: bigint): Rational {
    if (denominator === 1n) {
      return new Rational(numerator, 1n);
    }

    if (denominator === 0n) {
      throw new Ti30xException('DivisionByZero');
    }

    const common = greatestCommonDivisor(numerator, denominator);
    const divisor = denominator < 0n ? -common : common;
    return divisor === 1n ? new Rational(numerator, denominator) : new Rational(numerator / divisor, denominator / divisor);
  }

  /** number × 10^−places, for places of 0 or more. */
  static createDecimal(number: bigint, places: number): Rational {
    return Rational.#reduceDecimal(number, powerOfTen(places));
  }

  /** @param denominator A positive divisor of a power of ten. */
  static #reduceDecimal(numerator: bigint, denominator: bigint): Rational {
    if (denominator === 1n || numerator === 0n) {
      return new Rational(numerator, 1n);
    }

    const common = commonDecimalDivisor(numerator, denominator);
    return common === 1n
      ? new Rational(numerator, denominator, true)
      : new Rational(numerator / common, denominator / common, true);
  }

  /** A decimal number as the tables of the constants and conversions write it, for example `6.626070040E-34`. */
  static parse(text: string): Rational {
    const [digits = '', exponent = '0'] = text.split('E');
    const point = digits.indexOf('.');
    const places = point < 0 ? 0 : digits.length - 1 - point;
    return Rational.fromInteger(BigInt(digits.replace('.', ''))).multiply(Rational.powerOfTen(Number(exponent) - places));
  }

  static fromInteger(value: bigint | number): Rational {
    return new Rational(BigInt(value), 1n);
  }

  /** 10 to the power, also below 0. */
  static powerOfTen(exponent: number): Rational {
    return exponent >= 0 ? new Rational(powerOfTen(exponent), 1n) : new Rational(1n, powerOfTen(-exponent), true);
  }

  negate(): Rational {
    return new Rational(-this.numerator, this.denominator, this.#isDecimal);
  }

  add(other: Rational): Rational {
    const create = this.#isDecimal && other.#isDecimal ? Rational.#reduceDecimal : Rational.create;
    return this.denominator === other.denominator
      ? create(this.numerator + other.numerator, this.denominator)
      : create(
        (this.numerator * other.denominator) + (other.numerator * this.denominator), this.denominator * other.denominator);
  }

  subtract(other: Rational): Rational {
    return this.add(other.negate());
  }

  multiply(other: Rational): Rational {
    const create = this.#isDecimal && other.#isDecimal ? Rational.#reduceDecimal : Rational.create;
    return create(this.numerator * other.numerator, this.denominator * other.denominator);
  }

  /** @throws Ti30xException Division by 0. */
  divide(other: Rational): Rational {
    return Rational.create(this.numerator * other.denominator, this.denominator * other.numerator);
  }

  abs(): Rational {
    return this.numerator < 0n ? this.negate() : this;
  }

  equals(other: Rational): boolean {
    return this.numerator === other.numerator && this.denominator === other.denominator;
  }

  /** Below 0 if this is the smaller one, 0 for equal values, above 0 if it is the larger one. */
  compareTo(other: Rational): number {
    return this.denominator === other.denominator
      ? signOf(this.numerator - other.numerator)
      : signOf((this.numerator * other.denominator) - (other.numerator * this.denominator));
  }

  isLess(other: Rational): boolean {
    return this.compareTo(other) < 0;
  }

  isGreater(other: Rational): boolean {
    return this.compareTo(other) > 0;
  }

  isAtMost(other: Rational): boolean {
    return this.compareTo(other) <= 0;
  }

  isAtLeast(other: Rational): boolean {
    return this.compareTo(other) >= 0;
  }

  /** The power of ten of the first digit, for a value other than 0: 0 for 1 to 9.99…, -1 for 0.1 to 0.99…. */
  magnitude(): number {
    const numerator = abs(this.numerator);
    const guess = countDigits(numerator) - countDigits(this.denominator);
    // The guess is the magnitude or one more.
    const isBelow = guess >= 0
      ? numerator < this.denominator * powerOfTen(guess)
      : numerator * powerOfTen(-guess) < this.denominator;
    return isBelow ? guess - 1 : guess;
  }

  toString(): string {
    return this.isWhole ? `${this.numerator}` : `${this.numerator}/${this.denominator}`;
  }
}
