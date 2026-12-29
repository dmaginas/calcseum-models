import { ArithmeticError } from './arithmetic-error';
import { Cfx400Number, countDigits, powerOfTen, shift } from './cfx400-number';
import type { AngleUnit } from './display';

/**
 * The scientific functions as exact mathematics with fixed-point numbers of many places, rounded to 12 digits
 * (cfx400-behaviour.md, Scientific functions). Each throws an `ArithmeticError` outside the range that the table gives,
 * also where mathematics allows more, and for a result from 10^100 on.
 */

/** Places of the fixed-point numbers. The last digit of 10^-99 with 12 digits is at 10^-110. */
const places = 160;

/**
 * Results are first rounded to this many digits. This removes the tiny error of the series, so that exact results stay
 * exact and ties are recognized as ties.
 */
const workingDigits = 40;

/** e to minus this power is far below the smallest number. */
const exponentLimit = 1000n;

const maxFactorial = 69n;

const one = powerOfTen(places);
const ln10 = 6n * inverseHyperbolicTangentSeries(one / 3n) + 2n * inverseHyperbolicTangentSeries(one / 9n); // 3 ln 2 + ln 1.25
const piFixed = 16n * arcTangentSeries(one / 5n) - 4n * arcTangentSeries(one / 239n); // Machin

/** The limit of eˣ (p. 17). */
const largestPowerOfE = Cfx400Number.create(2_302_585n, -4);
const squareLimit = Cfx400Number.create(1n, 50);
const sexagesimalLimit = Cfx400Number.create(1n, 96);

/** The number that π enters: 3.14159265359. */
export const pi: Cfx400Number = round(piFixed);

export const sine = (x: Cfx400Number, unit: AngleUnit): Cfx400Number => round(sineAndCosine(x, unit)[0]);

export const cosine = (x: Cfx400Number, unit: AngleUnit): Cfx400Number => round(sineAndCosine(x, unit)[1]);

export function tangent(x: Cfx400Number, unit: AngleUnit): Cfx400Number {
  const [sine, cosine] = sineAndCosine(x, unit);
  require(cosine !== 0n); // 90° and the like.
  return round(sine * one / cosine);
}

export const arcSine = (x: Cfx400Number, unit: AngleUnit): Cfx400Number =>
  round(fromRadians(arcSineRadians(x), unit));

export const arcCosine = (x: Cfx400Number, unit: AngleUnit): Cfx400Number =>
  round(fromRadians(piFixed / 2n - arcSineRadians(x), unit));

export const arcTangent = (x: Cfx400Number, unit: AngleUnit): Cfx400Number =>
  round(fromRadians(angle(one, toFixed(x)), unit));

export const naturalLogarithm = (x: Cfx400Number): Cfx400Number => round(ln(toFixed(x)));

export const commonLogarithm = (x: Cfx400Number): Cfx400Number => round(ln(toFixed(x)) * one / ln10);

/** 10ˣ for x below 100. */
export const powerOfTenOf = (x: Cfx400Number): Cfx400Number => expInRange(toFixed(x) * ln10 / one);

/** eˣ for x up to 230.2585. */
export function exponential(x: Cfx400Number): Cfx400Number {
  require(x.compareTo(largestPowerOfE) <= 0);
  return exp(toFixed(x));
}

/** xʸ. x > 0: any y; x = 0: y > 0; x < 0: y an integer, or ±1/(2n+1) with an integer n. */
export function power(x: Cfx400Number, y: Cfx400Number): Cfx400Number {
  if (x.isZero) {
    require(!y.isNegative && !y.isZero);
    return x;
  }

  if (!x.isNegative) {
    return expInRange(ln(toFixed(x)) * toFixed(y) / one);
  }

  const logarithm = ln(toFixed(x.negate()));
  const exponent = y.toInteger();
  if (exponent !== undefined) {
    return withSign(expInRange(logarithm * exponent), isOdd(exponent));
  }

  const root = findReciprocalInteger(y);
  require(isOdd(root));
  return expInRange(logarithm / root).negate();
}

