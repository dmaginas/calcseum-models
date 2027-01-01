import * as Powers from './powers';
import { Rational } from './rational';
import { type Point, Regression } from './regression';
import { StatisticsKind } from './statistics-kind';
import { Ti30xException } from './ti30x-error';
import { Value } from './value';

/** A value of StatVars, or one of the functions x′( and y′( among them. */
export class StatValue {
  /** The name as the guidebook writes it; it stands in an entry as `EntrySymbol.ofStatistics`. */
  readonly name: string;

  /** The value with its 13 digits; null for Error, and for a function. */
  readonly number: Rational | null;

  /** S or σ, which is shown with 10 digits, as a result (section Digits of the values in StatVars). */
  readonly isDeviation: boolean;

  constructor(name: string, number: Rational | null, isDeviation = false) {
    this.name = name;
    this.number = number;
    this.isDeviation = isDeviation;
  }

  get isFunction(): boolean {
    return this.name === Statistics.estimateX || this.name === Statistics.estimateY;
  }
}

/**
 * The statistics of one or two lists, also with frequencies, and the values of a regression (sections Statistics and
 * Regressions, Own choices of story 16). It knows no keys and no screen. All sums are exact fractions; only S, σ, and r
 * take a root, and each value is rounded once. The equations are in `Regression`.
 */
export class Statistics {
  static readonly count = 'n';

  /** The mean of x, x with a combining bar: two characters that take one place on the screen. */
  static readonly meanX = 'x\u0304';

  /** The mean of y, one character. */
  static readonly meanY = '\u0233';

  /** `x′(`: x for a y of the equation of the regression. */
  static readonly estimateX = 'x′(';

  /** `y′(`: y for an x of this equation. */
  static readonly estimateY = 'y′(';

  /** The values in the order of StatVars. */
  readonly values: readonly StatValue[];

  /** The equation of x′( and y′(; null after 1-VAR STATS. */
  readonly #regression: Regression | null;

  private constructor(values: readonly StatValue[], regression: Regression | null = null) {
    this.values = values;
    this.#regression = regression;
  }

  /** The numbers of `values`, from which `restore` makes the same statistics again. */
  get numbers(): readonly (Rational | null)[] {
    return this.values.map((value) => value.number);
  }

  /** A value of StatVars, or x′( or y′(, has this name. */
  static isName(name: string): boolean {
    return StatisticsKind.all().some((kind) => kind.sample.values.some((value) => value.name === name));
  }

  /**
   * The statistics that were kept, without the lists they come from.
   * @param title The title of StatVars, which names the calculation, `2-Var:L1,L2,1`.
   * @param numbers Those of `numbers`, each of at most 13 digits.
   * @returns Null if no calculation has this title, or it has other numbers: more, fewer, or Error where none can be.
   */
  static restore(title: string, numbers: readonly (Rational | null)[]): Statistics | null {
    const kind = StatisticsKind.all().find((one) => one.hasTitle(title));
    if (kind === undefined || kind.sample.values.length !== numbers.length
      || kind.sample.values.some((value, i) => (numbers[i] === null ? !kind.canMiss(value) : value.isFunction))) {
      return null;
    }

    return new Statistics(
      kind.sample.values.map((value, i) => new StatValue(value.name, numbers[i]!, value.isDeviation)),
      kind.sample.#regression);
  }

  /**
   * 1-VAR STATS.
   * @param frequencies How often each element counts; null for ONE.
   * @throws Ti30xException Dimension mismatch, Frequency, Statistics, or Overflow.
   */
  static ofOne(x: readonly Rational[], frequencies: readonly Rational[] | null = null): Statistics {
    const points = pointsOf(x, x, frequencies);
    const sums = new Sums(points, (point) => point.x);
    const { first, median, third } = quartiles([...points].sort((left, right) => left.x.compareTo(right.x)));
    return new Statistics([
      Statistics.exact(Statistics.count, sums.count), Statistics.exact(Statistics.meanX, sums.mean),
      ...deviations('x', sums, points), ...sumsOf('x', sums), Statistics.exact('minX', sums.least),
      Statistics.exact('Q1', first), Statistics.exact('Med', median), Statistics.exact('Q3', third),
      Statistics.exact('maxX', sums.largest),
    ]);
  }

  /**
   * 2-VAR STATS, with the linear regression y = ax + b behind Σxy; without a line, its values are Error.
   * @param frequencies How often each point counts; null for ONE.
   * @throws Ti30xException Dimension mismatch, Frequency, Statistics, or Overflow.
   */
  static ofTwo(x: readonly Rational[], y: readonly Rational[], frequencies: readonly Rational[] | null = null): Statistics {
    const points = pointsOf(x, y, frequencies);
    const hasLine = points.some((point) => !point.x.equals(points[0]!.x));
    return Statistics.#ofPoints(
      points, [], hasLine ? Regression.linear().fit(points) : Regression.noLine, Regression.linear());
  }

