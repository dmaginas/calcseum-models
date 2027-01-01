import { expect } from 'vitest';
import { Surd } from './forms';
import { Rational } from './rational';
import { type Ti30xError, Ti30xException } from './ti30x-error';
import { Value } from './value';

/**
 * Values for the tests of the mathematics, written as `1/2`, `-√3/2`, `5π/6`; one with a point or an E is a decimal
 * number.
 */

export function expectError(error: Ti30xError, action: () => unknown): void {
  let thrown: unknown = null;
  try {
    action();
  } catch (exception) {
    thrown = exception;
  }

  expect(thrown).toBeInstanceOf(Ti30xException);
  expect((thrown as Ti30xException).error).toBe(error);
}

/** The kind of the value and its 13 digits, or its fraction. */
export function expectSame(expected: Value, actual: Value): void {
  expect(describeValue(actual)).toEqual(describeValue(expected));
}

const describeValue = (value: Value) => ({
  number: value.number.toString(),
  isDecimal: value.isDecimal,
  form: value.form?.constructor.name ?? null,
});

export function parse(text: string): Value {
  if (text.includes('.') || text.includes('E')) {
    return Value.decimal(parseDecimal(text));
  }

  const [above = '', below = '1'] = text.split('/');
  const denominator = BigInt(below);
  const sign = above.search(/[√π]/);
  if (sign < 0) {
    return Value.exact(Rational.create(BigInt(above), denominator));
  }

  const before = above.slice(0, sign);
  const factor = Rational.create(BigInt(before === '' || before === '-' ? `${before}1` : before), denominator);
  return above[sign] === 'π'
    ? Value.ofPi(factor)
    : Value.ofSurd(Surd.create([{ radicand: BigInt(above.slice(sign + 1)), coefficient: factor }]));
}

export function parseDecimal(text: string): Rational {
  const [digits = '', exponent = '0'] = text.split('E');
  const [whole = '', decimals = ''] = digits.split('.');
  return Rational.fromInteger(BigInt(`${whole}${decimals}`))
    .multiply(Rational.powerOfTen(Number(exponent) - decimals.length));
}
