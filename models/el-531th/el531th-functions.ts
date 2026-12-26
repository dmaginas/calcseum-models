import type { AngularUnit } from './angular-unit';
import { ArithmeticError, DivideByZeroError } from './arithmetic-error';
import { abs, countDigits, digits, El531thNumber, maxExponent, powerOfTen } from './el531th-number';
import { Fraction } from './fraction';

/**
 * The functions and conversions as exact mathematics, rounded to 14 digits. Each one throws an `ArithmeticError` outside
 * its range (el531th-behaviour.md, table [16]), also where mathematics allows more, and for a result from 10^100 on.
 */

/** Decimal places of the fixed-point numbers. The smallest result, 10^-99, still has about 60 correct digits. */
const places = 160;

/**
 * Results are first rounded to this many digits. This removes the tiny error of the series, so that exact results stay
 * exact and ties are recognized as ties.
 */
const workingDigits = 50;

/** e to minus this power is far below the smallest number. */
const exponentLimit = 1000n;

/**
 * So many units of the 14th digit an angle in RAD can differ from a multiple of π/2, because the key π and each step of
 * the calculation are rounded.
 */
const angleTolerance = 2n;

const maxFactorial = 69n;
const maxSelection = 9_999_999_999n;

const one = powerOfTen(places);
const ln10 = 6n * inverseHyperbolicTangentSeries(one / 3n) + 2n * inverseHyperbolicTangentSeries(one / 9n); // 3 ln 2 + ln 1.25
const piFixed = 16n * arcTangentSeries(one / 5n) - 4n * arcTangentSeries(one / 239n); // Machin

const numberOne = El531thNumber.create(1, 0);

/** The limit of eˣ, sinh, cosh, and tanh. */
const largestPowerOfE = El531thNumber.create(2_302_585_092, -7);
const cubeLimit = El531thNumber.create(215_443_469, 25);
const inverseHyperbolicLimit = El531thNumber.create(1, 50);

/** The number that the key π enters. */
export const pi: El531thNumber = round(piFixed);

export const sine = (x: El531thNumber, unit: AngularUnit): El531thNumber => round(sineAndCosine(x, unit)[0]);

export const cosine = (x: El531thNumber, unit: AngularUnit): El531thNumber => round(sineAndCosine(x, unit)[1]);

export function tangent(x: El531thNumber, unit: AngularUnit): El531thNumber {
  const [sine, cosine] = sineAndCosine(x, unit);
  if (cosine === 0n) {
    throw new DivideByZeroError(); // At 90° and the like, the division by zero is the error.
  }

  return round(sine * one / cosine);
}

export const arcSine = (x: El531thNumber, unit: AngularUnit): El531thNumber =>
  round(fromRadians(arcSineRadians(x), unit));

export const arcCosine = (x: El531thNumber, unit: AngularUnit): El531thNumber =>
  round(fromRadians(piFixed / 2n - arcSineRadians(x), unit));

export const arcTangent = (x: El531thNumber, unit: AngularUnit): El531thNumber =>
  round(fromRadians(angle(one, toFixed(x)), unit));

export function hyperbolicSine(x: El531thNumber): El531thNumber {
  const [power, inverse] = powersOfE(x);
  return round((power - inverse) / 2n);
}

export function hyperbolicCosine(x: El531thNumber): El531thNumber {
  const [power, inverse] = powersOfE(x);
  return round((power + inverse) / 2n);
}

export function hyperbolicTangent(x: El531thNumber): El531thNumber {
  const [power, inverse] = powersOfE(x);
  return round((power - inverse) * one / (power + inverse));
}

export function arcHyperbolicSine(x: El531thNumber): El531thNumber {
  require(isBelow(absolute(x), inverseHyperbolicLimit));
  const value = toFixed(absolute(x));
  const result = round(ln(value + squareRootOf(value * value + one * one)));
  return x.isNegative ? result.negate() : result;
}

export function arcHyperbolicCosine(x: El531thNumber): El531thNumber {
  require(!isBelow(x, numberOne) && isBelow(x, inverseHyperbolicLimit));
  const value = toFixed(x);
  return round(ln(value + squareRootOf(value * value - one * one)));
}

export function arcHyperbolicTangent(x: El531thNumber): El531thNumber {
  require(isBelow(absolute(x), numberOne));
  const value = toFixed(x);
  return round(ln((one + value) * one / (one - value)) / 2n);
}

export const naturalLogarithm = (x: El531thNumber): El531thNumber => round(ln(toFixed(x)));

