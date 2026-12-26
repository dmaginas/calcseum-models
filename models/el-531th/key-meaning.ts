import { digitOf, type El531thKey } from './key';
import type { Memory } from './memories';
import { Symbol, type SymbolKind } from './symbol';

/** A key that changes the meaning of the next one. */
export type KeyPrefix = 'None' | 'SecondFunction' | 'Hyperbolic' | 'ArcHyperbolic' | 'Alpha' | 'Store' | 'Recall';

/**
 * The labels of the keys: what a key enters into the equation, alone or after a prefix. This is the normal mode with
 * decimal numbers; the number bases and the statistics come with story 7.
 */

const withoutSecondFunction = new Set<El531thKey>([
  'Digit2', 'Digit3', 'DecimalPoint', 'SquareRoot', 'Recall', 'Home', 'SetUp', 'AngularUnit', 'Reset', 'SecondFunction',
  'Left', 'Right', 'Down',
]);

/** The other keys have no second label, so 2ndF changes nothing. */
export const hasSecondFunction = (key: El531thKey): boolean => !withoutSecondFunction.has(key);

/**
 * False if a key has no effect while an equation is shown (el531th-behaviour.md, Own choices for story 4): in the normal
 * mode, x' and y' are the only keys without a meaning.
 */
export const hasMeaning = (prefix: KeyPrefix, key: El531thKey): boolean =>
  !(prefix === 'SecondFunction' && isEstimate(key));

/** The digit of a key; null for all other keys. */
export const findDigit = (key: El531thKey): number | null => digitOf(key) ?? null;

/** ▶BIN, ▶PEN, ▶OCT, ▶HEX, or ▶DEC after 2ndF. */
export const isBaseConversion = (key: El531thKey): boolean =>
  key === 'Divide' || key === 'Add' || key === 'Subtract' || key === 'Multiply' || key === 'Equals';

/** x' or y' after 2ndF. */
const isEstimate = (key: El531thKey): boolean => key === 'OpenParenthesis' || key === 'CloseParenthesis';

const symbols: Partial<Record<KeyPrefix, Partial<Record<El531thKey, SymbolKind>>>> = {
  None: {
    Add: 'Add', Subtract: 'Subtract', Multiply: 'Multiply', Divide: 'Divide', OpenParenthesis: 'Open',
    CloseParenthesis: 'Close', Pi: 'Pi', Sine: 'Sine', Cosine: 'Cosine', Tangent: 'Tangent', Power: 'Power',
    SquareRoot: 'SquareRoot', Square: 'Square', Cube: 'Cube', Logarithm: 'CommonLogarithm',
    NaturalLogarithm: 'NaturalLogarithm',
  },
  SecondFunction: {
    Sine: 'ArcSine', Cosine: 'ArcCosine', Tangent: 'ArcTangent', Power: 'Root', Square: 'Reciprocal', Cube: 'CubeRoot',
    Logarithm: 'PowerOfTen', NaturalLogarithm: 'Exponential', Digit4: 'Factorial', Digit5: 'Combinations',
    Digit6: 'Permutations', Store: 'Comma',
  },
  Hyperbolic: { Sine: 'HyperbolicSine', Cosine: 'HyperbolicCosine', Tangent: 'HyperbolicTangent' },
  ArcHyperbolic: { Sine: 'ArcHyperbolicSine', Cosine: 'ArcHyperbolicCosine', Tangent: 'ArcHyperbolicTangent' },
};

/** The operation, parenthesis, or function of a key that `hasMeaning`; null for all other keys. */
export const findSymbol = (prefix: KeyPrefix, key: El531thKey): SymbolKind | null => symbols[prefix]?.[key] ?? null;

const memories: Partial<Record<El531thKey, Memory>> = {
  Power: 'A', SquareRoot: 'B', Square: 'C', Cube: 'D', Logarithm: 'E', NaturalLogarithm: 'F', Recall: 'X', Store: 'Y',
  MemoryAdd: 'M',
};

/** The memory of a key after ALPHA, RCL, or STO. Nothing can be stored in ANS. */
export function findMemory(prefix: KeyPrefix, key: El531thKey): Memory | null {
  if (key === 'Equals' && (prefix === 'Alpha' || prefix === 'Recall')) {
    return 'Answer';
  }

  return memories[key] ?? null;
}

/** What ALPHA or RCL enters or shows: a memory; null for all other keys. */
export function findStoredValue(prefix: KeyPrefix, key: El531thKey): Symbol | null {
  const memory = findMemory(prefix, key);
  return memory === null ? null : new Symbol('Memory', { memory });
}

/** The keys with a label of the statistics: n, Σxy … σy on the digits, Σx, Σx², a, b, c, and r. */
const statisticsLabels = new Set<El531thKey>([
  'Digit0', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'DecimalPoint',
  'ChangeSign', 'OpenParenthesis', 'CloseParenthesis', 'Multiply', 'Divide',
]);

/**
 * True if ALPHA before this key has no effect: it chooses a statistics value in the normal mode, or a logical operation
 * with decimal numbers.
 */
export const hasUnusedAlphaLabel = (key: El531thKey): boolean => statisticsLabels.has(key)
  || key === 'Hyperbolic' || key === 'Sine' || key === 'Cosine' || key === 'Tangent' || key === 'Pi';
