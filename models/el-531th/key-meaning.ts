import { Ending } from './calculation';
import { digitOf, type El531thKey } from './key';
import type { Memory } from './memories';
import { NumberBase } from './number-base';
import { Statistics } from './statistics';
import type { StatisticsMode, StatisticsValue } from './statistics-mode';
import { Symbol, type SymbolKind } from './symbol';

/** A key that changes the meaning of the next one. */
export type KeyPrefix = 'None' | 'SecondFunction' | 'Hyperbolic' | 'ArcHyperbolic' | 'Alpha' | 'Store' | 'Recall';

/**
 * What the calculator works with: it decides what many keys mean. `base` is null with decimal numbers, `statistics` in
 * the normal mode; at most one of the two is not null.
 */
export interface CalculatorMode {
  readonly base: NumberBase | null;
  readonly statistics: StatisticsMode | null;
}

// The labels of the keys: what a key enters into the equation, alone or after a prefix.

const withoutSecondFunction = new Set<El531thKey>([
  'Digit2', 'Digit3', 'DecimalPoint', 'SquareRoot', 'Recall', 'Home', 'SetUp', 'AngularUnit', 'Reset', 'SecondFunction',
  'Left', 'Right', 'Down',
]);

/** The other keys have no second label, so 2ndF changes nothing. */
export const hasSecondFunction = (key: El531thKey): boolean => !withoutSecondFunction.has(key);

const keysWithSecondFunctionInABase = new Set<El531thKey>(['OnClear', 'Mode', 'ChangeSign', 'Delete', 'Up', 'MemoryAdd']);

const keysWithoutMeaningInABase = new Set<El531thKey>([
  'DecimalPoint', 'Exponent', 'Fraction', 'Sexagesimal', 'AngularUnit',
]);

/**
 * False if a key has no effect in this mode while an equation is shown (el531th-behaviour.md, Own choices for story 6 and
 * story 4).
 */
export function hasMeaning(mode: CalculatorMode, prefix: KeyPrefix, key: El531thKey): boolean {
  if (mode.base === null) {
    return hasDecimalMeaning(mode.statistics, prefix, key);
  }

  if ((prefix === 'Alpha' || prefix === 'Store' || prefix === 'Recall') && findMemory(mode, prefix, key) !== null) {
    return true;
  }

  if (prefix === 'SecondFunction' && hasSecondFunction(key)) {
    return findBaseConversion(key) !== null || keysWithSecondFunctionInABase.has(key);
  }

  return findHexadecimalDigit(key) !== null ? findDigit(mode.base, key) !== null : !keysWithoutMeaningInABase.has(key);
}

/** In the normal mode, x' and y' are the only keys without a meaning. In the statistics, those for bases have none. */
function hasDecimalMeaning(statistics: StatisticsMode | null, prefix: KeyPrefix, key: El531thKey): boolean {
  if (prefix === 'SecondFunction') {
    return findEstimate(key) !== null
      ? statistics !== null && statistics !== 'SingleVariable'
      : statistics === null || findBaseConversion(key) === null;
  }

  const label = prefix === 'Alpha' || prefix === 'Recall' ? statisticsLabels[key] : undefined;
  return statistics === null || label === undefined || Statistics.has(statistics, label);
}

const letterDigits: Partial<Record<El531thKey, number>> = {
  Power: 10, SquareRoot: 11, Square: 12, Cube: 13, Logarithm: 14, NaturalLogarithm: 15,
};

const findHexadecimalDigit = (key: El531thKey): number | null => digitOf(key) ?? letterDigits[key] ?? null;

/**
 * The digit of a key; null for all other keys and for a digit that the base does not have. `base` is null with decimal
 * numbers.
 */
export function findDigit(base: NumberBase | null, key: El531thKey): number | null {
  const digit = findHexadecimalDigit(key);
  return digit !== null && digit < (base?.radix ?? 10) ? digit : null;
}