export const commonLogarithm = (x: El531thNumber): El531thNumber => round(ln(toFixed(x)) * one / ln10);

/** eˣ */
export function exponential(x: El531thNumber): El531thNumber {
  require(!isBelow(largestPowerOfE, x));
  return exp(toFixed(x));
}

/** 10ˣ */
export const powerOfTenOf = (x: El531thNumber): El531thNumber => expInRange(toFixed(x) * ln10 / one);

export const square = (x: El531thNumber): El531thNumber => x.multiply(x);

export function cube(x: El531thNumber): El531thNumber {
  require(isBelow(absolute(x), cubeLimit));
  return El531thNumber.create(x.signedMantissa ** 3n, 3 * (x.exponent - (digits - 1)));
}

export const reciprocal = (x: El531thNumber): El531thNumber => numberOne.divide(x);

export function squareRoot(x: El531thNumber): El531thNumber {
  require(!x.isNegative);
  return round(squareRootOf(toFixed(x) * one));
}

export function cubeRoot(x: El531thNumber): El531thNumber {
  if (x.isZero) {
    return x;
  }

  const root = exp(ln(toFixed(absolute(x))) / 3n);
  return x.isNegative ? root.negate() : root;
}

/** yˣ: a negative base takes an integer or 1/n with an odd n as exponent. */
export function power(y: El531thNumber, x: El531thNumber): El531thNumber {
  if (y.isZero) {
    require(!x.isNegative && !x.isZero);
    return y;
  }

  if (!y.isNegative) {
    return expInRange(ln(toFixed(y)) * toFixed(x) / one);
  }

  const logarithm = ln(toFixed(y.negate()));
  const exponent = findInteger(x);
  if (exponent !== null) {
    return withSign(expInRange(logarithm * exponent), exponent % 2n !== 0n);
  }

  const root = findReciprocalInteger(x);
  require(root % 2n !== 0n);
  return expInRange(logarithm / root).negate();
}

/** ˣ√y: a negative radicand takes an odd integer or 1/n as index. */
export function root(x: El531thNumber, y: El531thNumber): El531thNumber {
  require(!x.isZero);
  if (y.isZero) {
    require(!x.isNegative);
    return y;
  }

  if (!y.isNegative) {
    return expInRange(ln(toFixed(y)) * one / toFixed(x));
  }

  const logarithm = ln(toFixed(y.negate()));
  const index = findInteger(x);
  if (index !== null) {
    require(index % 2n !== 0n);
    return expInRange(logarithm / index).negate();
  }

  const exponent = findReciprocalInteger(x);
  return withSign(expInRange(logarithm * exponent), exponent % 2n !== 0n);
}

/** n! */
export function factorial(x: El531thNumber): El531thNumber {
  const n = readCount(x, maxFactorial);
  return El531thNumber.create(product(1n, n), 0);
}

/** nPr = n! ÷ (n − r)! */
export const permutations = (n: El531thNumber, r: El531thNumber): El531thNumber =>
  El531thNumber.create(countPermutations(n, r)[0], 0);

/** nCr = nPr ÷ r!; its range is that of nPr too. */
export function combinations(n: El531thNumber, r: El531thNumber): El531thNumber {
  const [permutations, chosen] = countPermutations(n, r);
  require(chosen <= maxFactorial);
  return El531thNumber.create(permutations / product(1n, chosen), 0);
}

/** DRG▶: from DEG to RAD, from RAD to GRAD, or from GRAD to DEG. */
export function convertToNextUnit(x: El531thNumber, unit: AngularUnit): El531thNumber {
  switch (unit) {
    case 'Deg':
      return round(toFixed(x) * piFixed / (180n * one));
    case 'Rad':
      return round(toFixed(x) * 200n * one / piFixed);
    case 'Grad':
      return x.multiply(El531thNumber.create(9, -1));
  }
}

/** →rθ. The angle is above −180° and at most 180°; that of the origin is 0. */
export function toPolar(x: El531thNumber, y: El531thNumber, unit: AngularUnit): [r: El531thNumber, theta: El531thNumber] {
  const [horizontal, vertical] = [toFixed(x), toFixed(y)];
  return [
    round(squareRootOf(horizontal * horizontal + vertical * vertical)),
    round(fromRadians(angle(horizontal, vertical), unit)),
  ];
}

