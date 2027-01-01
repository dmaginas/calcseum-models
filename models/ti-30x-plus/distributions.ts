import { bitLength, powerOfTen } from './big-integer';
import { lazy } from './lazy';
import * as Powers from './powers';
import { Rational } from './rational';
import { Ti30xNumber } from './ti30x-number';
import * as Trigonometry from './trigonometry';

/**
 * The mathematics of the seven distributions (section Distributions and Own choices of story 19). Everything is calculated
 * with far more than 13 digits, also far out in a tail; the caller rounds once, and checks the conditions of the values.
 */

/** The most trials of a binomial distribution and the largest x of a Poisson distribution (own choice). */
export const most = 10_000;

/** 1E99 stands for infinity (p. 32). */
export const infinity = Rational.powerOfTen(Ti30xNumber.maxExponent);

/** Digits of the fixed point numbers of the normal distribution. */
const places = 60;

/** The steps of the continued fraction of a tail; at `nearLimit` they give about 42 digits, further out more. */
const tailSteps = 300n;

/** The terms of `normalOfNarrow`, each at least 1000 times smaller than the one before. */
const narrowTerms = 24n;

/** A Poisson distribution with a larger mean has no x up to `most` above 1E-99. */
const largestMean = 1_000_000;

const minusInfinity = infinity.negate();
const scale = powerOfTen(places);
const two = Rational.fromInteger(2);
const half = Rational.create(1n, 2n);

/** Below this distance from the mean, a series is used, and from it on the continued fraction. */
const nearLimit = Rational.fromInteger(3);

/** A tail from here on is far below 1E-99. */
const farLimit = Rational.fromInteger(40);

const largestNarrow = Rational.create(1n, 1000n);

const rootOfTwoPi = lazy(() =>
  Rational.createDecimal(Powers.integerRoot(toFixed(two.multiply(Trigonometry.pi)) * scale, 2), places));

/**
 * The density of the normal distribution.
 * @param deviation Above 0.
 */
export const normalDensity = (x: Rational, mean: Rational, deviation: Rational): Rational =>
  density(x.subtract(mean).divide(deviation)).divide(deviation);

/**
 * The probability between two bounds; `infinity` and more stands for infinity (p. 32; own choice).
 * @param upper Not below the lower bound.
 * @param deviation Above 0.
 */
export function normalProbability(lower: Rational, upper: Rational, mean: Rational, deviation: Rational): Rational {
  if (lower.isAtLeast(infinity) || upper.isAtMost(minusInfinity)) {
    return Rational.zero;
  }

  // Null stands for no bound.
  const from = lower.isAtMost(minusInfinity) ? null : lower.subtract(mean).divide(deviation);
  const to = upper.isAtLeast(infinity) ? null : upper.subtract(mean).divide(deviation);
  if (from !== null && to !== null
    && to.subtract(from).multiply(from.add(to).divide(two).abs().add(Rational.one)).isAtMost(largestNarrow)) {
    return normalOfNarrow(from, to);
  }

  const tailOrNone = (distance: Rational | null) => (distance === null ? Rational.zero : tail(distance));
  const fromMean = (distance: Rational | null) => (distance === null ? half : half.subtract(tail(distance)));
  if (from !== null && from.sign >= 0) {
    return tail(from).subtract(tailOrNone(to));
  }

  if (to !== null && to.sign <= 0) {
    return tail(to.negate()).subtract(tailOrNone(from?.negate() ?? null));
  }

  return fromMean(from?.negate() ?? null).add(fromMean(to));
}

/**
 * The x with this area at its left; −1E99 for 0 and 1E99 for 1, whatever the others are (own choice).
 * @param area 0 to 1.
 * @param deviation Above 0.
 */
export function normalInverse(area: Rational, mean: Rational, deviation: Rational): Rational {
  if (area.isZero || area.equals(Rational.one)) {
    return area.isZero ? minusInfinity : infinity;
  }

  const comparison = area.compareTo(half);
  if (comparison === 0) {
    return mean;
  }

  return comparison < 0
    ? mean.subtract(distanceOfTail(area).multiply(deviation))
    : mean.add(distanceOfTail(Rational.one.subtract(area)).multiply(deviation));
}