const baseConversions: Partial<Record<El531thKey, Ending>> = {
  Divide: new Ending('ConvertBase', { base: NumberBase.binary }),
  Add: new Ending('ConvertBase', { base: NumberBase.pental }),
  Subtract: new Ending('ConvertBase', { base: NumberBase.octal }),
  Multiply: new Ending('ConvertBase', { base: NumberBase.hexadecimal }),
  Equals: new Ending('ConvertBase'),
};

/** ▶BIN, ▶PEN, ▶OCT, ▶HEX, or ▶DEC after 2ndF; null for all other keys. */
export const findBaseConversion = (key: El531thKey): Ending | null => baseConversions[key] ?? null;

const estimates: Partial<Record<El531thKey, Ending>> = {
  OpenParenthesis: new Ending('EstimateX'), CloseParenthesis: new Ending('EstimateY'),
};

/** x' or y' after 2ndF; null for all other keys. */
export const findEstimate = (key: El531thKey): Ending | null => estimates[key] ?? null;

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

/** The logical operations, which need no ALPHA in a base. */
const logicalSymbols: Partial<Record<El531thKey, SymbolKind>> = {
  Hyperbolic: 'Not', Sine: 'And', Cosine: 'Or', Tangent: 'Xor', Pi: 'Xnor',
};

/** The operation, parenthesis, or function of a key that `hasMeaning`; null for all other keys. */
export function findSymbol(mode: CalculatorMode, prefix: KeyPrefix, key: El531thKey): SymbolKind | null {
  if (prefix === 'None') {
    if (mode.statistics !== null && key === 'Store') {
      return 'Comma'; // (x,y)
    }

    if (mode.base !== null) {
      if (findDigit(mode.base, key) !== null) {
        return null;
      }

      const logical = logicalSymbols[key];
      if (logical !== undefined) {
        return logical;
      }
    }
  }

  return symbols[prefix]?.[key] ?? null;
}

const memories: Partial<Record<El531thKey, Memory>> = {
  Power: 'A', SquareRoot: 'B', Square: 'C', Cube: 'D', Logarithm: 'E', NaturalLogarithm: 'F', Recall: 'X', Store: 'Y',
  MemoryAdd: 'M',
};

/** The memory of a key after ALPHA, RCL, or STO. Nothing can be stored in ANS, and the statistics have only this one. */
export function findMemory(mode: CalculatorMode, prefix: KeyPrefix, key: El531thKey): Memory | null {
  if (key === 'Equals' && (prefix === 'Alpha' || prefix === 'Recall')) {
    return 'Answer';
  }

  return mode.statistics === null ? memories[key] ?? null : null;
}

/** What ALPHA or RCL enters or shows: a memory or a value of the statistics; null for all other keys. */
export function findStoredValue(mode: CalculatorMode, prefix: KeyPrefix, key: El531thKey): Symbol | null {
  const memory = findMemory(mode, prefix, key);
  if (memory !== null) {
    return new Symbol('Memory', { memory });
  }

  const statistic = mode.statistics === null ? undefined : statisticsLabels[key];
  return statistic === undefined ? null : new Symbol('Statistics', { statistic });
}

/** The labels for the statistics, also where the mode does not have this value. */
const statisticsLabels: Partial<Record<El531thKey, StatisticsValue>> = {
  Digit0: 'Count', Digit1: 'SumXY', Digit2: 'SumY', Digit3: 'SumYSquared', Digit4: 'MeanX', Digit5: 'SampleDeviationX',
  Digit6: 'PopulationDeviationX', Digit7: 'MeanY', Digit8: 'SampleDeviationY', Digit9: 'PopulationDeviationY',
  DecimalPoint: 'SumX', ChangeSign: 'SumXSquared', OpenParenthesis: 'CoefficientA', CloseParenthesis: 'CoefficientB',
  Multiply: 'CoefficientC', Divide: 'Correlation',
};

/**
 * True if ALPHA before this key has no effect: it chooses a statistics value in the normal mode, or a logical operation
 * with decimal numbers. In a base, these operations need no ALPHA, and it changes nothing.
 */
export const hasUnusedAlphaLabel = (mode: CalculatorMode, key: El531thKey): boolean =>
  statisticsLabels[key] !== undefined || (mode.base === null && logicalSymbols[key] !== undefined);