/** →xy */
export function toRectangular(
  r: El531thNumber, theta: El531thNumber, unit: AngularUnit,
): [x: El531thNumber, y: El531thNumber] {
  require(!r.isNegative);
  const [sine, cosine] = sineAndCosine(theta, unit);
  return [round(toFixed(r) * cosine / one), round(toFixed(r) * sine / one)];
}

/** x + p % of x; a negative p takes the percentage away. */
export function addPercent(x: El531thNumber, p: El531thNumber): El531thNumber {
  const power = p.exponent - (digits - 1);
  const shift = Math.min(power, 0);
  const percentage = 100n * powerOfTen(-shift) + p.signedMantissa * powerOfTen(power - shift);
  return El531thNumber.create(x.signedMantissa * percentage, x.exponent - (digits - 1) + shift - 2);
}

/** p % of x */
export const takePercent = (x: El531thNumber, p: El531thNumber): El531thNumber =>
  El531thNumber.create(x.signedMantissa * p.signedMantissa, x.exponent + p.exponent - 2 * (digits - 1) - 2);

/** The number of which x is p %. */
export function divideByPercent(x: El531thNumber, p: El531thNumber): El531thNumber {
  if (p.isZero) {
    throw new DivideByZeroError();
  }

  return El531thNumber.fromRatio(x.signedMantissa, p.signedMantissa, x.exponent - p.exponent + 2);
}

/** ln with all places of the fixed-point numbers, for a calculation that goes on with it. */
export const exactLogarithm = (x: El531thNumber): Fraction => Fraction.create(ln(toFixed(x)), one);

/** eˣ of an exact argument. Only the result has to be below 10^100. */
export const exponentialOfFraction = (x: Fraction): El531thNumber => expInRange(x.numerator * one / x.denominator);

/** The root with at least as many digits as the fixed-point numbers have places. That of a square is exact. */
export function squareRootOfFraction(x: Fraction): Fraction {
  require(x.numerator >= 0n);
  return Fraction.create(squareRootOf(x.numerator * x.denominator * one * one), x.denominator * one);
}

function require(isInRange: boolean): void {
  if (!isInRange) {
    throw new ArithmeticError();
  }
}

const absolute = (x: El531thNumber): El531thNumber => (x.isNegative ? x.negate() : x);

const isBelow = (x: El531thNumber, limit: El531thNumber): boolean => toFixed(x) < toFixed(limit);

const withSign = (x: El531thNumber, isNegative: boolean): El531thNumber => (isNegative ? x.negate() : x);

/** Exact, because the last digit of the smallest number is at 10^-112. */
const toFixed = (x: El531thNumber): bigint => x.signedMantissa * powerOfTen(places + x.exponent - (digits - 1));

/** Rounds value × 10^power to the working digits, then to 14. */
function round(value: bigint, power = 0): El531thNumber {
  const surplus = countDigits(value) - workingDigits;
  if (surplus > 0) {
    const unit = powerOfTen(surplus);
    const sign = value < 0n ? -1n : value > 0n ? 1n : 0n;
    value = (value + sign * unit / 2n) / unit;
    power += surplus;
  }

  return El531thNumber.create(value, power - places);
}

function findInteger(x: El531thNumber): bigint | null {
  const value = toFixed(x);
  return value % one === 0n ? value / one : null;
}

/** The n of an x that equals 1/n, rounded to 14 digits. */
function findReciprocalInteger(x: El531thNumber): bigint {
  const value = toFixed(absolute(x));
  require(value < one);
  let n = (one * one / value + one / 2n) / one;
  n = x.isNegative ? -n : n;
  require(numberOne.divide(El531thNumber.create(n, 0)).equals(x));
  return n;
}

function readCount(x: El531thNumber, limit: bigint): bigint {
  const count = findInteger(x);
  require(count !== null && count >= 0n && count <= limit);
  return count!;
}

function countPermutations(n: El531thNumber, r: El531thNumber): [permutations: bigint, chosen: bigint] {
  const all = readCount(n, maxSelection);
  const chosen = readCount(r, all);
  return [product(all - chosen + 1n, all), chosen];
}

