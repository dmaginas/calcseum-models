import type { El531thNumber } from './el531th-number';

/** The sub-modes of the statistics, in the order of their digits in the menu. */
export const statisticsModes = [
  /** SD: only x. */
  'SingleVariable',
  /** LINE: y = a + bx */
  'Linear',
  /** QUAD: y = a + bx + cx² */
  'Quadratic',
  /** EXP: y = a·e^(bx) */
  'Exponential',
  /** LOG: y = a + b·ln x */
  'Logarithmic',
  /** PWR: y = a·x^b */
  'Power',
  /** INV: y = a + b/x */
  'Inverse',
] as const;

export type StatisticsMode = (typeof statisticsModes)[number];

/** What the statistics calculate from the data. */
export const statisticsValues = [
  // Those of x and n come first: SD has only them.
  'Count', 'MeanX',
  /** sx, with n − 1. */
  'SampleDeviationX',
  /** σx, with n. */
  'PopulationDeviationX',
  'SumX', 'SumXSquared',
  'MeanY', 'SampleDeviationY', 'PopulationDeviationY', 'SumY', 'SumYSquared', 'SumXY',
  /** r */
  'Correlation',
  /** a */
  'CoefficientA',
  /** b */
  'CoefficientB',
  /** c, only in QUAD. */
  'CoefficientC',
] as const;

export type StatisticsValue = (typeof statisticsValues)[number];

/** The part of a data set that an item holds. `Frequency` is N. */
export type DataItemKind = 'X' | 'Y' | 'Frequency';

/** An item of the data, as the display shows it. `set` is the number of its data set, from 1. */
export class DataItem {
  readonly kind: DataItemKind;
  readonly set: number;
  readonly value: El531thNumber;

  constructor(kind: DataItemKind, set: number, value: El531thNumber) {
    this.kind = kind;
    this.set = set;
    this.value = value;
  }

  /** The name in the upper line: X2, Y2, or N2. */
  get name(): string {
    return `${this.kind === 'Frequency' ? 'N' : this.kind}${this.set}`;
  }
}

/** Why data are rejected. The number is that of the error. */
export const DataError = {
  /** Too few or too many values. */
  WrongCount: 1,
  /** The formula cannot convert the value, or the frequency is not a whole number from 1 on. */
  Unsuitable: 2,
  /** More than 100 items. */
  TooMany: 3,
} as const;

export type DataError = (typeof DataError)[keyof typeof DataError];
