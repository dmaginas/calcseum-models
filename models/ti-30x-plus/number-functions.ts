import * as Arithmetic from './arithmetic';
import * as BigIntegers from './big-integer';
import * as ComplexNumbers from './complex-numbers';
import { PiMultiple, Surd } from './forms';
import { Rational } from './rational';
import { Ti30xException } from './ti30x-error';
import { Ti30xNumber } from './ti30x-number';
import * as Trigonometry from './trigonometry';
import { Value } from './value';

/**
 * The functions of the menus MATH and NUM (sections Menus MATH and NUM and Own choices of story 14). An exact value stays
 * exact in all of them but round; a decimal one makes the result decimal. Signs, whole parts, and comparisons of roots and
 * π use all their digits, not the 13 of `Value.number`.
 */

/** round takes 0 to 9 decimals, as FIX does (own choice). */
const mostDecimals = 9n;

/** ▸Pfactor takes whole numbers of up to 10 digits (own choice). */
const largestToFactor = 9_999_999_999n;

/** A prime number and how often it is a factor. */
export interface PrimeFactor {
  readonly prime: number;
  readonly count: number;
}

/**
 * The least common multiple; 0 if one of the values is 0 (own choice).
 * @throws Ti30xException Domain for a value that is no whole number of 0 or more; Overflow.
 */
export function leastCommonMultiple(left: Value, right: Value): Value {
  const [a, b] = [natural(left), natural(right)];
  const multiple = a === 0n || b === 0n ? 0n : a / BigIntegers.greatestCommonDivisor(a, b) * b;
  return Value.of(Rational.fromInteger(multiple), left.isDecimal || right.isDecimal);
}

/**
 * The greatest common divisor; that of 0 and 0 is 0 (own choice).
 * @throws Ti30xException Domain for a value that is no whole number of 0 or more.
 */
export const greatestCommonDivisor = (left: Value, right: Value): Value => Value.of(
  Rational.fromInteger(BigIntegers.greatestCommonDivisor(natural(left), natural(right))), left.isDecimal || right.isDecimal);

/** The absolute value; that of a complex value is √(a² + b²) (p. 60). */
export function abs(value: Value): Value {
  if (value.isComplex) {
    return ComplexNumbers.abs(value);
  }

  return Trigonometry.approximate(value).sign < 0 ? Arithmetic.negate(value) : value;
}

/**
 * The value with this number of decimals, as a decimal number; ties go away from zero (own choice).
 * @throws Ti30xException Domain for a number of decimals other than 0 to 9.
 */
export function round(value: Value, decimals: Value): Value {
  const places = wholeOf(decimals);
  if (places === null || places < 0n || places > mostDecimals) {
    throw new Ti30xException('Domain');
  }

  return Value.decimal(Ti30xNumber.roundToPlaces(Trigonometry.approximate(value), Number(places)).toRational());
}

/** iPart: the whole part, cut towards zero (own choice). */
export const wholePart = (value: Value): Value => Value.of(Rational.fromInteger(truncate(value)), value.isDecimal);

/**
 * fPart: the value minus its whole part, by the rules of −. Where they make a root or a multiple of π decimal, it is
 * taken with all its digits, so that the part of a large value stays below 1 (own choice).
 */
export function fractionalPart(value: Value): Value {
  const whole = Rational.fromInteger(truncate(value));
  const part = Arithmetic.subtract(value, Value.exact(whole));
  return value.form !== null && part.isDecimal
    ? Value.decimal(Trigonometry.approximate(value).subtract(whole))
    : part;
}

/** int: the largest whole number that is not above the value (p. 22). */
export const floor = (value: Value): Value => Value.of(Rational.fromInteger(floorOfValue(value)), value.isDecimal);

export const minimum = (left: Value, right: Value): Value => choose(left, right, compare(left, right) <= 0);

export const maximum = (left: Value, right: Value): Value => choose(left, right, compare(left, right) >= 0);

/**
 * mod: a − b × int(a ÷ b), which has the sign of b (own choice).
 * @throws Ti30xException Division by 0.
 */
