import { describe, expect, test } from 'vitest';
import { OverflowError } from './arithmetic-error';
import { El531thNumber } from './el531th-number';
import { NumberBase } from './number-base';

/**
 * REQ-20 of epic-sharp-el531th without keys, ported from the C# tests `NumberBaseTests` of Calcseum; those by keys are in
 * `el531th-calculator.test.ts`. [16] is a table of the manual, and "own choice" a case of the section Own choices for
 * story 6 in el531th-behaviour.md.
 */
const bases = {
  BIN: NumberBase.binary, PEN: NumberBase.pental, OCT: NumberBase.octal, HEX: NumberBase.hexadecimal,
};

type Name = keyof typeof bases;

/** Table [16], directly at the limits: a number and its digits belong together in both directions. */
test.each<[name: Name, value: bigint, digits: string]>([
  ['BIN', -512n, '1000000000'],
  ['BIN', -1n, '1111111111'],
  ['BIN', 0n, '0'],
  ['BIN', 511n, '111111111'],
  ['PEN', -4_882_812n, '2222222223'],
  ['PEN', -1n, '4444444444'],
  ['PEN', 4_882_812n, '2222222222'],
  ['OCT', -536_870_912n, '4000000000'],
  ['OCT', -1n, '7777777777'],
  ['OCT', 536_870_911n, '3777777777'],
  ['HEX', -9_999_999_999n, 'FDABF41C01'],
  ['HEX', -1n, 'FFFFFFFFFF'],
  ['HEX', 9_999_999_999n, '2540BE3FF'],
])('the digits at the limits: %s %s is %s', (name, value, digits) => {
  const base = bases[name];
  const number = El531thNumber.create(value, 0);
  expect(base.format(number)).toBe(digits);
  expect(base.read(digits)).toEqual(number);
  expect(base.read(`000${digits}`)).toEqual(number);
  expect(base.convert(number)).toEqual(number);
});

/** Table [16]: one beyond each limit. HEX is the only base with a gap between its numbers. */
describe('numbers outside the range are rejected', () => {
  test.each(Object.values(bases))('$name', (base) => {
    expect(() => base.convert(El531thNumber.create(base.largest + 1n, 0))).toThrow(OverflowError);
    expect(() => base.convert(El531thNumber.create(base.smallest - 1n, 0))).toThrow(OverflowError);
    expect(() => base.convert(El531thNumber.create(1, 99))).toThrow(OverflowError);
    expect(() => base.read('10000000000')).toThrow(OverflowError);
  });

  test('the gap of HEX', () => {
    expect(() => bases.HEX.read('2540BE400')).toThrow(OverflowError);
    expect(() => bases.HEX.read('FDABF41C00')).toThrow(OverflowError);
  });
});

/** Own choice: toward 0, and at most 2 units of the 14th digit below a whole number count as this one. */
test.each<[significand: bigint, power: number, expected: bigint]>([
  [35n, -1, 3n],
  [-35n, -1, -3n],
  [29_999_999_999_998n, -13, 3n],
  [29_999_999_999_997n, -13, 2n],
  [-29_999_999_999_998n, -13, -3n],
  [30_000_000_000_002n, -13, 3n],
  [99_999_999_999_980n, -14, 1n],
  [99_999_999_999_979n, -14, 0n],
  [99_999_999_999_980n, -13, 10n],
  [99_999_999_999_999n, -15, 0n],
  [1n, -99, 0n],
  [0n, 0, 0n],
  [12_345_678_901_234n, 0, 12_345_678_901_234n],
  [5n, 14, 500_000_000_000_000n],
])('%s × 10^%i is cut to %s', (significand, power, expected) => {
  expect(NumberBase.cut(El531thNumber.create(significand, power))).toBe(expected);
});

/** Own choice: the sign of a number that is typed, also at the limits [16]. */
test.each<[name: Name, digits: string, expected: string]>([
  ['BIN', '111', '1111111001'],
  ['BIN', '1000000000', '1000000000'],
  ['BIN', '0', '0'],
  ['PEN', '2222222223', '2222222222'],
  ['OCT', '4000000000', '4000000000'],
  ['HEX', '2540BE3FF', 'FDABF41C01'],
  ['HEX', '2540BE400', '2540BE400'],
])('NEG changes the digits in %s: %s to %s', (name, digits, expected) => {
  expect(bases[name].negateDigits(digits)).toBe(expected);
});
