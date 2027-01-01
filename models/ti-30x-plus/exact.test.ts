import { expect, test } from 'vitest';
import * as Arithmetic from './arithmetic';
import { PiMultiple, Surd } from './forms';
import * as Powers from './powers';
import { Rational } from './rational';
import { Ti30xResult } from './ti30x-result';
import { Value } from './value';

/** The exact values of story 2 (section Exact results of ti30x-behaviour.md; the limits are partly own choices). */

const whole = (number: number | bigint): Value => Value.exact(Rational.fromInteger(number));
const textOf = (value: Value): string => value.form!.toRow().toText();
const rootOf = (number: number | bigint): Value => Powers.squareRoot(whole(number));

/** D20, D21: square factors come out of the root; a radicand stays squarefree. */
test.each([
  ['8', '2', '2'],
  ['12', '2', '3'],
  ['1000000', '1000', '1'],
  ['999999', '3', '111111'],
  ['9771597', '99', '997'],
  ['37', '1', '37'],
  ['1000036000324', '1000018', '1'], // 1000018²
  ['200014', '1', '200014'], // 2 × 97 × 1031
])('√%s is %s√%s', (value, root, free) => {
  expect(Surd.splitSquare(BigInt(value))).toEqual({ root: BigInt(root), free: BigInt(free) });
});

/** Own choice: a large rest whose factors are not found makes the root decimal. */
test('unknown factors make the root decimal', () => {
  // Three primes above the trial divisors.
  const product = 10007n * 10009n * 10037n;

  expect(Surd.splitSquare(product)).toBeNull();
  expect(rootOf(product).isDecimal).toBe(true);
});

/** π is 3.141592653590 (p. 20), √2 1.414213562373. */
test('an exact irrational has 13 digits', () => {
  const pi = Value.ofPi(Rational.one);
  const root = rootOf(2);

  expect(pi.number.equals(Rational.create(3141592653590n, 1_000_000_000_000n))).toBe(true);
  expect(root.number.equals(Rational.create(1414213562373n, 1_000_000_000_000n))).toBe(true);
  expect(pi.isDecimal || root.isDecimal).toBe(false);
  expect(pi.form).toBeInstanceOf(PiMultiple);
  expect(root.form).toBeInstanceOf(Surd);
});

/** D20, D21, D22. */
test('steps stay exact or become decimal', () => {
  const two = rootOf(2);
  const three = rootOf(3);
  const pi = Value.ofPi(Rational.one);

  expect(textOf(Arithmetic.multiply(two, three))).toBe('√{6}');
  expect(textOf(Arithmetic.add(two, three))).toBe('√{3}+√{2}');
  expect(textOf(Arithmetic.divide(whole(1), two))).toBe('{√{2}/2}');
  expect(Arithmetic.subtract(two, two).isRational).toBe(true);
  expect(Arithmetic.divide(pi, pi).isRational).toBe(true);
  expect(textOf(Arithmetic.divide(pi, whole(2)))).toBe('{π/2}');
  expect(Arithmetic.multiply(pi, pi).isDecimal).toBe(true);
  expect(Arithmetic.multiply(pi, two).isDecimal).toBe(true);
  expect(Arithmetic.add(pi, whole(1)).isDecimal).toBe(true);
  expect(Arithmetic.divide(whole(1), pi).isDecimal).toBe(true);
  expect(Arithmetic.add(pi, whole(0))).toEqual(pi);

  // Own choice: a divisor of two terms makes the step decimal.
  expect(Arithmetic.divide(whole(1), Arithmetic.add(two, three)).isDecimal).toBe(true);
});

/** D21, D22. */
test('a whole power of a root is multiplied out; π² is decimal', () => {
  const two = rootOf(2);
  const sum = Arithmetic.add(whole(1), two);

  expect(Powers.power(two, whole(6)).number.equals(Rational.fromInteger(8))).toBe(true);
  expect(textOf(Powers.power(sum, whole(2)))).toBe('3+2√{2}');
  expect(textOf(Powers.power(two, whole(-3)))).toBe('{√{2}/4}');
  expect(Powers.power(Value.ofPi(Rational.one), whole(2)).isDecimal).toBe(true);
  expect(Powers.power(two, Value.exact(Rational.create(1n, 2n))).isDecimal).toBe(true);
});

/** Own choice, as for fractions. */
test('very long parts go on as a decimal number', () => {
  const third = Arithmetic.divide(rootOf(2), whole(3));

  // (√2/3)^701 has a denominator of 335 digits; its value is below 1E-99.
  const power = Powers.power(third, whole(701));

  expect(power.isDecimal).toBe(true);
  expect(power.number.isZero).toBe(true);
});

/** (√2 − 1)^150 = 3.833956661E-58 (own calculation). */
test('terms that nearly cancel keep their 13 digits', () => {
  const power = Powers.power(Arithmetic.subtract(rootOf(2), whole(1)), whole(150));

  expect(Ti30xResult.formatDecimal(power.number)).toBe('3.833956661E-58');
});