  /**
   * A regression: its values, then those of 2-VAR STATS without their line (section Regressions).
   * @param frequencies How often each point counts; null for ONE.
   * @throws Ti30xException Dimension mismatch, Frequency, Statistics, Domain, Division by 0, or Overflow.
   */
  static ofRegression(
    regression: Regression, x: readonly Rational[], y: readonly Rational[],
    frequencies: readonly Rational[] | null = null): Statistics {
    const points = pointsOf(x, y, frequencies);
    return Statistics.#ofPoints(points, regression.fit(points), [], regression);
  }

  /** The values of two lists, with those of the regression before n or behind Σxy. */
  static #ofPoints(
    points: readonly Point[], first: readonly StatValue[], behindProducts: readonly StatValue[],
    regression: Regression): Statistics {
    const sumsX = new Sums(points, (point) => point.x);
    const sumsY = new Sums(points, (point) => point.y);
    const products = Statistics.sum(points.map((point) => point.frequency.multiply(point.x).multiply(point.y)));
    const estimates = regression.hasEstimateX ? [Statistics.estimateX, Statistics.estimateY] : [Statistics.estimateY];
    return new Statistics(
      [
        ...first,
        Statistics.exact(Statistics.count, sumsX.count),
        Statistics.exact(Statistics.meanX, sumsX.mean), ...deviations('x', sumsX, points),
        Statistics.exact(Statistics.meanY, sumsY.mean), ...deviations('y', sumsY, points),
        ...sumsOf('x', sumsX), ...sumsOf('y', sumsY), Statistics.exact('Σxy', products),
        ...behindProducts,
        ...estimates.map((name) => new StatValue(name, null)),
        Statistics.exact('minX', sumsX.least), Statistics.exact('maxX', sumsX.largest),
        Statistics.exact('minY', sumsY.least), Statistics.exact('maxY', sumsY.largest),
      ],
      regression);
  }

  /**
   * The value of a name in an entry, a decimal number.
   * @param statistics The last calculation; null if there is none.
   * @throws Ti30xException The message of `NothingCalculated` if the last calculation has no such value, Statistics if it
   * is Error.
   */
  static valueOf(statistics: Statistics | null, name: string): Value {
    const number = find(statistics, name).number;
    if (number === null) {
      throw new Ti30xException('Statistics');
    }

    return Value.decimal(number);
  }

  /**
   * x′( or y′( with the 13 digits of the coefficients (own choice).
   * @throws Ti30xException What `valueOf` and the equation throw, or Overflow.
   */
  static estimate(statistics: Statistics | null, name: string, argument: Value): Value {
    find(statistics, name);
    const regression = statistics!.#regression!;
    const coefficients = regression.coefficients.map((coefficient) => Statistics.valueOf(statistics, coefficient).number);
    return Value.decimal(name === Statistics.estimateX
      ? regression.estimateX(coefficients, argument.number)
      : regression.estimateY(coefficients, argument.number));
  }

  /**
   * A value rounded to its 13 digits; Error for null.
   * @throws Ti30xException Overflow.
   */
  static exact(name: string, number: Rational | null, isDeviation = false): StatValue {
    return new StatValue(name, number === null ? null : Value.decimal(number).number, isDeviation);
  }

  /** The square root of a value of at least 0. */
  static root(value: Rational): Rational {
    return value.isZero ? value : Powers.approximateRoot(value, 2);
  }

  static sum(values: readonly Rational[]): Rational {
    return values.reduce((sum, value) => sum.add(value), Rational.zero);
  }
}

function find(statistics: Statistics | null, name: string): StatValue {
  const found = statistics?.values.find((value) => value.name === name);
  if (found === undefined) {
    throw new Ti30xException('NothingCalculated');
  }

  return found;
}

