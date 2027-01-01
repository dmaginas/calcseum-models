import { expect, test } from 'vitest';
import * as Arithmetic from './arithmetic';
import { Surd } from './forms';
import * as Logarithms from './logarithms';
import * as Powers from './powers';
import { Rational } from './rational';
import { expectError, expectSame, parse, parseDecimal } from './test-values';
import { Value } from './value';

/**
 * The mathematics of story 13 (section Own choices of story 13). "Own calculation" are digits of mpmath with 420 digits,
 * calculated outside of the engine and rounded to 13. The arguments of `ToBase` are the value and the base.
 */

type LogarithmFunction = 'Natural' | 'Common' | 'ToBase' | 'PowerOfE' | 'PowerOfTen';

const functions: Record<LogarithmFunction, (values: readonly Value[]) => Value> = {
  Natural: ([value]) => Logarithms.natural(value!),
  Common: ([value]) => Logarithms.common(value!),
  ToBase: ([value, base]) => Logarithms.toBase(value!, base!),
  PowerOfE: ([value]) => Logarithms.powerOfE(value!),
  PowerOfTen: ([value]) => Logarithms.powerOfTen(value!),
};

const evaluate = (name: LogarithmFunction, args: string): Value => functions[name](args.split(' ').map(parse));

// Own calculation; each row holds decimal arguments and their digits.
test.each<[name: LogarithmFunction, table: readonly string[]]>([
  ['Natural', [
    '1 = 0', '2 = 6.931471805599E-1', '0.5 = -6.931471805599E-1', '5 = 1.609437912434', '10 = 2.302585092994',
    '1.000000000001 = 9.999999999995E-13', '0.9999999999999 = -1E-13', '1E99 = 2.279559242064E+2',
    '1E-99 = -2.279559242064E+2', '9.999999999999E99 = 2.302585092994E+2', '7.389056098931 = 2.0',
  ]],
  ['Common', [
    '2 = 3.01029995664E-1', '5 = 6.98970004336E-1', '0.3 = -5.228787452803E-1', '1000 = 3.0',
    '1.000000000001 = 4.34294481903E-13', '9.999999999999 = 1.0', '1E99 = 9.9E+1', '3E-99 = -9.852287874528E+1',
  ]],
  ['ToBase', [
    '5 2 = 2.321928094887', '10 0.5 = -3.321928094887', '8 4 = 1.5', '2 1.000000000001 = 6.931471805603E+11',
    '2 0.9999999999999 = -6.931471805599E+12', '1E99 1E-99 = -1.0', '9 0.3 = -1.824978578786',
    '1.000000000001 2 = 1.442695040888E-12', '7 1E99 = 8.536343838528E-3',
  ]],
  ['PowerOfE', [
    '0 = 1.0', '1 = 2.718281828459', '-1 = 3.678794411714E-1', '0.5 = 1.6487212707', '230 = 7.722018499984E+99',
    '230.2585 = 9.999907006387E+99', '-227.9 = 1.05751752765E-99', '-228 = 0', '-1E99 = 0', '1E-13 = 1.0',
    '-0.5 = 6.065306597126E-1', '1E-99 = 1.0', '2 = 7.389056098931',
  ]],
  ['PowerOfTen', [
    '0.5 = 3.162277660168', '-0.5 = 3.162277660168E-1', '99.9 = 7.943282347243E+99', '-98.7 = 1.995262314969E-99',
    '-1E99 = 0', '0.30103 = 2.000000019968', '2.5 = 3.162277660168E+2',
  ]],
])('the decimal result of %s is right to thirteen digits', (name, table) => {
  for (const row of table) {
    const [args = '', expected = ''] = row.split(' = ');
    const result = functions[name](args.split(' ').map((argument) => parse(argument).toDecimal()));

    expect(result.isDecimal, row).toBe(true);
    expect(result.number.toString(), row).toBe(parseDecimal(expected).toString());
  }
});

// Own calculation: exact arguments without a whole logarithm give a decimal result.
test.each<[name: LogarithmFunction, args: string, expected: string]>([
  ['Natural', '2', '0.6931471805599'],
  ['Natural', '√2', '0.34657359028'],
  ['Natural', 'π', '1.144729885849'],
  ['Common', '√2', '0.150514997832'],
  ['Common', 'π', '0.4971498726941'],
  ['ToBase', '8 4', '1.5'],
  ['ToBase', '3 2', '1.584962500721'],
  ['ToBase', '1000 √2', '19.93156856932'],
  ['PowerOfE', '1', '2.718281828459'],
  ['PowerOfE', '√2', '4.113250378783'],
  ['PowerOfE', 'π', '23.14069263278'],
  ['PowerOfTen', '1/2', '3.162277660168'],
  ['PowerOfTen', 'π', '1385.455731368'], // from the 13 digits of π, as 10 xⁿ
])('%s of the exact %s is the decimal %s', (name, args, expected) => {
  expectSame(parse(expected), evaluate(name, args));
});

