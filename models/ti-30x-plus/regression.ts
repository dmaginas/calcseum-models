import { EntrySymbol, ExponentialTemplate, type Item, PowerTemplate, Row, Texts } from './items';
import { lazy } from './lazy';
import * as Logarithms from './logarithms';
import * as Powers from './powers';
import { Rational } from './rational';
import * as StatFormat from './stat-format';
import { StatValue, Statistics } from './statistics';
import { Ti30xException } from './ti30x-error';
import { Ti30xNumber } from './ti30x-number';
import { Ti30xResult } from './ti30x-result';
import { Value } from './value';

/** A point of two lists, and how often it counts. */
export interface Point {
  readonly x: Rational;
  readonly y: Rational;
  readonly frequency: Rational;
}

/** R² of the curves, beside r² of the lines. */
const squareOfCurve = 'R²';
const squareOfLine = 'r²';
const correlationName = 'r';

const coefficientNames: readonly string[] = ['a', 'b', 'c', 'd'];

/** A value for the coefficients and an x or a y. */
type Estimate = (coefficients: readonly Rational[], argument: Rational) => Rational;

/** What an equation of STAT-REG is made of. */
interface Equation {
  readonly label: string;
  readonly title: string;
  readonly equation: string;

  /** The number of the coefficients. */
  readonly coefficients: number;
  readonly fit: (points: readonly Point[]) => readonly StatValue[];

  /** y for the coefficients and an x. */
  readonly estimateY: Estimate;

  /** The right side of the equation for f(x) or g(x), in the templates of MathPrint. */
  readonly write: (coefficients: readonly Rational[]) => readonly Item[];

  /** x for the coefficients and a y; null if more than one x can belong to a y. */
  readonly estimateX: Estimate | null;
}

/**
 * One of the nine equations of STAT-REG (section Regressions and Own choices of story 17): its texts, how it is fitted,
 * and its estimates. It knows no keys and no screen.
 */
export class Regression {
  /** y = ax + b, also the line of 2-VAR STATS. */
  static readonly linear = lazy(() => new Regression(linearEquation));

  /** The nine equations in the order of the menu. */
  static readonly all = lazy((): readonly Regression[] =>
    [Regression.linear(), ...otherEquations.map((equation) => new Regression(equation))]);

  readonly #equation: Equation;

  private constructor(equation: Equation) {
    this.#equation = equation;
  }

  /** The item of the menu STAT-REG (p. 39, 40). */
  get label(): string {
    return this.#equation.label;
  }

  /** What stands before the lists in the title of StatVars. */
  get title(): string {
    return this.#equation.title;
  }

  /** What the setup screen shows beside CALC. */
  get equation(): string {
    return this.#equation.equation;
  }

