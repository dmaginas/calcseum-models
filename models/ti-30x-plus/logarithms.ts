import * as Arithmetic from './arithmetic';
import { abs, bitLength } from './big-integer';
import { PiMultiple, Surd } from './forms';
import { lazy } from './lazy';
import * as Powers from './powers';
import { Rational } from './rational';
import { Ti30xException } from './ti30x-error';
import * as Trigonometry from './trigonometry';
import { Value } from './value';

/**
 * Logarithms and the powers of e and 10 (sections Logarithms and powers of e and 10 and Own choices of story 13). A
 * logarithm is exact if it is a whole number and its value and base are exact; all others are calculated with far more
 * than 13 digits and then rounded.
 */

/**
 * Nearer to 1 than this, ln(value) is value − 1 to more than 13 digits, while `Powers.ln`, with its fixed places, would
 * lose them.
 */
const nearOne = Rational.powerOfTen(-20);

/**
 * A base with more roots than this has only itself and its reciprocal as exact powers (own choice): each root can
 * double the terms of a power, so that the check would take long.
 */
const mostTermsOfBase = 4;

const ten = lazy(() => Value.exact(Rational.fromInteger(10)));

/**
 * ln(value); only ln(1) is exact.
 * @throws Ti30xException Domain for a value of 0 or less.
 */
export const natural = (value: Value): Value => (isOne(value) ? Value.exact(Rational.zero) : Value.decimal(ln(value)));

/**
 * log(value), to the base 10.
 * @throws Ti30xException Domain for a value of 0 or less.
 */
export const common = (value: Value): Value => toBase(value, ten());

/**
 * @throws Ti30xException Domain for a value or a base of 0 or less and for the base 1; Overflow for a base very near 1.
 */
export function toBase(value: Value, base: Value): Value {
  const dividend = ln(value);
  const divisor = ln(base);
  if (divisor.isZero) {
    throw new Ti30xException('Domain');
  }

  // The sign of the divisor leaves the denominator.
  const sign = BigInt(divisor.sign);
  const logarithm: Trigonometry.Fraction = {
    numerator: sign * dividend.numerator * divisor.denominator,
    denominator: sign * dividend.denominator * divisor.numerator,
  };
  if (!value.isDecimal && !base.isDecimal) {
    const whole = Trigonometry.nearest(logarithm);
    if (isPower(value, base, whole)) {
      return Value.exact(Rational.fromInteger(whole));
    }
  }

  return Trigonometry.decimalOf(logarithm);
}

/**
 * e to the power; only e to 0 is exact, as e never is (D25).
 * @throws Ti30xException Overflow.
 */
export const powerOfE = (exponent: Value): Value => (exponent.isRational && exponent.number.isZero
  ? Value.exact(Rational.one)
  : Value.decimal(Powers.exp(Trigonometry.approximate(exponent))));

/**
 * The value of 10 xⁿ with the same exponent (own choice).
 * @throws Ti30xException Overflow.
 */
export const powerOfTen = (exponent: Value): Value => Powers.power(ten(), exponent);

const isOne = (value: Value): boolean => value.isRational && value.number.equals(Rational.one);

/**
 * The natural logarithm; 0 only for 1.
 * @throws Ti30xException Domain for a value of 0 or less.
 */
function ln(value: Value): Rational {
  const number = Trigonometry.approximate(value);
  if (number.sign <= 0) {
    throw new Ti30xException('Domain');
  }

  // For a sum of roots, the difference is exact before its digits are calculated, so that it never vanishes.
  const difference = value.form instanceof Surd
    ? Surd.add(value.form, Surd.of(Rational.one.negate())).approximate()
    : number.subtract(Rational.one);
  return difference.abs().isLess(nearOne) ? difference : Powers.ln(number);
}

/** Whether an exact value is the power of an exact base, both above 0, without rounding. */
function isPower(value: Value, base: Value, exponent: bigint): boolean {
  if (exponent === 0n) {
    return isOne(value);
  }

  if (value.form instanceof PiMultiple || base.form instanceof PiMultiple) {
    // Every power of π but π¹ is decimal (D22).
    return exponent === 1n && value.form instanceof PiMultiple && base.form instanceof PiMultiple
      && value.form.factor.equals(base.form.factor);
  }

  const count = abs(exponent);
  if (base.form instanceof Surd) {
    if (base.form.terms.length > mostTermsOfBase && count !== 1n) {
      return false;
    }

    const power = Powers.exactPower(base.form, count);
    if (power === null) {
      return false;
    }

    return exponent > 0n
      ? Trigonometry.areEqual(power, Arithmetic.surdOf(value))
      : Surd.multiply(power, Arithmetic.surdOf(value)).asRational?.equals(Rational.one) ?? false;
  }

  if (!value.isRational) {
    return false;
  }

  const number = exponent > 0n ? value.number : Rational.one.divide(value.number);

  // A power with more digits than the value is no candidate, so that none takes long.
  if ((lengthOf(base.number) - 1) * Number(count) > lengthOf(number)) {
    return false;
  }

  return base.number.numerator ** count === number.numerator && base.number.denominator ** count === number.denominator;
}

const lengthOf = (number: Rational): number =>
  Math.max(bitLength(number.numerator), bitLength(number.denominator));