/**
 * The probability of exactly or of at most each x, all from one pass over the terms.
 * @param trials 0 to `most`.
 * @param success The probability of a success, 0 to 1.
 * @param successes Whole numbers of 0 or more, also above the trials.
 */
export function binomial(
  isCumulative: boolean, trials: number, success: Rational, successes: readonly bigint[]): readonly Rational[] {
  if (success.equals(Rational.one)) {
    return successes.map((x) => (x === BigInt(trials) || (isCumulative && x > trials) ? Rational.one : Rational.zero));
  }

  const failure = Rational.one.subtract(success);
  const ratio = Floating.of(success.divide(failure));
  const inside = Math.max(0, ...successes.filter((x) => x <= trials).map(Number));
  const values = termsOf(
    isCumulative, inside, Floating.of(failure).power(trials), (term, x) => term.multiply(ratio).times(trials - x, x + 1));
  return successes.map((x) => (x <= inside ? values[Number(x)]!.toRational() : isCumulative ? Rational.one : Rational.zero));
}

/**
 * The probability of exactly or of at most each x, all from one pass over the terms.
 * @param mean Above 0.
 * @param events Whole numbers from 0 to `most`.
 */
export function poisson(isCumulative: boolean, mean: Rational, events: readonly bigint[]): readonly Rational[] {
  if (mean.isGreater(Rational.fromInteger(largestMean))) {
    return events.map(() => Rational.zero);
  }

  // e^−mean is a whole power of e^(−mean/parts), which `exp` can calculate.
  const parts = largestMean / 100;
  const none = Floating.of(Powers.exp(mean.negate().divide(Rational.fromInteger(parts)))).power(parts);
  const ratio = Floating.of(mean);
  const values = termsOf(
    isCumulative, Math.max(...events.map(Number)), none, (term, x) => term.multiply(ratio).times(1, x + 1));
  return events.map((x) => values[Number(x)]!.toRational());
}

/**
 * The terms from 0 to the last one, or their sums. All terms are positive, so no sum loses digits; and a term can be as
 * small as it needs to be, so that also 0.5^10000 leads to the terms in the middle.
 * @param next Gives the term behind the one of x.
 */
function termsOf(
  isCumulative: boolean, last: number, first: Floating, next: (term: Floating, x: number) => Floating): Floating[] {
  const values = [first];
  let term = first;
  for (let x = 1; x <= last; x++) {
    term = next(term, x - 1);
    values.push(isCumulative ? values[x - 1]!.add(term) : term);
  }

  return values;
}

/** e^(−z²/2) / √(2π). */
const density = (z: Rational): Rational => exp(z.multiply(z).negate().divide(two)).divide(rootOfTwoPi());

/** As `Powers.exp`, but also far below 1E-99, for a density with a very small deviation. */
function exp(exponent: Rational): Rational {
  if (exponent.isLess(Rational.fromInteger(-1000))) {
    return Rational.zero;
  }

  if (exponent.isGreater(Rational.fromInteger(-200))) {
    return Powers.exp(exponent);
  }

  const root = exp(exponent.divide(two));
  return root.multiply(root);
}

/** The area at the right of a distance of 0 or more from the mean, in deviations. */
function tail(distance: Rational): Rational {
  if (distance.isGreater(farLimit)) {
    return Rational.zero;
  }

  const t = toFixed(distance);
  if (distance.isLess(nearLimit)) {
    // Φ(t) − 1/2 = φ(t) · (t + t³/3 + t⁵/(3·5) + …), all terms positive.
    const square = t * t / scale;
    let sum = 0n;
    let term = t;
    for (let i = 3n; term !== 0n; i += 2n) {
      sum += term;
      term = term * square / scale / i;
    }

    return half.subtract(density(distance).multiply(Rational.createDecimal(sum, places)));
  }

  // φ(t) / (t + 1/(t + 2/(t + 3/(t + …)))): nothing is subtracted.
  let denominator = t;
  for (let i = tailSteps; i > 0n; i--) {
    denominator = t + (i * scale * scale / denominator);
  }

  return density(distance).divide(Rational.createDecimal(denominator, places));
}

/**
 * The area between two bounds that are so near each other that the difference of their tails would lose digits: the
 * series of the density around the middle m, φ(m) · 2h · (1 + He₂(m)·h²/3! + He₄(m)·h⁴/5! + …), with half the width h.
 */