/** The elements that count: one with the frequency 0 is left out, also for min and max (own choice). */
function pointsOf(x: readonly Rational[], y: readonly Rational[], frequencies: readonly Rational[] | null): Point[] {
  if (x.length !== y.length || (frequencies !== null && frequencies.length !== x.length)) {
    throw new Ti30xException('DimensionMismatch');
  }

  if (frequencies?.some((frequency) => frequency.sign < 0) === true) {
    throw new Ti30xException('Frequency');
  }

  const points = x.map((value, i): Point => ({ x: value, y: y[i]!, frequency: frequencies?.[i] ?? Rational.one }))
    .filter((point) => !point.frequency.isZero);
  if (points.length === 0) {
    throw new Ti30xException('Statistics');
  }

  return points;
}

/** S and σ. S needs whole frequencies (p. 34) and more than one value (own choice). */
function deviations(name: string, sums: Sums, points: readonly Point[]): StatValue[] {
  const hasSample = points.every((point) => point.frequency.isWhole) && sums.count.isGreater(Rational.one);
  return [
    Statistics.exact(
      `S${name}`, hasSample ? Statistics.root(sums.spread.divide(sums.count.subtract(Rational.one))) : null, true),
    Statistics.exact(`σ${name}`, Statistics.root(sums.spread.divide(sums.count)), true),
  ];
}

const sumsOf = (name: string, sums: Sums): StatValue[] =>
  [Statistics.exact(`Σ${name}`, sums.sum), Statistics.exact(`Σ${name}²`, sums.squares)];

interface Quartiles {
  readonly first: Rational;
  readonly median: Rational;
  readonly third: Rational;
}

/**
 * Q1, Med, and Q3 (own choice Quartiles). A frequency can be very large, so the elements are found through the sums of
 * the frequencies and not written out.
 */
function quartiles(sorted: readonly Point[]): Quartiles {
  const count = Statistics.sum(sorted.map((point) => point.frequency));
  const middleOf = (left: Rational, right: Rational) => left.add(right).divide(Rational.fromInteger(2));

  if (!sorted.every((point) => point.frequency.isWhole)) {
    // The element that passes this many quarters of the count; if one meets them exactly, the mean of it and the next.
    const atPart = (quarters: bigint): Rational => {
      const target = count.multiply(Rational.create(quarters, 4n));
      let passed = Rational.zero;
      for (let i = 0; ; i++) {
        passed = passed.add(sorted[i]!.frequency);
        const comparison = passed.compareTo(target);
        if (comparison >= 0) {
          return comparison > 0 ? sorted[i]!.x : middleOf(sorted[i]!.x, sorted[i + 1]!.x);
        }
      }
    };
    return { first: atPart(1n), median: atPart(2n), third: atPart(3n) };
  }

  // The element at this place, counted from 0, if each one stood there as often as its frequency says.
  const at = (place: bigint): Rational => {
    let passed = 0n;
    for (const point of sorted) {
      passed += point.frequency.numerator;
      if (passed > place) {
        return point.x;
      }
    }

    throw new RangeError(`There is no element at the place ${place}`);
  };
  const medianOf = (start: bigint, length: bigint): Rational => {
    const middle = at(start + (length / 2n));
    return length % 2n === 0n ? middleOf(at(start + (length / 2n) - 1n), middle) : middle;
  };

  // The two halves; the median itself belongs to neither of them.
  const n = count.numerator;
  const half = n / 2n;
  return n === 1n
    ? { first: at(0n), median: at(0n), third: at(0n) }
    : { first: medianOf(0n, half), median: medianOf(0n, n), third: medianOf(n - half, half) };
}

/** The exact sums of one of the variables. */
class Sums {
  /** The sum of the frequencies. */
  readonly count: Rational;
  readonly sum: Rational;
  readonly squares: Rational;
  readonly mean: Rational;

  /** The sum of the squares of the distances from the mean; 0 if all values are equal. */
  readonly spread: Rational;
  readonly least: Rational;
  readonly largest: Rational;

  constructor(points: readonly Point[], valueOf: (point: Point) => Rational) {
    this.count = Statistics.sum(points.map((point) => point.frequency));
    this.sum = Statistics.sum(points.map((point) => point.frequency.multiply(valueOf(point))));
    this.squares = Statistics.sum(points.map((point) => point.frequency.multiply(valueOf(point)).multiply(valueOf(point))));
    this.mean = this.sum.divide(this.count);
    this.spread = this.squares.subtract(this.sum.multiply(this.mean));
    this.least = points.map(valueOf).reduce((left, right) => (right.isLess(left) ? right : left));
    this.largest = points.map(valueOf).reduce((left, right) => (right.isGreater(left) ? right : left));
  }
}
