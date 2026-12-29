import { expect, test } from 'vitest';
import { DivideByZeroError, OverflowError } from './arithmetic-error';
import { Cfx400Number } from './cfx400-number';

/**
 * The numbers of the engine, with the cases of `Cfx400NumberTests` of the C# tests. Decided 2026-12-28: 12 digits inside,
 * rounded with ties away from zero; 8 shown and cut.
 */

const create = (mantissa: number, exponent: number) => Cfx400Number.create(BigInt(mantissa), exponent);

/** Source: own choice, decided 2026-12-28: 12 digits, a tie away from zero. */
test.each([
  [1234567890125n, 1234567890130n], // A tie of the 13th digit goes away from zero.
  [-1234567890125n, -1234567890130n],
  [1234567890124n, 1234567890120n],
  [9999999999995n, 10000000000000n],
])('%d rounds to %d', (value, expected) => {
  expect(Cfx400Number.fromInteger(value)).toEqual(Cfx400Number.fromInteger(expected));
});

/** Source: own choice, decided 2026-12-28: each result is rounded to 12 digits; `2÷3×3=` shows `2.`. */
test('a fraction is rounded once', () => {
  // 2 ÷ 3 = 0.666666666667, and × 3 gives 2.000000000001, which is 2 with 12 digits.
  const twoThirds = Cfx400Number.round(2n, 3n);
  expect(twoThirds).toEqual(create(666_666_666_667, -12));
  expect(twoThirds.multiply(create(3, 0))).toEqual(create(2, 0));
});

/** Source: own choice: from 10^100 on an error, below 10^-99 zero. */
test('the range ends at 10^100', () => {
  expect(() => create(1, 100)).toThrow(OverflowError);
  expect(() => create(-1, 100)).toThrow(OverflowError);
  expect(() => create(999_999_999_999, 88).multiply(create(10, 0))).toThrow(OverflowError);
  expect(create(999_999_999_999, 88).magnitude).toBe(99);
  expect(create(9, -100)).toEqual(Cfx400Number.zero);
  expect(create(1, -99).magnitude).toBe(-99);
  expect(() => Cfx400Number.one.divide(Cfx400Number.zero)).toThrow(DivideByZeroError);
});

/**
 * Source: manual A p. 9: normal from 10^-2 to below 10^8; else 8 digits and an exponent. Own choice: 0.01 is normal;
 * decided 2026-12-28: cut, not rounded.
 */
test.each([
  [0, 0, '0.', ''],
  [1, -2, '0.01', ''],
  [99_999_999_999, -13, '9.9999999', '-03'],
  [999_999_999_999, -4, '99999999.', ''],
  [1, 8, '1.', '08'],
  [-123_456_789_012, 88, '-1.2345678', '99'],
  [1, -99, '1.', '-99'],
  [-5, -1, '-0.5', ''],
])('%d × 10^%d is shown as %s with %s', (mantissa, exponent, digits, shownExponent) => {
  expect(create(mantissa, exponent).format()).toEqual({ digits, exponent: shownExponent });
});
