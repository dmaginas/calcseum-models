import { expect, test } from 'vitest';
import * as Arithmetic from './arithmetic';
import * as ComplexNumbers from './complex-numbers';
import { expectError, expectSame, parse } from './test-values';
import { Ti30xResult } from './ti30x-result';
import { Value } from './value';

/**
 * REQ-21: the arithmetic of complex values, their polar form, and the rows of a complex result (section Complex numbers
 * and Own choices of story 5 of ti30x-behaviour.md).
 */

const complex = (real: string, imaginary: string): Value => Value.complex(parse(real), parse(imaginary));

function expectComplex(real: string, imaginary: string, actual: Value): void {
  expect(actual.isComplex).toBe(true);
  expectSame(parse(real), actual.real);
  expectSame(parse(imaginary), actual.imaginaryValue);
}

/** Own choice Real result. */
test('an imaginary part of 0 leaves a real value', () => {
  const value = complex('2', '0');

  expect(value.isComplex).toBe(false);
  expectSame(parse('2'), value);
});

/** p. 59: (1+2i)(3−i) is 5+5i, (1+2i)÷(1−i) is −1/2+3/2 i, i·i is −1. */
test('the parts are calculated exactly', () => {
  expectComplex('4', '1', Arithmetic.add(complex('1', '2'), complex('3', '-1')));
  expectComplex('5', '5', Arithmetic.multiply(complex('1', '2'), complex('3', '-1')));
  expectComplex('-1/2', '3/2', Arithmetic.divide(complex('1', '2'), complex('1', '-1')));
  expectSame(parse('-1'), Arithmetic.multiply(Value.i, Value.i));
  expectComplex('5', '6', Arithmetic.conjugate(complex('5', '-6')));
});

/** Own choice Exact parts. */
test('a part that cannot be exact makes the other one decimal too', () => {
  const value = Arithmetic.add(parse('1/3'), Arithmetic.multiply(parse('0.5'), Value.i));

  expect(value.real.isDecimal && value.imaginaryValue.isDecimal).toBe(true);
});

/** Own choice Division by 0. */
test('a complex value divided by 0 is an error too', () => {
  expectError('DivisionByZero', () => Arithmetic.divide(complex('1', '1'), parse('0')));
});

/** p. 60, 61: 5∠π/2 is 5i; |3+4i| is 5; its angle in RADIAN is 0.927295218. */
test('the polar form has its parts', () => {
  expectComplex('0', '5', ComplexNumbers.polar(parse('5'), parse('π/2'), 'Radian'));
  expectSame(parse('5'), ComplexNumbers.abs(complex('3', '4')));
  expect(Ti30xResult.choose(ComplexNumbers.angle(complex('3', '4'), 'Radian'), true, false).shown.toText())
    .toBe('0.927295218');
  expectError('Domain', () => ComplexNumbers.polar(parse('-2'), parse('0'), 'Degree'));
});

/** Own choice Powers. */
test('a complex base takes only the exponents 2 and 3', () => {
  expectComplex('-2', '2', ComplexNumbers.power(complex('1', '1'), parse('3')));
  expectError('InvalidDataType', () => ComplexNumbers.power(complex('1', '1'), parse('4')));
  expectError('InvalidDataType', () => ComplexNumbers.realOnly(Value.i));
});

/** Own choices Shown row and r∠θ: the rows of complex results. */
test.each([
  ['0', '1', false, 'i'],
  ['0', '-1', false, '⁻i'],
  ['2', '-1', false, '2-i'],
  ['-1/2', '3/2', false, '⁻{1/2}+{3/2}i'],
  ['1', '√2', false, '1+√{2}i'],
  ['3', '4', true, '5∠53.13010235'],
])('the result with the parts %s and %s, polar %s, is %s', (real, imaginary, isPolar, row) => {
  const result = Ti30xResult.choose(complex(real, imaginary), true, false, isPolar ? 'Polar' : 'Rectangular', 'Degree');
  expect(result.shown.toText()).toBe(row);
});

/** Own choice Digits. */
test('◂▸≈ turns both parts at once', () => {
  expect(Ti30xResult.toggle(Ti30xResult.choose(complex('√2', '√2'), true, false)).shown.toText())
    .toBe('1.414213562+1.414213562i');
});