// REQ-09, own choice Exact values: a whole logarithm of exact values is exact, and so are e⁰ and whole powers of 10.
test.each<[name: LogarithmFunction, args: string, expected: string]>([
  ['Natural', '1', '0'],
  ['Common', '1', '0'],
  ['Common', '100', '2'],
  ['Common', '1/1000', '-3'],
  ['ToBase', '8 2', '3'],
  ['ToBase', '8 1/2', '-3'],
  ['ToBase', '4/9 2/3', '2'],
  ['ToBase', '4/9 3/2', '-2'],
  ['ToBase', '1 7', '0'],
  ['ToBase', '7 7', '1'],
  ['ToBase', '8 √2', '6'],
  ['ToBase', '1/8 √2', '-6'],
  ['ToBase', '2√2 √2', '3'],
  ['ToBase', '√2/2 √2', '-1'],
  ['ToBase', '2π 2π', '1'],
  ['ToBase', '1 π', '0'],
  ['PowerOfE', '0', '1'],
  ['PowerOfTen', '-2', '1/100'],
  ['PowerOfTen', '3', '1000'],
  ['PowerOfTen', '0', '1'],
])('%s of %s is exactly %s', (name, args, expected) => {
  expectSame(parse(expected), evaluate(name, args));
});

/**
 * REQ-09: a value that is not quite a power of its base has no exact logarithm, although all 13 digits are those of a
 * whole number.
 */
test('a nearly whole logarithm is not exact', () => {
  expectSame(parse('50.'), Logarithms.common(Value.exact(Rational.powerOfTen(50).add(Rational.one))));

  // One below 1E100, whose nearest power is outside of the range.
  expectSame(parse('100.'), Logarithms.common(Value.exact(Rational.powerOfTen(100).subtract(Rational.one))));
});

test('own choice Digits: a value or a base very near 1 keeps its digits (own calculation)', () => {
  const near = (exponent: number, sign: number) =>
    Value.exact(Rational.one.add(Rational.fromInteger(sign).multiply(Rational.powerOfTen(exponent))));
  const two = parse('2');
  const above = near(-50, 1);
  const below = near(-50, -1);
  expectSame(parse('1E-50'), Logarithms.natural(above));
  expectSame(parse('-1E-50'), Logarithms.natural(below));
  expectSame(parse('6.931471805599E49'), Logarithms.toBase(two, above));
  expectSame(parse('-6.931471805599E49'), Logarithms.toBase(two, below));
  expectSame(parse('2'), Logarithms.toBase(Value.exact(above.number.multiply(above.number)), above));

  // On both sides of the bound between the two ways to calculate.
  expectSame(parse('1E-19'), Logarithms.natural(near(-19, 1)));
  expectSame(parse('-1E-19'), Logarithms.natural(near(-19, -1)));
  expectSame(parse('1E-20'), Logarithms.natural(near(-20, 1)));

  // So near that the logarithm to this base is above the range.
  expectError('Overflow', () => Logarithms.toBase(two, near(-120, 1)));
});

test('the same for a sum of roots: 1 + (√2 − 1)⁶⁰ (own calculation)', () => {
  const small = Powers.power(Arithmetic.subtract(parse('√2'), parse('1')), parse('60'));
  const value = Arithmetic.add(small, parse('1'));
  expect(value.isDecimal).toBe(false);

  expectSame(parse('1.080087350211E-23'), Logarithms.natural(value));
  expectSame(parse('6.417510402511E22'), Logarithms.toBase(parse('2'), value));
});

/**
 * Own choice, Whole logarithms of roots and π: a base of many roots is not multiplied out, which would take very long;
 * only its logarithms 1 and -1 are exact. The digits are an own calculation.
 */
test('a long sum of roots as base is fast', { timeout: 5000 }, () => {
  const primes = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71];
  const sum = Value.ofSurd(Surd.create(primes.map((prime) => ({ radicand: BigInt(prime), coefficient: Rational.one }))));
  expect(sum.isDecimal).toBe(false);

  expectSame(parse('49.03508495253'), Logarithms.toBase(Value.exact(Rational.powerOfTen(99)), sum));
  expectSame(parse('1'), Logarithms.toBase(sum, sum));
});

// REQ-10, p. 63: a value of 0 or less; own choice Base: a base of 0 or less, or of 1.
test.each<[name: LogarithmFunction, args: string]>([
  ['Natural', '0'],
  ['Natural', '0.'],
  ['Natural', '-√2'],
  ['Common', '-1'],
  ['Common', '-1E-99'],
  ['ToBase', '0 2'],
  ['ToBase', '-π 2'],
  ['ToBase', '5 1'],
  ['ToBase', '5 1.'],
  ['ToBase', '1 1'],
  ['ToBase', '5 0'],
  ['ToBase', '5 -2'],
])('%s of %s is outside of the domain', (name, args) => {
  expectError('Domain', () => evaluate(name, args));
});

// REQ-10: a power of 1E100 or more.
test.each<[name: LogarithmFunction, exponent: string]>([
  ['PowerOfE', '231'],
  ['PowerOfE', '230.26'],
  ['PowerOfE', '1E99'],
  ['PowerOfTen', '100'],
  ['PowerOfTen', '100.'],
  ['PowerOfTen', '1E99'],
])('%s of %s overflows', (name, exponent) => {
  expectError('Overflow', () => evaluate(name, exponent));
});
