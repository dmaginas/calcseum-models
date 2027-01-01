import { expect, test } from 'vitest';
import * as Powers from './powers';
import { Rational } from './rational';
import { expectError } from './test-values';
import type { Ti30xError } from './ti30x-error';
import { Ti30xNumber } from './ti30x-number';
import { Ti30xResult } from './ti30x-result';
import { Value } from './value';

/** The numbers of part A: 13 digits, the range, and the result text (sections Digits and Fractions). */

function parse(text: string): Rational {
  const [numerator = '', denominator = '1'] = text.split('/');
  return Rational.create(BigInt(numerator), BigInt(denominator));
}

// D8: ans keeps 13 digits, rounded with ties away from zero (own choice).
test.each<[numerator: number, denominator: number, mantissa: string, exponent: number]>([
  [2, 3, '6666666666667', -13],
  [-2, 3, '-6666666666667', -13],
  [1, 8, '125', -3],
  [5, 1, '5', 0],
])('%i/%i keeps 13 digits', (numerator, denominator, mantissa, exponent) => {
  const number = Ti30xNumber.fromRational(Rational.create(BigInt(numerator), BigInt(denominator)));

  expect(number.mantissa).toBe(BigInt(mantissa));
  expect(number.exponent).toBe(exponent);
});

test('D10 and the own choice beside D9: below 1E-99 is 0, from 1E100 on an overflow', () => {
  expect(Ti30xNumber.fromRational(Rational.powerOfTen(-100)).isZero).toBe(true);
  expect(Ti30xNumber.fromRational(Rational.powerOfTen(-99)).isZero).toBe(false);
  expect(Ti30xNumber.fromRational(Rational.powerOfTen(100).subtract(Rational.powerOfTen(87))).firstExponent).toBe(99);
  expectError('Overflow', () => Ti30xNumber.fromRational(Rational.powerOfTen(100)));
});

// Section Digits (p. 4, 8, 9; D7, D8); the scientific notation of small numbers is an own choice.
test.each([
  ['2/3', '0.666666667'],
  ['1/3000', '0.000333333'],
  ['1/30000', '0.000033333'],
  ['1/1000', '0.001'],
  ['10000000000', '1E10'],
  ['9999999999', '9999999999'],
  ['99999999995/10', '1E10'],
  ['-5/8', '-0.625'],
  ['667/10000000000000', '6.67E-11'],
  ['1/1000000000', '0.000000001'],
  ['1/10000000000', '1E-10'],
  ['0', '0'],
])('%s is shown as %s', (value, text) => {
  expect(Ti30xResult.formatDecimal(Ti30xNumber.fromRational(parse(value)).toRational())).toBe(text);
});

// Exact powers and roots stay rational; others get 13 digits (section Order of operations, Errors).
test.each<[base: string, exponent: string, result: string, isDecimal: boolean]>([
  ['4', '1/2', '2', false],
  ['8/27', '1/3', '2/3', false],
  ['-8', '1/3', '-2', false],
  ['2', '-2', '1/4', false],
  ['2', '1/2', '1414213562373/1000000000000', true],
  ['2', '3/2', '2828427124746/1000000000000', true],
])('%s to the power %s is %s', (base, exponent, result, isDecimal) => {
  const power = Powers.power(Value.exact(parse(base)), Value.exact(parse(exponent)));

  expect(power.number).toEqual(parse(result));
  expect(power.isDecimal).toBe(isDecimal);
});

test.each<[base: string, exponent: string, error: Ti30xError]>([
  ['0', '0', 'Domain'],
  ['0', '-1', 'DivisionByZero'],
  ['-8', '1/2', 'Domain'],
  ['10', '100', 'Overflow'],
  ['2', '65536', 'Overflow'],
])('%s to the power %s is the error %s', (base, exponent, error) => {
  expectError(error, () => Powers.power(Value.exact(parse(base)), Value.exact(parse(exponent))));
});

test('a very small power is 0 (D10), and ³√ of a decimal number stays decimal', () => {
  expect(Powers.power(Value.exact(parse('1/2')), Value.exact(parse('100000'))).number.isZero).toBe(true);
  const root = Powers.root(Value.exact(parse('3')), Value.decimal(parse('27')));
  expect(root.number).toEqual(parse('3'));
  expect(root.isDecimal).toBe(true);
});

/** The definition of the root, for values of every length: its power is not above the value, and that of one more is. */
test('the whole root of a number is right for every length and degree', () => {
  for (const degree of [2, 3, 5, 7, 49, 50]) {
    const exponent = BigInt(degree);
    for (let digits = 1; digits <= 400; digits += 7) {
      const root = 7n ** BigInt(digits) % (10n ** BigInt(Math.ceil(digits / 2))) + 2n;
      for (const value of [root ** exponent - 1n, root ** exponent, root ** exponent + 1n, 7n ** BigInt(digits), 1n]) {
        const found = Powers.integerRoot(value, degree);
        expect(found ** exponent <= value && (found + 1n) ** exponent > value, `${value}, ${degree}`).toBe(true);
      }
    }
  }
});
