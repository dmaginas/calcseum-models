import { Texts } from './items';
import * as NumberBases from './number-base';
import { Rational } from './rational';
import { Ti30xException } from './ti30x-error';
import { Value } from './value';

/**
 * The operators of the tab LOGIC on whole numbers, whose negative ones count as their two's complement without an end
 * (p. 53, 54; Own choices of story 24: Logic).
 */

/**
 * and, or, xor, xnor, or nand of two real values.
 * @param isLimited In DEC, operands and results have the range of HEX.
 * @throws Ti30xException Domain for an operand that is not whole, or Overflow.
 */
export function combine(sign: string, left: Value, right: Value, isLimited: boolean): Value {
  const a = wholeOf(left, isLimited);
  const b = wholeOf(right, isLimited);
  return resultOf(combineNumbers(sign, a, b), left.isDecimal || right.isDecimal, isLimited);
}

function combineNumbers(sign: string, a: bigint, b: bigint): bigint {
  switch (sign) {
    case Texts.and: return a & b;
    case Texts.nand: return ~(a & b);
    case Texts.or: return a | b;
    case Texts.xor: return a ^ b;
    case Texts.xnor: return ~(a ^ b);
    default: throw new RangeError(`${sign} is no operator of LOGIC`);
  }
}

/**
 * not( is −n−1, and 2's( is −n.
 * @param isLimited In DEC, operands and results have the range of HEX.
 * @throws Ti30xException Domain for an operand that is not whole, or Overflow.
 */
export function complement(name: string, value: Value, isLimited: boolean): Value {
  const number = wholeOf(value, isLimited);
  return resultOf(name === Texts.not ? ~number : -number, value.isDecimal, isLimited);
}

function wholeOf(value: Value, isLimited: boolean): bigint {
  if (value.form !== null || !value.number.isWhole) {
    throw new Ti30xException('Domain');
  }

  return check(value.number.numerator, isLimited);
}

const resultOf = (number: bigint, isDecimal: boolean, isLimited: boolean): Value =>
  Value.of(Rational.fromInteger(check(number, isLimited)), isDecimal);

function check(number: bigint, isLimited: boolean): bigint {
  if (isLimited && !NumberBases.holds('Hexadecimal', number)) {
    throw new Ti30xException('Overflow');
  }

  return number;
}
