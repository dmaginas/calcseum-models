import { powerOfTen } from './big-integer';
import { Texts } from './items';
import * as NumberFunctions from './number-functions';
import { RandomSequence } from './random-sequence';
import { Rational } from './rational';
import { Ti30xException } from './ti30x-error';
import { Ti30xNumber } from './ti30x-number';
import { Value } from './value';

/**
 * Factorials, combinations, permutations, and random numbers (sections Probability and Own choices of story 15). A decimal
 * number with a whole value is taken as one and makes the result decimal; only rand is always decimal.
 */

/** 70! is above the range (p. 42, 63). */
const largestFactorial = 69n;

const limit = powerOfTen(Ti30xNumber.maxExponent + 1);

/** 0! to 69!, because an entry can need them very often. */
const factorials: readonly bigint[] = Array.from({ length: Number(largestFactorial) }, (_, i) => BigInt(i + 1))
  .reduce((products, factor) => [...products, products.at(-1)! * factor], [1n]);

/** @throws Ti30xException Domain for anything but a whole number from 0 to 69. */
export function factorial(value: Value): Value {
  const number = NumberFunctions.natural(value);
  if (number > largestFactorial) {
    throw new Ti30xException('Domain');
  }

  return Value.of(Rational.fromInteger(factorials[Number(number)]!), value.isDecimal);
}

/**
 * nCr; 0 if more are chosen than there are (own choice).
 * @throws Ti30xException Domain for a value that is no whole number of 0 or more; Overflow.
 */
export function combinations(all: Value, chosen: Value): Value {
  const [n, r] = [NumberFunctions.natural(all), NumberFunctions.natural(chosen)];
  let count = r > n ? 0n : 1n;
  if (r <= n) {
    // Each step gives the combinations of a smaller number, so the division leaves no rest. The number
    // at least doubles with each step, and the limit ends the loop after fewer than 170.
    const steps = smaller(r, n - r);
    const first = n - steps;
    for (let step = 1n; step <= steps; step++) {
      count = check(count * (first + step) / step);
    }
  }

  return Value.of(Rational.fromInteger(count), all.isDecimal || chosen.isDecimal);
}

/**
 * nPr; 0 if more are chosen than there are (own choice).
 * @throws Ti30xException Domain for a value that is no whole number of 0 or more; Overflow.
 */
export function permutations(all: Value, chosen: Value): Value {
  const [n, r] = [NumberFunctions.natural(all), NumberFunctions.natural(chosen)];
  let count = r > n ? 0n : 1n;
  if (r <= n) {
    // After r steps the number is at least r!, so the limit ends the loop after at most 70.
    for (let step = 0n; step < r; step++) {
      count = check(count * (n - step));
    }
  }

  return Value.of(Rational.fromInteger(count), all.isDecimal || chosen.isDecimal);
}

/** The steps that nCr or nPr has taken for two values that gave a result, to count its work. */
export function stepsOf(sign: string, all: Value, chosen: Value): number {
  const [n, r] = [all.number.numerator, chosen.number.numerator];
  return r > n ? 0 : Number(sign === Texts.combinations ? smaller(r, n - r) : r);
}

/** rand: the next number of the sequence, between 0 and 1. */
export const random = (sequence: RandomSequence): Value =>
  Value.decimal(Rational.create(BigInt(sequence.next()), BigInt(RandomSequence.modulus)));

/**
 * randint: a whole number from one bound to the other, both included.
 * @throws Ti30xException Domain for a bound that is no whole number, or a lower bound above the upper one (own choice).
 */
export function randomInteger(lower: Value, upper: Value, sequence: RandomSequence): Value {
  const first = NumberFunctions.wholeOf(lower);
  const last = NumberFunctions.wholeOf(upper);
  if (first === null || last === null || first > last) {
    throw new Ti30xException('Domain');
  }

  const number = first + ((last - first + 1n) * BigInt(sequence.next()) / BigInt(RandomSequence.modulus));
  return Value.of(Rational.fromInteger(number), lower.isDecimal || upper.isDecimal);
}

const smaller = (left: bigint, right: bigint): bigint => (left < right ? left : right);

/** @throws Ti30xException Overflow from 1E100 on. */
function check(count: bigint): bigint {
  if (count >= limit) {
    throw new Ti30xException('Overflow');
  }

  return count;
}