function normalOfNarrow(start: Rational, end: Rational): Rational {
  const middle = start.add(end).divide(two);
  if (middle.abs().isGreater(farLimit)) {
    return Rational.zero;
  }

  const width = end.subtract(start);
  const halfWidth = width.divide(two);
  const step = toFixed(middle.multiply(halfWidth));
  const square = toFixed(halfWidth.multiply(halfWidth));
  let [before, current] = [0n, scale];
  let sum = scale;
  let factorial = 1n;
  for (let i = 1n; i <= narrowTerms; i++) {
    // Heᵢ(m)·hⁱ from the two before it.
    [before, current] = [current, ((step * current) - ((i - 1n) * square * before)) / scale];
    factorial *= i;
    if (i % 2n === 0n) {
      sum += current / (factorial * (i + 1n));
    }
  }

  return density(middle).multiply(width).multiply(Rational.createDecimal(sum, places));
}

/**
 * The distance from the mean with this tail, by Newton's method on the logarithm of the tail. That bends only to one
 * side, so the steps come from the right and never pass the solution.
 * @param area Above 0 and below 1/2.
 */
function distanceOfTail(area: Rational): Rational {
  // The tail of t is at most e^(−t²/2) / 2, so the first distance is not too short.
  const start = toFixed(two.negate().multiply(Powers.ln(two.multiply(area))));
  let distance = Rational.createDecimal(Powers.integerRoot(start * scale, 2), places);
  const enough = Rational.powerOfTen(-30);
  while (true) {
    const current = tail(distance);
    const step = Powers.ln(current.divide(area)).multiply(current).divide(density(distance));
    distance = Rational.createDecimal(toFixed(distance.add(step)), places);
    if (step.abs().isLess(enough)) {
      return distance;
    }
  }
}

function toFixed(value: Rational): bigint {
  return value.numerator * scale / value.denominator;
}

const bits = 200;

/** Below 2^−400, far below 1E-99, a number counts as 0. */
const smallestExponent = -400;

/** A number of 0 or more with about 60 digits and any power of two: it neither overflows nor becomes 0. */
class Floating {
  readonly mantissa: bigint;
  readonly exponent: number;

  constructor(mantissa: bigint, exponent: number) {
    this.mantissa = mantissa;
    this.exponent = exponent;
  }

  static of({ numerator, denominator }: Rational): Floating {
    const shift = bits + bitLength(denominator) - bitLength(numerator);
    return Floating.#shorten(
      shift >= 0 ? (numerator << BigInt(shift)) / denominator : numerator / (denominator << BigInt(-shift)), -shift);
  }

  multiply(other: Floating): Floating {
    return Floating.#shorten(this.mantissa * other.mantissa, this.exponent + other.exponent);
  }

  add(other: Floating): Floating {
    if (this.mantissa === 0n || other.mantissa === 0n) {
      return this.mantissa === 0n ? other : this;
    }

    const [large, small] = this.exponent >= other.exponent ? [this, other] : [other, this];
    const shift = large.exponent - small.exponent;
    return shift > 2 * bits
      ? large
      : Floating.#shorten((large.mantissa << BigInt(shift)) + small.mantissa, small.exponent);
  }

  times(numerator: number, denominator: number): Floating {
    return Floating.#shorten((this.mantissa << 32n) * BigInt(numerator) / BigInt(denominator), this.exponent - 32);
  }

  power(exponent: number): Floating {
    let power = new Floating(1n, 0);
    for (let rest = exponent, square: Floating = this; rest > 0; rest >>= 1, square = square.multiply(square)) {
      if ((rest & 1) === 1) {
        power = power.multiply(square);
      }
    }

    return power;
  }

  toRational(): Rational {
    if (this.mantissa === 0n || bitLength(this.mantissa) + this.exponent < smallestExponent) {
      return Rational.zero;
    }

    return this.exponent >= 0
      ? Rational.fromInteger(this.mantissa << BigInt(this.exponent))
      : Rational.create(this.mantissa, 1n << BigInt(-this.exponent));
  }

  static #shorten(mantissa: bigint, exponent: number): Floating {
    const excess = bitLength(mantissa) - bits;
    return excess > 0 ? new Floating(mantissa >> BigInt(excess), exponent + excess) : new Floating(mantissa, exponent);
  }
}