/** The product of all integers from first to last; it stops with an error at 10^100. */
function product(first: bigint, last: bigint): bigint {
  const limit = powerOfTen(maxExponent + 1);
  let product = 1n;
  for (let factor = last; factor >= first; factor--) {
    product *= factor;
    require(product < limit);
  }

  return product;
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

const shift = (value: bigint, power: number): bigint =>
  power >= 0 ? value * powerOfTen(power) : value / powerOfTen(-power);

/** e to the power of x, if −10^100 < x ÷ ln 10 < 100. */
function expInRange(x: bigint): El531thNumber {
  require(x < 100n * ln10 && x > -powerOfTen(100) * ln10);
  return exp(x);
}

function exp(x: bigint): El531thNumber {
  if (x < -exponentLimit * one) {
    return El531thNumber.zero;
  }

  const [value, power] = expSeries(x);
  return round(value, power);
}

/** e^x = value × 10^power, so that small results keep their digits. */
function expSeries(x: bigint): [value: bigint, power: number] {
  const power = x / ln10;
  const rest = x - power * ln10;
  let sum = one;
  let term = one;
  for (let n = 1n; term !== 0n; n++) {
    term = term * rest / one / n;
    sum += term;
  }

  return [sum, Number(power)];
}

/** eˣ and e⁻ˣ in the range of the hyperbolic functions. */
function powersOfE(x: El531thNumber): [power: bigint, inverse: bigint] {
  require(!isBelow(largestPowerOfE, absolute(x)));
  const [value, power] = expSeries(toFixed(absolute(x)));
  const powerOfE = shift(value, power);
  const inverse = one * one / powerOfE;
  return x.isNegative ? [inverse, powerOfE] : [powerOfE, inverse];
}

function sineAndCosine(x: El531thNumber, unit: AngularUnit): [sine: bigint, cosine: bigint] {
  const [quadrant, radians] = splitAngle(absolute(x), unit);
  let sine = alternatingSeries(radians, radians, 1n);
  let cosine = alternatingSeries(one, radians, 0n);
  switch (quadrant) {
    case 0:
      break;
    case 1:
      [sine, cosine] = [cosine, -sine];
      break;
    case 2:
      [sine, cosine] = [-sine, -cosine];
      break;
    default:
      [sine, cosine] = [-cosine, sine];
  }

  return [x.isNegative ? -sine : sine, cosine];
}

/**
 * The quadrant from 0 to 3 and the rest in it. Multiples of a right angle have no rest, so their sine or cosine is
 * exactly zero. In RAD, a number that is almost such a multiple counts as this multiple, except for 0.
 */
function splitAngle(angle: El531thNumber, unit: AngularUnit): [quadrant: number, radians: bigint] {
  const value = toFixed(angle);
  const tenToTen = powerOfTen(10);
  if (unit === 'Rad') {
    require(value < piFixed * tenToTen / 180n);
    const nearest = (2n * value + piFixed / 2n) / piFixed;
    if (nearest !== 0n) {
      const multiple = round(nearest * piFixed / 2n);
      const unitOfLastDigit = powerOfTen(places + multiple.exponent - (digits - 1));
      if (abs(value - toFixed(multiple)) <= angleTolerance * unitOfLastDigit) {
        return [Number(nearest % 4n), 0n];
      }
    }

    const quadrants = 2n * value / piFixed;
    const doubledRest = 2n * value % piFixed;
    return [Number(quadrants % 4n), doubledRest / 2n];
  }

  const rightAngle = unit === 'Deg' ? 90n : 100n;
  require(value * 90n < tenToTen * rightAngle * one);
  const count = value / (rightAngle * one);
  const rest = value % (rightAngle * one);
  return [Number(count % 4n), rest * piFixed / (2n * rightAngle * one)];
}

function fromRadians(radians: bigint, unit: AngularUnit): bigint {
  switch (unit) {
    case 'Deg':
      return radians * 180n * one / piFixed;
    case 'Rad':
      return radians;
    case 'Grad':
      return radians * 200n * one / piFixed;
  }
}

function arcSineRadians(x: El531thNumber): bigint {
  require(!isBelow(numberOne, absolute(x)));
  const sine = toFixed(x);
  return angle(squareRootOf(one * one - sine * sine), sine);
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
  const halvings = 3n;
  let tangent = vertical * one / horizontal;
  for (let i = 0n; i < halvings; i++) {
    tangent = tangent * one / (one + squareRootOf(one * one + tangent * tangent));
  }

  return arcTangentSeries(tangent) << halvings;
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
function squareRootOf(value: bigint): bigint {
  if (value === 0n) {
    return value;
  }

  // Newton's method falls from a start above the root until it reaches it.
  let root = 1n << BigInt(Math.trunc((value.toString(2).length + 1) / 2));
  for (;;) {
    const next = (root + value / root) >> 1n;
    if (next >= root) {
      return root;
    }

    root = next;
  }
}