/** x^(1/y). x > 0: any y but 0; x = 0: y > 0; x < 0: y an odd integer, or ±1/n with a natural number n. */
export function root(x: Cfx400Number, y: Cfx400Number): Cfx400Number {
  require(!y.isZero);
  if (x.isZero) {
    require(!y.isNegative);
    return x;
  }

  if (!x.isNegative) {
    return expInRange(ln(toFixed(x)) * one / toFixed(y));
  }

  const logarithm = ln(toFixed(x.negate()));
  const index = y.toInteger();
  if (index !== undefined) {
    require(isOdd(index));
    return expInRange(logarithm / index).negate();
  }

  const exponent = findReciprocalInteger(y);
  return withSign(expInRange(logarithm * exponent), isOdd(exponent));
}

export function squareRoot(x: Cfx400Number): Cfx400Number {
  require(!x.isNegative);
  return round(integerSquareRoot(toFixed(x) * one));
}

/** x² for |x| below 10^50. */
export function square(x: Cfx400Number): Cfx400Number {
  require(x.abs().compareTo(squareLimit) < 0);
  return x.multiply(x);
}

export const reciprocal = (x: Cfx400Number): Cfx400Number => Cfx400Number.one.divide(x);

/** x! for an integer from 0 to 69. */
export function factorial(x: Cfx400Number): Cfx400Number {
  const n = x.toInteger();
  if (n === undefined || n < 0n || n > maxFactorial) {
    throw new ArithmeticError();
  }

  let product = 1n;
  for (let factor = 2n; factor <= n; factor++) {
    product *= factor;
  }

  return Cfx400Number.fromInteger(product);
}

/** °′″ ← for |x| below 10^96: only its range; `formatSexagesimal` writes the text. */
export const requireSexagesimalRange = (x: Cfx400Number): void => require(x.abs().compareTo(sexagesimalLimit) < 0);

function require(isInRange: boolean): void {
  if (!isInRange) {
    throw new ArithmeticError();
  }
}

const isOdd = (n: bigint): boolean => n % 2n !== 0n;

const withSign = (x: Cfx400Number, isNegative: boolean): Cfx400Number => (isNegative ? x.negate() : x);

/** Exact, because the last digit of the smallest number is at 10^-110. */
function toFixed(x: Cfx400Number): bigint {
  return x.toFixed(places);
}

/** Rounds a fixed-point number × 10^power to the working digits, then to 12. */
function round(value: bigint, power = 0): Cfx400Number {
  const surplus = countDigits(value) - workingDigits;
  if (surplus > 0) {
    const unit = powerOfTen(surplus);
    value = (value + (value < 0n ? -unit : unit) / 2n) / unit;
    power += surplus;
  }

  return Cfx400Number.round(value, 1n, power - places);
}

/** The n of a y that equals 1/n, rounded to 12 digits. */
function findReciprocalInteger(y: Cfx400Number): bigint {
  const value = toFixed(y.abs());
  require(value < one);
  const size = (one * one / value + one / 2n) / one;
  const n = y.isNegative ? -size : size;
  require(reciprocal(Cfx400Number.fromInteger(n)).equals(y));
  return n;
}

/** The natural logarithm of a fixed-point number. */
function ln(x: bigint): bigint {
  require(x > 0n);

  // x = mantissa × 10^exponent. The mantissa from 0.3 to 3 keeps the series short, and an x near 1 keeps its digits.
  let exponent = countDigits(x) - 1 - places;
  if (shift(x, -exponent) > 3n * one) {
    exponent++;
  }

  const mantissa = shift(x, -exponent);
  return 2n * inverseHyperbolicTangentSeries((mantissa - one) * one / (mantissa + one)) + BigInt(exponent) * ln10;
}

/** e to the power of x, if x ÷ ln 10 < 100. */
function expInRange(x: bigint): Cfx400Number {
  require(x < 100n * ln10);
  return exp(x);
}

function exp(x: bigint): Cfx400Number {
  if (x < -exponentLimit * one) {
    return Cfx400Number.zero;
  }

  // e^x = sum × 10^power, so that small results keep their digits.
  const power = x / ln10;
  const rest = x - power * ln10;
  let sum = one;
  let term = one;
  for (let n = 1n; term !== 0n; n++) {
    term = term * rest / one / n;
    sum += term;
  }

  return round(sum, Number(power));
}

