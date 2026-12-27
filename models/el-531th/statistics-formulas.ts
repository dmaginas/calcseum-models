import type { El531thNumber } from './el531th-number';
import * as functions from './el531th-functions';
import { Fraction } from './fraction';
import type { StatisticsMode, StatisticsValue } from './statistics-mode';

const zero = Fraction.create(0, 1);
const one = Fraction.create(1, 1);
const two = Fraction.create(2, 1);
const four = Fraction.create(4, 1);

interface Row<T> {
  readonly x: T;
  readonly y: T;
  readonly frequency: T;
}

/**
 * The formulas [15] of the manual. In EXP, LOG, PWR, and INV, the data are converted first, so that the regression is a
 * line. All values are exact fractions until the end; only roots, ln, and eˣ leave them, with far more than 14 digits.
 */
export class StatisticsFormulas {
  readonly #mode: StatisticsMode;
  readonly #data: readonly Row<Fraction>[];

  constructor(mode: StatisticsMode, data: readonly Row<El531thNumber>[]) {
    this.#mode = mode;
    this.#data = data.map(({ x, y, frequency }) => ({
      x: Fraction.fromNumber(this.#convertX(x)),
      y: Fraction.fromNumber(this.#convertY(y)),
      frequency: Fraction.fromNumber(frequency),
    }));
  }

  /** x becomes ln x. */
  get #hasLogarithmOfX(): boolean {
    return this.#mode === 'Logarithmic' || this.#mode === 'Power';
  }

  /** y becomes ln y. */
  get #hasLogarithmOfY(): boolean {
    return this.#mode === 'Exponential' || this.#mode === 'Power';
  }

  calculate(value: StatisticsValue): El531thNumber {
    switch (value) {
      case 'Count':
        return this.#sum(0, 0).number;
      case 'MeanX':
        return this.#sum(1, 0).divide(this.#sum(0, 0)).number;
      case 'SampleDeviationX':
        return this.#calculateDeviation(this.#sum(1, 0), this.#sum(2, 0), true);
      case 'PopulationDeviationX':
        return this.#calculateDeviation(this.#sum(1, 0), this.#sum(2, 0), false);
      case 'SumX':
        return this.#sum(1, 0).number;
      case 'SumXSquared':
        return this.#sum(2, 0).number;
      case 'MeanY':
        return this.#sum(0, 1).divide(this.#sum(0, 0)).number;
      case 'SampleDeviationY':
        return this.#calculateDeviation(this.#sum(0, 1), this.#sum(0, 2), true);
      case 'PopulationDeviationY':
        return this.#calculateDeviation(this.#sum(0, 1), this.#sum(0, 2), false);
      case 'SumY':
        return this.#sum(0, 1).number;
      case 'SumYSquared':
        return this.#sum(0, 2).number;
      case 'SumXY':
        return this.#sum(1, 1).number;
      case 'Correlation':
        return this.#calculateCorrelation();
      case 'CoefficientA': {
        const { a } = this.#findCoefficients();
        return this.#hasLogarithmOfY ? functions.exponentialOfFraction(a) : a.number;
      }
      case 'CoefficientB':
        return this.#findCoefficients().b.number;
      case 'CoefficientC':
        return this.#findCoefficients().c.number;
    }
  }

  estimateY(x: El531thNumber): El531thNumber {
    const { a, b, c } = this.#findCoefficients();
    const converted = this.#hasLogarithmOfX ? functions.exactLogarithm(x)
      : this.#mode === 'Inverse' ? one.divide(Fraction.fromNumber(x))
      : Fraction.fromNumber(x);
    const y = a.add(b.multiply(converted)).add(c.multiply(converted).multiply(converted));
    return this.#hasLogarithmOfY ? functions.exponentialOfFraction(y) : y.number;
  }

  estimateX(y: El531thNumber): [first: El531thNumber, second: El531thNumber | null] {
    const { a, b, c } = this.#findCoefficients();
    const converted = this.#hasLogarithmOfY ? functions.exactLogarithm(y) : Fraction.fromNumber(y);
    if (c.numerator !== 0n) {
      return solveParabola(a.subtract(converted), b, c);
    }

    const x = converted.subtract(a).divide(b);
    return [
      this.#hasLogarithmOfX ? functions.exponentialOfFraction(x)
        : this.#mode === 'Inverse' ? one.divide(x).number
        : x.number,
      null,
    ];
  }

  #convertX(x: El531thNumber): El531thNumber {
    return this.#hasLogarithmOfX ? functions.naturalLogarithm(x)
      : this.#mode === 'Inverse' ? functions.reciprocal(x)
      : x;
  }

  #convertY(y: El531thNumber): El531thNumber {
    return this.#hasLogarithmOfY ? functions.naturalLogarithm(y) : y;
  }

  /**
   * The sum of x^powerOfX · y^powerOfY over all data; n if both are 0.
   * @throws OverflowError The sum is 10^100 or more.
   */
  #sum(powerOfX: number, powerOfY: number): Fraction {
    let sum = zero;
    for (const { x, y, frequency } of this.#data) {
      let product = frequency;
      for (let i = 0; i < powerOfX; i++) {
        product = product.multiply(x);
      }

      for (let i = 0; i < powerOfY; i++) {
        product = product.multiply(y);
      }

      sum = sum.add(product);
    }

    void sum.number; // Only for its limit.
    return sum;
  }

  /** √((Σx² − n·x̄²) ÷ (n − 1)) or ÷ n, multiplied by n so that x̄ is not needed. */
  #calculateDeviation(sum: Fraction, sumOfSquares: Fraction, isSample: boolean): El531thNumber {
    const n = this.#sum(0, 0);
    const divisor = isSample ? n.subtract(one) : n;
    return functions.squareRootOfFraction(
      n.multiply(sumOfSquares).subtract(sum.multiply(sum)).divide(n.multiply(divisor))).number;
  }

  #calculateCorrelation(): El531thNumber {
    const [n, x, y] = [this.#sum(0, 0), this.#sum(1, 0), this.#sum(0, 1)];
    const product = n.multiply(this.#sum(1, 1)).subtract(x.multiply(y));
    const squares = n.multiply(this.#sum(2, 0)).subtract(x.multiply(x))
      .multiply(n.multiply(this.#sum(0, 2)).subtract(y.multiply(y)));
    const root = functions.squareRootOfFraction(product.multiply(product).divide(squares)).number;
    return product.numerator < 0n ? root.negate() : root;
  }

  /** The coefficients for the converted data: in EXP and PWR, `a` is ln a. `c` is 0 except in QUAD. */
  #findCoefficients(): { a: Fraction; b: Fraction; c: Fraction } {
    const [n, x, xx, y, xy] = [this.#sum(0, 0), this.#sum(1, 0), this.#sum(2, 0), this.#sum(0, 1), this.#sum(1, 1)];

    /** p·q − r·s */
    const cross = (p: Fraction, q: Fraction, r: Fraction, s: Fraction) => p.multiply(q).subtract(r.multiply(s));
    if (this.#mode !== 'Quadratic') {
      const slope = cross(n, xy, x, y).divide(cross(n, xx, x, x));
      return { a: y.subtract(slope.multiply(x)).divide(n), b: slope, c: zero };
    }

    // Cramer's rule for the normal equations. The determinant is 0 without three different x.
    const [xxx, xxxx, xxy] = [this.#sum(3, 0), this.#sum(4, 0), this.#sum(2, 1)];
    const [first, second, third] = [cross(xx, xxxx, xxx, xxx), cross(x, xxxx, xx, xxx), cross(x, xxx, xx, xx)];
    const determinant = cross(n, first, x, second).add(xx.multiply(third));
    return {
      a: cross(y, first, xy, second).add(xxy.multiply(third)).divide(determinant),
      b: cross(xy, cross(n, xxxx, xx, xx), y, second).subtract(xxy.multiply(cross(n, xxx, x, xx))).divide(determinant),
      c: cross(y, third, xy, cross(n, xxx, x, xx)).add(xxy.multiply(cross(n, xx, x, x))).divide(determinant),
    };
  }
}

/** The zeros of a + bx + cx². The first one has the root with a plus sign. */
function solveParabola(a: Fraction, b: Fraction, c: Fraction): [first: El531thNumber, second: El531thNumber | null] {
  const root = functions.squareRootOfFraction(b.multiply(b).subtract(four.multiply(a).multiply(c)));
  if (root.numerator === 0n) {
    return [b.negate().divide(two.multiply(c)).number, null];
  }

  // In one of the two sums, −b and the root can almost cancel each other. This zero follows from the other one, because
  // their product is a ÷ c.
  const isPlusExact = b.numerator <= 0n;
  const sum = isPlusExact ? root.subtract(b) : b.negate().subtract(root);
  const exact = sum.divide(two.multiply(c)).number;
  const other = two.multiply(a).divide(sum).number;
  return isPlusExact ? [exact, other] : [other, exact];
}
