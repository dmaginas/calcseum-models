import { expect, test } from 'vitest';
import * as BitwiseLogic from './bitwise-logic';
import { Texts } from './items';
import * as NumberBases from './number-base';
import { Rational } from './rational';
import { expectError, parse } from './test-values';
import { Value } from './value';

/**
 * REQ-20: the range and the two's complement of HEX, BIN, and OCT, and the operators of LOGIC (Own choices of story
 * 24).
 */

/** p. 53, 54 and own choice Range: both limits of each base are read and written. */
test.each([
  ['Hexadecimal', '2540BE3FF', '9999999999'],
  ['Hexadecimal', 'FDABF41C01', '-9999999999'],
  ['Hexadecimal', 'FFFFFFFF01', '-255'],
  ['Octal', '3777777777', '536870911'],
  ['Octal', '4000000000', '-536870912'],
  ['Binary', '111111111', '511'],
  ['Binary', '1000000000', '-512'],
  ['Binary', '1111110101', '-11'],
  ['Binary', '0', '0'],
] as const)('in %s, %s is %s', (base, digits, number) => {
  expect(NumberBases.read(base, digits)).toBe(BigInt(number));
  expect(NumberBases.write(base, BigInt(number))).toBe(digits);
});

/** Own choice Outside the range: the first number beyond each limit. */
test.each([
  ['Hexadecimal', 10_000_000_000],
  ['Octal', 536_870_912],
  ['Binary', 512],
] as const)('in %s, %i is an overflow', (base, number) => {
  const below = base === 'Hexadecimal' ? -number : -number - 1;
  expectError('Overflow', () => NumberBases.write(base, BigInt(number)));
  expectError('Overflow', () => NumberBases.write(base, BigInt(below)));
});

/**
 * Own choices Range and Digits: typed hexadecimal numbers between the limits, 11 digits, zeros before a number, and a
 * wrong digit.
 */
test('typed digits are checked', () => {
  expectError('Overflow', () => NumberBases.read('Hexadecimal', '2540BE400'));
  expectError('Overflow', () => NumberBases.read('Hexadecimal', 'FDABF41C00'));
  expectError('Overflow', () => NumberBases.read('Binary', '11111111111'));
  expectError('Syntax', () => NumberBases.read('Binary', '111111111112'));
  expectError('Syntax', () => NumberBases.read('Octal', '8'));
  expect(NumberBases.read('Binary', '000000000001')).toBe(1n);
  expect(NumberBases.read('Hexadecimal', '00')).toBe(0n);
});

/** p. 53: each operator for all pairs of two bits with a sign, against the operators of `number`. */
test('the operators work bit by bit', () => {
  const valueOf = (number: number) => Value.exact(Rational.fromInteger(number));
  const numberOf = (value: Value) => Number(value.number.numerator);
  for (let a = -8; a < 8; a++) {
    expect(numberOf(BitwiseLogic.complement(Texts.not, valueOf(a), true))).toBe(~a);
    expect(numberOf(BitwiseLogic.complement(Texts.twosComplement, valueOf(a), true))).toBe(0 - a);
    for (let b = -8; b < 8; b++) {
      const combine = (sign: string) => numberOf(BitwiseLogic.combine(sign, valueOf(a), valueOf(b), true));
      expect(combine(Texts.and)).toBe(a & b);
      expect(combine(Texts.or)).toBe(a | b);
      expect(combine(Texts.xor)).toBe(a ^ b);
      expect(combine(Texts.xnor)).toBe(~(a ^ b));
      expect(combine(Texts.nand)).toBe(~(a & b));
    }
  }
});

/** Own choice Logic: a root is not whole, and a decimal operand makes the result decimal. */
test('the operands of LOGIC are whole', () => {
  expectError('Domain', () => BitwiseLogic.complement(Texts.not, parse('√2'), true));
  expectError('Domain', () => BitwiseLogic.combine(Texts.and, parse('1'), parse('1/2'), false));
  expect(BitwiseLogic.combine(Texts.and, parse('3.0'), parse('1'), true).isDecimal).toBe(true);
});