function sineAndCosine(x: Cfx400Number, unit: AngleUnit): [sine: bigint, cosine: bigint] {
  const [quadrant, radians] = splitAngle(x.abs(), unit);
  const s = alternatingSeries(radians, radians, 1n);
  const c = alternatingSeries(one, radians, 0n);
  const [sine, cosine] = quadrant === 0 ? [s, c] : quadrant === 1 ? [c, -s] : quadrant === 2 ? [-s, -c] : [-c, s];
  return [x.isNegative ? -sine : sine, cosine];
}

/**
 * The quadrant from 0 to 3 and the rest in it, in radians. In DEG and GRA, multiples of a right angle have no rest, so
 * their sine or cosine is exactly zero. The ranges: DEG |x| < 1440°, RAD |x| ≤ 8π, GRA |x| < 1600.
 */
function splitAngle(angle: Cfx400Number, unit: AngleUnit): [quadrant: number, radians: bigint] {
  const value = toFixed(angle);
  if (unit === 'Rad') {
    require(value <= 8n * piFixed);
    return [Number(2n * value / piFixed % 4n), 2n * value % piFixed / 2n];
  }

  const [rightAngle, limit] = unit === 'Deg' ? [90n, 1440n] : [100n, 1600n];
  require(value < limit * one);
  const rest = value % (rightAngle * one);
  return [Number(value / (rightAngle * one) % 4n), rest * piFixed / (2n * rightAngle * one)];
}

const fromRadians = (radians: bigint, unit: AngleUnit): bigint =>
  unit === 'Rad' ? radians : radians * (unit === 'Deg' ? 180n : 200n) * one / piFixed;

function arcSineRadians(x: Cfx400Number): bigint {
  require(x.abs().compareTo(Cfx400Number.one) <= 0);
  const sine = toFixed(x);
  return angle(integerSquareRoot(one * one - sine * sine), sine);
}

/** The angle of a point in radians, above −π and at most π. */
function angle(horizontal: bigint, vertical: bigint): bigint {
  if (vertical < 0n) {
    return -angle(horizontal, -vertical);
  }

  if (horizontal < 0n) {
    return piFixed - angle(-horizontal, vertical);
  }

  if (vertical > horizontal) {
    return piFixed / 2n - angle(vertical, horizontal);
  }

  if (vertical === 0n) {
    return vertical;
  }

  // Halving the angle three times shortens the series.
  const halvings = 3;
  let tangent = vertical * one / horizontal;
  for (let i = 0; i < halvings; i++) {
    tangent = tangent * one / (one + integerSquareRoot(one * one + tangent * tangent));
  }

  return arcTangentSeries(tangent) << BigInt(halvings);
}

/** The series of the sine (from x, degree 1) or of the cosine (from 1, degree 0). */
function alternatingSeries(firstTerm: bigint, x: bigint, firstDegree: bigint): bigint {
  const square = x * x / one;
  let sum = firstTerm;
  let term = firstTerm;
  for (let n = firstDegree + 2n; term !== 0n; n += 2n) {
    term = -term * square / one / (n * (n - 1n));
    sum += term;
  }

  return sum;
}

function arcTangentSeries(x: bigint): bigint {
  return oddPowerSeries(x, -(x * x / one));
}

function inverseHyperbolicTangentSeries(x: bigint): bigint {
  return oddPowerSeries(x, x * x / one);
}

/** x + x·factor/3 + x·factor²/5 + … */
function oddPowerSeries(x: bigint, factor: bigint): bigint {
  let sum = x;
  let power = x;
  for (let n = 3n; power !== 0n; n += 2n) {
    power = power * factor / one;
    sum += power / n;
  }

  return sum;
}

/** The integer square root, rounded down. */
function integerSquareRoot(value: bigint): bigint {
  if (value === 0n) {
    return value;
  }

  // Newton's method falls from a start above the root until it reaches it. A hex digit has 4 bits, so 2 in the root.
  let root = 1n << BigInt(value.toString(16).length * 2);
  while (true) {
    const next = (root + value / root) >> 1n;
    if (next >= root) {
      return root;
    }

    root = next;
  }
}