  /** The names of the coefficients, from a on. */
  get coefficients(): readonly string[] {
    return coefficientNames.slice(0, this.#equation.coefficients);
  }

  /** Whether x′( has a value: not for the curves with more than one x for a y. */
  get hasEstimateX(): boolean {
    return this.#equation.estimateX !== null;
  }

  /** The same values as of `linear`, all of them Error: 2-VAR STATS shows them if there is no line. */
  static get noLine(): readonly StatValue[] {
    return [...Regression.linear().coefficients, squareOfLine, correlationName].map((name) => new StatValue(name, null));
  }

  /** r², r, or R², which can be Error though the equation has its coefficients. */
  static isCorrelation(name: string): boolean {
    return name === squareOfLine || name === correlationName || name === squareOfCurve;
  }

  /**
   * The coefficients and the correlation in the order of StatVars.
   * @param points At least one, each with a frequency above 0.
   * @throws Ti30xException Domain, Division by 0, Statistics if the points do not determine the equation, or Overflow.
   */
  fit(points: readonly Point[]): readonly StatValue[] {
    return this.#equation.fit(points);
  }

  /**
   * The equation that RegEQ→ stores into f(x) or g(x), as a user would type it in MATHPRINT (own choice).
   * @param coefficients From a on; each is written with its 13 digits.
   */
  write(coefficients: readonly Rational[]): Row {
    return new Row(...this.#equation.write(coefficients));
  }

  /** @throws Ti30xException What the functions of the equation throw. */
  estimateY(coefficients: readonly Rational[], x: Rational): Rational {
    return this.#equation.estimateY(coefficients, x);
  }

  /**
   * @throws Ti30xException Division by 0 if no x or every x belongs to y; Domain where a logarithm has no value; or
   * Overflow.
   */
  estimateX(coefficients: readonly Rational[], y: Rational): Rational {
    return this.#equation.estimateX!(coefficients, y);
  }
}

// ---- The equations ----

const linearEquation: Equation = {
  label: 'LinReg  ax+b',
  title: 'ax+b',
  equation: 'y=ax+b',
  coefficients: 2,
  fit: fitLine,
  estimateY: ([a, b], x) => a!.multiply(x).add(b!),
  write: ([a, b]) => [...numberItems(a!), ...timesX(), ...addend(b!)],
  estimateX: ([a, b], y) => y.subtract(b!).divide(a!),
};

const otherEquations: readonly Equation[] = [
  {
    label: 'PropReg ax',
    title: 'ax',
    equation: 'y=ax',
    coefficients: 1,
    fit: fitProportion,
    estimateY: ([a], x) => a!.multiply(x),
    write: ([a]) => [...numberItems(a!), ...timesX()],
    estimateX: ([a], y) => y.divide(a!),
  },
  {
    label: 'RecipReg a/x+b',
    title: 'a/x+b',
    equation: 'y=a/x+b',
    coefficients: 2,
    fit: (points) => fitLine(points.map((point) => ({ ...point, x: Rational.one.divide(point.x) }))),
    estimateY: ([a, b], x) => a!.divide(x).add(b!),
    write: ([a, b]) => [...numberItems(a!), new EntrySymbol(Texts.divide), runningX(), ...addend(b!)],
    // Division by 0 also for a = 0, where no x or every x belongs to y.
    estimateX: ([a, b], y) => Rational.one.divide(y.subtract(b!).divide(a!)),
  },
  {
    label: 'QuadraticReg',
    title: 'Quad',
    equation: 'y=ax²+bx+c',
    coefficients: 3,
    fit: (points) => fitCurve(points, 2),
    estimateY: polynomial,
    write: writePolynomial,
    estimateX: null,
  },
  {
    label: 'CubicReg',
    title: 'Cubic',
    equation: 'y=ax³+bx²+cx+d',
    coefficients: 4,
    fit: (points) => fitCurve(points, 3),
    estimateY: polynomial,
    write: writePolynomial,
    estimateX: null,
  },
  {
    label: 'LnReg a+blnx',
    title: 'a+blnx',
    equation: 'y=a+blnx',
    coefficients: 2,
    fit: (points) => fitInSteps(points, ln, (y) => y, (intercept, slope) => [intercept, slope], Rational.zero),
    estimateY: ([a, b], x) => a!.add(b!.multiply(ln(x))),
    write: ([a, b]) => [
      ...numberItems(a!), ...addend(b!), times(), new EntrySymbol(Texts.naturalLogarithm), runningX(),
      new EntrySymbol(Texts.close),
    ],
    estimateX: ([a, b], y) => Powers.exp(y.subtract(a!).divide(b!)),
  },
  {
    label: 'PwrReg ax^b',
    title: 'ax^b',
    equation: 'y=ax^b',
    coefficients: 2,
    fit: (points) => fitInSteps(points, ln, ln, (intercept, slope) => [Powers.exp(intercept), slope], Rational.zero),
    estimateY: ([a, b], x) => a!.multiply(power(x, b!)),
    write: ([a, b]) => [...numberItems(a!), ...timesX(), new PowerTemplate(new Row(...numberItems(b!)))],
    estimateX: baseOfPower,
  },
  {
    label: 'ExpReg ab^x',
    title: 'ab^x',
    equation: 'y=ab^x',
    coefficients: 2,
    fit: (points) => fitInSteps(
      points, (x) => x, ln, (intercept, slope) => [Powers.exp(intercept), Powers.exp(slope)], Rational.one),
    estimateY: ([a, b], x) => a!.multiply(power(b!, x)),
    write: ([a, b]) => [...numberItems(a!), times(), ...numberItems(b!), new PowerTemplate(new Row(runningX()))],
    estimateX: ([a, b], y) => {
      assertDivisor(!b!.equals(Rational.one));
      return ln(y.divide(a!)).divide(ln(b!));
    },
  },
  {
    label: 'expReg ae^(bx)',
    title: 'ae^(bx)',
    equation: 'y=ae^(bx)',
    coefficients: 2,
    fit: (points) => fitInSteps(
      points, (x) => x, ln, (intercept, slope) => [Powers.exp(intercept), slope], Rational.zero),
    estimateY: ([a, b], x) => a!.multiply(Powers.exp(b!.multiply(x))),
    write: ([a, b]) => [
      ...numberItems(a!), times(), new ExponentialTemplate(false, new Row(...numberItems(b!), ...timesX()))],
    estimateX: ([a, b], y) => {
      assertDivisor(!b!.isZero);
      return ln(y.divide(a!)).divide(b!);
    },
  },
];

/** @throws Ti30xException Division by 0 if not. */
function assertDivisor(isOther: boolean): void {
  if (!isOther) {
    throw new Ti30xException('DivisionByZero');
  }
}

// ---- Their texts for f(x) and g(x) ----

const runningX = (): Item => new EntrySymbol(Texts.runningVariable);

const times = (): Item => new EntrySymbol(Texts.multiply);

const timesX = (): Item[] => [times(), runningX()];

const numberItems = (number: Rational): readonly Item[] => Ti30xResult.digitRow(StatFormat.allDigits(number)).items;

/** A further term; a negative one stands behind −. */
const addend = (number: Rational): Item[] =>
  [new EntrySymbol(number.sign < 0 ? Texts.subtract : Texts.add), ...numberItems(number.abs())];

/** x², typed with its key, and x³ with xⁿ; 0 and 1 are written too. */
function writePolynomial(coefficients: readonly Rational[]): Item[] {
  return coefficients.flatMap((coefficient, place) => [
    ...(place === 0 ? numberItems(coefficient) : addend(coefficient)),
    ...powerOfX(coefficients.length - 1 - place),
  ]);
}

function powerOfX(power: number): Item[] {
  switch (power) {
    case 0: return [];
    case 1: return timesX();
    case 2: return [...timesX(), new EntrySymbol(Texts.square)];
    default: return [...timesX(), new PowerTemplate(new Row(new EntrySymbol(`${power}`)))];
  }
}

// ---- How they are fitted ----

function fitProportion(points: readonly Point[]): readonly StatValue[] {
  const squares = Statistics.sum(points.map((point) => point.frequency.multiply(point.x).multiply(point.x)));
  if (squares.isZero) {
    throw new Ti30xException('Statistics');
  }

  return named([Statistics.sum(points.map((point) => point.frequency.multiply(point.x).multiply(point.y))).divide(squares)]);
}

function fitLine(points: readonly Point[]): readonly StatValue[] {
  const { coefficients, square } = fitPolynomial(points, 1);
  return withCorrelation(coefficients, square, coefficients[0]!.sign);
}

function fitCurve(points: readonly Point[], degree: number): readonly StatValue[] {
  const { coefficients, square } = fitPolynomial(points, degree);
  return [...named(coefficients), Statistics.exact(squareOfCurve, square)];
}

/**
 * The polynomial with the least squares, without rounding, by its normal equations. With more different x than the
 * degree, their matrix is positive definite, so that no divisor is ever 0 and no rows need to change places.
 * @returns The coefficients from the highest power down, and R²; null if all y are equal.
 * @throws Ti30xException Statistics.
 */
function fitPolynomial(
  points: readonly Point[], degree: number): { coefficients: readonly Rational[]; square: Rational | null } {
  assertDifferentX(points, degree + 1);
  const size = degree + 1;
  const powers = Array.from({ length: (2 * degree) + 1 }, (_, power) =>
    Statistics.sum(points.map((point) => point.frequency.multiply(powerOf(point.x, power)))));
  const products = Array.from({ length: size }, (_, power) =>
    Statistics.sum(points.map((point) => point.frequency.multiply(powerOf(point.x, power)).multiply(point.y))));

  // Row and column i belong to the power degree − i; behind the last column stands the right side.
  const rows = Array.from({ length: size }, (_, row) => [
    ...Array.from({ length: size }, (_, column) => powers[(2 * degree) - row - column]!), products[degree - row]!]);
  for (let pivot = 0; pivot < size; pivot++) {
    const top = rows[pivot]!;
    for (const row of rows.slice(pivot + 1)) {
      const factor = row[pivot]!.divide(top[pivot]!);
      for (let column = pivot; column <= size; column++) {
        row[column] = row[column]!.subtract(factor.multiply(top[column]!));
      }
    }
  }

  const coefficients = Array.from({ length: size }, () => Rational.zero);
  for (let place = size - 1; place >= 0; place--) {
    const row = rows[place]!;
    let rest = row[size]!;
    for (let column = place + 1; column < size; column++) {
      rest = rest.subtract(row[column]!.multiply(coefficients[column]!));
    }

    coefficients[place] = rest.divide(row[place]!);
  }

  // For the least squares, the sum of the squares of the distances from the curve is Σy² − Σ c·Σxⁿy.
  const squares = Statistics.sum(points.map((point) => point.frequency.multiply(point.y).multiply(point.y)));
  const spread = squares.subtract(products[0]!.multiply(products[0]!).divide(powers[0]!));
  const distances = squares.subtract(
    Statistics.sum(coefficients.map((coefficient, row) => coefficient.multiply(products[degree - row]!))));
  return { coefficients, square: spread.isZero ? null : Rational.one.subtract(distances.divide(spread)) };
}

/**
 * A line through changed values in steps of 13 digits, in the order of the section Digits of the regressions, which
 * gives the printed digits of p. 40.
 * @param ofX u of an x, for example its logarithm.
 * @param ofY v of a y.
 * @param toCoefficients a and b of the intercept and the slope of the line.
 * @param flatSlope b if all y are equal; a is then this y (own choice All y equal).
 */
function fitInSteps(
  points: readonly Point[], ofX: (x: Rational) => Rational, ofY: (y: Rational) => Rational,
  toCoefficients: (intercept: Rational, slope: Rational) => [a: Rational, b: Rational],
  flatSlope: Rational): readonly StatValue[] {
  // A value without a logarithm comes before too few points.
  const changed = points.map((point) => ({ u: round(ofX(point.x)), v: round(ofY(point.y)), f: point.frequency }));
  assertDifferentX(points, 2);
  const firstY = points[0]!.y;
  if (points.every((point) => point.y.equals(firstY))) {
    return withCorrelation([firstY, flatSlope], null, 0);
  }

  const sumOf = (valueOf: (point: { u: Rational; v: Rational; f: Rational }) => Rational) =>
    changed.reduce((sum, point) => round(sum.add(valueOf(point))), Rational.zero);
  const n = sumOf((point) => point.f);
  const distances = (products: Rational, left: Rational, right: Rational) =>
    round(products.subtract(round(round(left.multiply(right)).divide(n))));
  const sumU = sumOf((point) => round(point.f.multiply(point.u)));
  const sumV = sumOf((point) => round(point.f.multiply(point.v)));
  const common = distances(sumOf((point) => round(point.f.multiply(round(point.u.multiply(point.v))))), sumU, sumV);
  const spreadU = distances(sumOf((point) => round(point.f.multiply(round(point.u.multiply(point.u))))), sumU, sumU);
  const spreadV = distances(sumOf((point) => round(point.f.multiply(round(point.v.multiply(point.v))))), sumV, sumV);
  if (spreadU.sign <= 0) {
    throw new Ti30xException('Statistics');
  }

  const slope = round(common.divide(spreadU));
  const intercept = round(round(sumV.divide(n)).subtract(round(slope.multiply(round(sumU.divide(n))))));
  const square = spreadV.sign <= 0
    ? null
    : round(round(common.multiply(common)).divide(round(spreadU.multiply(spreadV))));
  return withCorrelation(
    toCoefficients(intercept, slope), square?.isGreater(Rational.one) === true ? Rational.one : square, common.sign);
}

/** 13 digits, as each step has them; a step has no range (own choice Precision). */
const round = (value: Rational): Rational => Ti30xNumber.roundTo(value, Ti30xNumber.digits).toRational();

/** The values of the lists decide, not a changed and rounded one (own choice Not enough points). */
function assertDifferentX(points: readonly Point[], count: number): void {
  if (new Set(points.map((point) => point.x.toString())).size < count) {
    throw new Ti30xException('Statistics');
  }
}

const named = (coefficients: readonly Rational[]): StatValue[] =>
  coefficients.map((coefficient, i) => Statistics.exact(coefficientNames[i]!, coefficient));

/** The coefficients, then r² and r; both are Error for null. */
function withCorrelation(coefficients: readonly Rational[], square: Rational | null, sign: number): readonly StatValue[] {
  const root = square === null ? null : Statistics.root(square);
  return [
    ...named(coefficients), Statistics.exact(squareOfLine, square),
    Statistics.exact(correlationName, root !== null && sign < 0 ? root.negate() : root),
  ];
}

// ---- Estimates ----

function polynomial(coefficients: readonly Rational[], x: Rational): Rational {
  return coefficients.reduce((sum, coefficient) => sum.multiply(x).add(coefficient), Rational.zero);
}

const powerOf = (value: Rational, exponent: number): Rational =>
  Array.from({ length: exponent }, () => value).reduce((power, factor) => power.multiply(factor), Rational.one);

/** x of y = ax^b. */
function baseOfPower([a, b]: readonly Rational[], y: Rational): Rational {
  const value = y.divide(a!);
  const inverse = Rational.one.divide(b!);

  // An x below 0 has a power below 0 only if the denominator of b is odd; (−8)^(2/3) = 4 is no x for b = 3/2.
  if (value.sign < 0 && b!.denominator % 2n === 0n) {
    throw new Ti30xException('Domain');
  }

  return power(value, inverse);
}

/** @throws Ti30xException Domain for a value of 0 or less. */
function ln(value: Rational): Rational {
  return Logarithms.natural(new Value(value, true)).number;
}

const power = (base: Rational, exponent: Rational): Rational =>
  Powers.power(new Value(base, true), new Value(exponent, true)).number;