export function modulo(dividend: Value, divisor: Value): Value {
  const isDecimal = dividend.isDecimal || divisor.isDecimal;
  if (dividend.form === null && divisor.form === null) {
    return Value.of(restOf(dividend.number, divisor.number), isDecimal);
  }

  if (dividend.form instanceof PiMultiple && divisor.form instanceof PiMultiple) {
    return Value.ofPi(restOf(dividend.form.factor, divisor.form.factor));
  }

  if (dividend.form instanceof PiMultiple || divisor.form instanceof PiMultiple) {
    // Where the quotient is 0, the rest is the dividend, which stays exact.
    const [a, b] = [Trigonometry.approximate(dividend), Trigonometry.approximate(divisor)];
    return !isDecimal && floorOf(a.divide(b)) === 0n ? dividend : Value.decimal(restOf(a, b));
  }

  // A decimal number is a sum of roots too, one without a root.
  const rest = restOfSurds(Arithmetic.surdOf(dividend), Arithmetic.surdOf(divisor));
  return isDecimal ? Value.decimal(digitsOf(rest)) : Value.ofSurd(rest);
}

/**
 * The prime factors of a whole number from 1 to 9999999999 in rising order; none for 1.
 * @throws Ti30xException Domain for any other value.
 */
export function primeFactors(value: Value): readonly PrimeFactor[] {
  const whole = wholeOf(value);
  if (whole === null || whole < 1n || whole > largestToFactor) {
    throw new Ti30xException('Domain');
  }

  let rest = Number(whole);
  const factors: PrimeFactor[] = [];
  for (let divisor = 2; divisor * divisor <= rest; divisor += divisor === 2 ? 1 : 2) {
    let count = 0;
    for (; rest % divisor === 0; rest /= divisor) {
      count++;
    }

    if (count > 0) {
      factors.push({ prime: divisor, count });
    }
  }

  if (rest > 1) {
    factors.push({ prime: rest, count: 1 });
  }

  return factors;
}

/** The whole number that the value is, also as a decimal number, or null. */
export const wholeOf = (value: Value): bigint | null =>
  (value.form === null && value.number.isWhole ? value.number.numerator : null);

/**
 * The whole number of 0 or more that the value is, also as a decimal number.
 * @throws Ti30xException Domain for any other value.
 */
export function natural(value: Value): bigint {
  const whole = wholeOf(value);
  if (whole === null || whole < 0n) {
    throw new Ti30xException('Domain');
  }

  return whole;
}

const truncate = (value: Value): bigint =>
  (Trigonometry.approximate(value).sign < 0 ? -floorOfValue(Arithmetic.negate(value)) : floorOfValue(value));

function floorOfValue(value: Value): bigint {
  if (!(value.form instanceof Surd)) {
    return floorOf(Trigonometry.approximate(value));
  }

  // The difference from the nearest whole number is exact before its digits are calculated, so that its sign is right.
  const nearest = Trigonometry.nearest(value.form.approximate());
  const difference = Surd.add(value.form, Surd.of(Rational.fromInteger(-nearest)));
  return digitsOf(difference).sign < 0 ? nearest - 1n : nearest;
}

function floorOf({ numerator, denominator }: Rational): bigint {
  const whole = numerator / denominator;
  return numerator < 0n && whole * denominator !== numerator ? whole - 1n : whole;
}

const compare = (left: Value, right: Value): number =>
  (left.form instanceof PiMultiple || right.form instanceof PiMultiple
    ? Trigonometry.approximate(left).compareTo(Trigonometry.approximate(right))
    : digitsOf(Surd.add(Arithmetic.surdOf(left), Surd.scale(Arithmetic.surdOf(right), Rational.one.negate()))).sign);

/** One of two values; it is decimal if one of them is. */
function choose(left: Value, right: Value, isLeft: boolean): Value {
  const chosen = isLeft ? left : right;
  return left.isDecimal || right.isDecimal ? chosen.toDecimal() : chosen;
}

/** @throws Ti30xException Division by 0. */
const restOf = (dividend: Rational, divisor: Rational): Rational =>
  dividend.subtract(divisor.multiply(Rational.fromInteger(floorOf(dividend.divide(divisor)))));

/** @throws Ti30xException Division by 0. */
function restOfSurds(dividend: Surd, divisor: Surd): Surd {
  // Each round takes away as many turns as the digits show; the next one corrects it with the exact rest.
  const size = digitsOf(divisor);
  let rest = dividend;
  while (true) {
    const count = Trigonometry.nearest(digitsOf(rest).divide(size));
    if (count === 0n) {
      return digitsOf(rest).sign * size.sign < 0 ? Surd.add(rest, divisor) : rest;
    }

    rest = Surd.add(rest, Surd.scale(divisor, Rational.fromInteger(-count)));
  }
}

const digitsOf = (surd: Surd): Rational => surd.asRational ?? surd.approximate();
