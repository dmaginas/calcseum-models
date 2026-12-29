import type { NumberBase } from './display';
import { type Cfx400Key, digitOf } from './key';

/** The four operations and the two powers of the scientific calculator. */
export type Operation = 'Add' | 'Subtract' | 'Multiply' | 'Divide' | 'Power' | 'Root';

/** The functions of the number shown. */
export type NumberFunction =
  | 'Reciprocal' | 'Factorial' | 'SquareRoot' | 'Square' | 'CommonLogarithm' | 'PowerOfTen' | 'NaturalLogarithm'
  | 'Exponential' | 'Sine' | 'ArcSine' | 'Cosine' | 'ArcCosine' | 'Tangent' | 'ArcTangent';

/** What a calculator key does at home, in F1, or in F2 (cfx400-behaviour.md, Calculator keys). */
export type KeyFunction =
  | Operation | NumberFunction
  | 'Digit' | 'Point' | 'Equals' | 'ChangeSign' | 'Exponent' | 'Pi' | 'OpenBracket' | 'CloseBracket' | 'Percent'
  | 'MemoryRecall' | 'MemoryIn' | 'MemoryAdd' | 'MemorySubtract' | 'Degrees' | 'Radians' | 'Grads'
  | 'ToDecimal' | 'ToSexagesimal';

type CalculatorKey = Exclude<Cfx400Key, 'B' | 'C' | 'L' | 'A'>;

/** F1 and F2 of each key (p. 8). */
const shifted: Record<CalculatorKey, readonly [f1: KeyFunction, f2: KeyFunction]> = {
  Digit7: ['ChangeSign', 'ChangeSign'], // One label above the key: F1 and F2.
  Digit8: ['Reciprocal', 'Factorial'],
  Digit9: ['SquareRoot', 'Square'],
  Divide: ['MemoryRecall', 'Degrees'],
  Digit4: ['CommonLogarithm', 'PowerOfTen'],
  Digit5: ['NaturalLogarithm', 'Exponential'],
  Digit6: ['Power', 'Root'],
  Multiply: ['MemoryIn', 'Radians'],
  Digit1: ['Sine', 'ArcSine'],
  Digit2: ['Cosine', 'ArcCosine'],
  Digit3: ['Tangent', 'ArcTangent'],
  Subtract: ['MemorySubtract', 'Grads'],
  Digit0: ['ToDecimal', 'ToSexagesimal'],
  Point: ['Exponent', 'Pi'],
  Equals: ['OpenBracket', 'CloseBracket'],
  Add: ['MemoryAdd', 'Percent'],
};

/** The function of a calculator key, not of a button, in a position (p. 8). */
export function findKeyFunction(key: CalculatorKey, position: 'Home' | 'F1' | 'F2'): KeyFunction {
  if (position !== 'Home') {
    return shifted[key][position === 'F1' ? 0 : 1];
  }

  switch (key) {
    case 'Point': case 'Add': case 'Subtract': case 'Multiply': case 'Divide': case 'Equals':
      return key;
    default:
      return 'Digit';
  }
}

export type BaseNOperation = 'Add' | 'Subtract' | 'Multiply' | 'Divide' | 'And' | 'Or' | 'Xor';

/**
 * What a calculator key does in the base-n mode (p. 11): a digit from 0 to 15, an operation, a base, or nothing. The point,
 * EXP in INV, and the digits of no base do nothing (own choice).
 */
export type BaseNFunction = number | BaseNOperation | NumberBase | 'Equals' | 'Negate' | 'None';

const inverse: Record<CalculatorKey, BaseNFunction> = {
  Digit7: 'Dec', Digit8: 'Bin', Digit9: 'Oct', Divide: 'Hex',
  Digit4: 0xe, Digit5: 0xf, Digit6: 'Xor', Multiply: 'And',
  Digit1: 0xb, Digit2: 0xc, Digit3: 0xd, Subtract: 'Negate',
  Digit0: 0xa, Point: 'None', Equals: 'Equals', Add: 'Or', // The point is EXP.
};

/** The function of a calculator key at home or in INV (cfx400-behaviour.md, Calculator keys). */
export function findBaseNFunction(key: CalculatorKey, position: 'Home' | 'Inv'): BaseNFunction {
  if (position === 'Inv') {
    return inverse[key];
  }

  switch (key) {
    case 'Add': case 'Subtract': case 'Multiply': case 'Divide': case 'Equals':
      return key;
    default:
      return digitOf(key) ?? 'None';
  }
}
