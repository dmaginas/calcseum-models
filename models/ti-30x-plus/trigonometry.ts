import * as Arithmetic from './arithmetic';
import { abs, countDigits, powerOfTen } from './big-integer';
import { PiMultiple, Surd } from './forms';
import { lazy } from './lazy';
import type { AngleUnit } from './number-format';
import * as Powers from './powers';
import { Rational } from './rational';
import { Ti30xException } from './ti30x-error';
import { Ti30xNumber } from './ti30x-number';
import { Value } from './value';

/** The functions of the keys sin, cos, and tan, and those of the tab R◂▸P. */
export type AngleFunction =
  | 'Sin'
  | 'ArcSin'
  | 'Sinh'
  | 'ArSinh'
  | 'Cos'
  | 'ArcCos'
  | 'Cosh'
  | 'ArCosh'
  | 'Tan'
  | 'ArcTan'
  | 'Tanh'
  | 'ArTanh'
  | 'PolarToX'
  | 'PolarToY'
  | 'RectangularToR'
  | 'RectangularToTheta';

/**
 * The mathematics of angles (sections Angles and trigonometry and Own choices of story 9). Values are exact for exact
 * angles that are multiples of 30° or 45°; all others are calculated with far more than 13 digits on whole numbers and
 * then rounded.
 */

/** Digits of the fixed point numbers of the series, counted from the first digit of the argument. */
const leadingPlaces = 45;

const placesOfPi = 250;

/** The digits of a sum of squares up to which its square factors are searched. */
const longestRadicand = 40;

/**
 * π with 250 places. An angle up to 1E100 loses 100 of them in its whole turns, and may then lie very near a
 * quarter turn.
 */
export const pi = Rational.create(
  BigInt(
    '314159265358979323846264338327950288419716939937510582097494459230781640628620899862'
      + '803482534211706798214808651328230664709384460955058223172535940812848111745028410270'
      + '19385211055596446229489549303819644288109756659334461284756482337867831652712019091'),
  powerOfTen(placesOfPi));

/**
 * A number whose numerator and denominator can have common factors, for steps with the many digits of π, where the
 * lowest terms would take long. The denominator is above 0.
 */
export interface Fraction {
  readonly numerator: bigint;
  readonly denominator: bigint;
}

const two = Rational.fromInteger(2);

const halfPi = pi.divide(two);

/** The series of atan and atanh are fast up to this argument. */
const largestSeriesArgument = Rational.create(1n, 3n);

/** From here on, tanh is 1 to far more than 13 digits. */
const largestTanhArgument = Rational.fromInteger(50);

/** Below this, a decimal angle in RAD can count as a multiple of π/2. */
const largestQuarterAngle = Rational.fromInteger(1000);

/** Below this, sinh⁻¹ is calculated with the series. */
const quarter = Rational.create(1n, 4n);

/** The sines of 0°, 15°, … 90°; null where the value is not exact on the calculator. */
const sines = lazy((): readonly (Surd | null)[] => [
  Surd.of(Rational.zero), null, Surd.of(Rational.create(1n, 2n)), rootOver(2n, 2n), rootOver(3n, 2n), null,
  Surd.of(Rational.one),
]);

/** The tangents of 0°, 15°, … 75°; null as for `sines`. */
const tangents = lazy((): readonly (Surd | null)[] => [
  Surd.of(Rational.zero), null, rootOver(3n, 3n), Surd.of(Rational.one), rootOver(3n, 1n), null,
]);

/**
 * @param args One argument for the functions of the keys, (r,θ) or (x,y) for those of R◂▸P. The caller checks their number.
 * @param unit The unit of the angles that go in or come out; hyperbolic functions ignore it.
 * @throws Ti30xException Domain or Overflow.
 */
export function evaluate(name: AngleFunction, args: readonly Value[], unit: AngleUnit): Value {
  const first = args[0]!;
  const { angle, unit: angleUnit } = unconverted(args.at(-1)!, unit);
  switch (name) {
    case 'Sin': return exactSine(angle, angleUnit, 0) ?? Value.decimal(sine(angle, angleUnit, 0));
    case 'Cos': return exactSine(angle, angleUnit, 1) ?? Value.decimal(sine(angle, angleUnit, 1));
    case 'Tan': return tangentOf(angle, angleUnit);
    case 'ArcSin': return arcSine(first, unit);
    case 'ArcCos': return arcCosine(first, unit);
    case 'ArcTan': return theta(Value.exact(Rational.one), first, unit);
    case 'Sinh': return decimalOf(sinh(approximate(first)));
    case 'Cosh': return decimalOf(cosh(approximate(first)));
    case 'Tanh': return decimalOf(tanh(approximate(first)));
    case 'ArSinh': return Value.decimal(arSinh(approximate(first)));
    case 'ArCosh': return Value.decimal(arCosh(approximate(first)));
    case 'ArTanh': return Value.decimal(arTanh(approximate(first)));
    case 'PolarToX': return coordinate(first, angle, angleUnit, 1);
    case 'PolarToY': return coordinate(first, angle, angleUnit, 0);
    case 'RectangularToR': return radiusOf(first, args[1]!);
    case 'RectangularToTheta': return theta(first, args[1]!, unit);
  }
}

/**
 * The angle in another unit, exact where the values are: 30° is π/6 in RAD.
 * @throws Ti30xException Overflow.
 */
export function convert(angle: Value, from: AngleUnit, to: AngleUnit): Value {
  if (from === to) {
    return angle;
  }

  const converted = inUnit(angle, from, to);
  return converted.isDecimal ? converted.with({ unconverted: { number: approximate(angle), unit: from } }) : converted;
}

/** The angle that goes into a function: before the rounding of a unit sign, if there is one behind it. */
function unconverted(angle: Value, unit: AngleUnit): { angle: Value; unit: AngleUnit } {
  const before = angle.unconverted;
  return before === null ? { angle, unit } : { angle: new Value(before.number, true), unit: before.unit };
}

function inUnit(angle: Value, from: AngleUnit, to: AngleUnit): Value {
  if (from !== 'Radian' && to !== 'Radian') {
    return Arithmetic.multiply(angle, Value.exact(Rational.create(quarterTurn(to), quarterTurn(from))));
  }

  const quarters = exactQuarters(angle, from);
  if (quarters !== null) {
    return angle.isDecimal ? angleOf(quarters.multiply(halfPi), to) : angleOfQuarters(quarters, to);
  }

  if (from === 'Radian') {
    const count = quarterTurnsOf(angle);
    return count !== null
      ? Value.decimal(Rational.fromInteger(count * quarterTurn(to)))
      : angleOf(approximate(angle), to);
  }

  return Value.decimal(approximate(angle).divide(Rational.fromInteger(quarterTurn(from))).multiply(halfPi));
}

// ---- Angles ----

/** A quarter turn in degrees or grads. */
const quarterTurn = (unit: AngleUnit): bigint => (unit === 'Degree' ? 90n : 100n);

/** The angle in quarter turns if that is a rational number, else null. */
function exactQuarters(angle: Value, unit: AngleUnit): Rational | null {
  if (unit === 'Radian') {
    if (angle.form instanceof PiMultiple) {
      return angle.form.factor.multiply(two);
    }

    return angle.form === null && angle.number.isZero ? Rational.zero : null;
  }

  return angle.form === null ? angle.number.divide(Rational.fromInteger(quarterTurn(unit))) : null;
}

/**
 * Own choice: a decimal angle in RAD below 1000 with the same 13 digits as a multiple of π/2 counts as this multiple.
 * @returns The number of quarter turns, or null for any other angle.
 */
function quarterTurnsOf(radians: Value): bigint | null {
  const number = radians.number;
  if (!radians.isDecimal || number.abs().isAtLeast(largestQuarterAngle)) {
    return null;
  }

  // Most angles are far from a multiple, which already the digits of a `number` show.
  const rough = Number(number.numerator) / Number(number.denominator);
  const distance = rough - (Math.round(rough / (Math.PI / 2)) * (Math.PI / 2));
  if (Math.abs(distance) > 1e-11 * Math.abs(rough)) {
    return null;
  }

  const count = nearest(number.divide(halfPi));
  const multiple = Rational.fromInteger(count).multiply(halfPi);
  return Ti30xNumber.roundTo(multiple, Ti30xNumber.digits).toRational().equals(number) ? count : null;
}

/** The exact value of an angle in quarter turns. */
const angleOfQuarters = (quarters: Rational, unit: AngleUnit): Value => (unit === 'Radian'
  ? Value.ofPi(quarters.divide(two))
  : Value.exact(quarters.multiply(Rational.fromInteger(quarterTurn(unit)))));

/** The decimal value of an angle in radians. */
const angleOf = ({ numerator, denominator }: Fraction, unit: AngleUnit): Value => decimalOf(unit === 'Radian'
  ? { numerator, denominator }
  : { numerator: numerator * halfPi.denominator * quarterTurn(unit), denominator: denominator * halfPi.numerator });

/**
 * The angle as a number of quarter turns and a rest in radians of at most an eighth turn. The rest keeps its digits
 * also beside a multiple of a quarter turn, so that cos near 90° is as good as sin near 0°.
 */
function reduce(angle: Value, unit: AngleUnit): { quadrant: number; remainder: Fraction } {
  const quarters = exactQuarters(angle, unit)
    ?? (unit === 'Radian' ? null : approximate(angle).divide(Rational.fromInteger(quarterTurn(unit))));
  if (quarters !== null) {
    const count = nearest(quarters);
    const rest = quarters.numerator - (count * quarters.denominator);
    return {
      quadrant: modulo(count, 4),
      remainder: { numerator: rest * halfPi.numerator, denominator: quarters.denominator * halfPi.denominator },
    };
  }

  const multiple = quarterTurnsOf(angle);
  if (multiple !== null) {
    return { quadrant: modulo(multiple, 4), remainder: Rational.zero };
  }

  // The angle and a quarter turn over the same denominator.
  const radians = approximate(angle);
  const whole = radians.numerator * halfPi.denominator;
  const turn = radians.denominator * halfPi.numerator;
  const count = nearest({ numerator: whole, denominator: turn });
  return {
    quadrant: modulo(count, 4),
    remainder: { numerator: whole - (count * turn), denominator: radians.denominator * halfPi.denominator },
  };
}

/** An exact angle as a multiple of 15°, from 0 to 23, if it is a multiple of 30° or 45°, else null. */
function tableAngle(angle: Value, unit: AngleUnit): number | null {
  const quarters = angle.isDecimal ? null : exactQuarters(angle, unit);
  const steps = quarters?.multiply(Rational.fromInteger(6)) ?? null;
  if (steps === null || !steps.isWhole) {
    return null;
  }

  const step = modulo(steps.numerator, 24);
  return step % 2 === 0 || step % 3 === 0 ? step : null;
}

// ---- sin, cos, tan ----

/** @param quarters The quarter turns to add: 0 for the sine, 1 for the cosine. */
function exactSine(angle: Value, unit: AngleUnit, quarters: number): Value | null {
  const place = tableAngle(angle, unit);
  if (place === null) {
    return null;
  }

  const step = (place + (6 * quarters)) % 24;
  const half = step % 12;
  const value = Value.ofSurd(sines()[half > 6 ? 12 - half : half]!);
  return step >= 12 ? Arithmetic.negate(value) : value;
}

/** @param quarters As for `exactSine`. */
function sine(angle: Value, unit: AngleUnit, quarters: number): Rational {
  const { quadrant, remainder } = reduce(angle, unit);
  const { sine, cosine, places } = sineAndCosine(remainder, false);
  const turned = (quadrant + quarters) % 4;
  const size = turned % 2 === 0 ? sine : cosine;
  return Rational.createDecimal(turned < 2 ? size : -size, places);
}

/** @throws Ti30xException Domain at the odd quarter turns; Overflow very near them. */
function tangentOf(angle: Value, unit: AngleUnit): Value {
  const step = tableAngle(angle, unit);
  if (step !== null && step % 12 !== 6) {
    const half = step % 12;
    return half > 6 ? Arithmetic.negate(Value.ofSurd(tangents()[12 - half]!)) : Value.ofSurd(tangents()[half]!);
  }

  const { quadrant, remainder } = reduce(angle, unit);
  const { sine, cosine } = sineAndCosine(remainder, false);
  if (quadrant % 2 === 0) {
    return decimalOf({ numerator: sine, denominator: cosine });
  }

  if (sine === 0n) {
    throw new Ti30xException('Domain');
  }

  return decimalOf({ numerator: -cosine, denominator: sine });
}

// ---- Inverse functions ----

function arcSine(value: Value, unit: AngleUnit): Value {
  const sine = inDomain(value);
  const step = tableStep(value, sines());
  return step !== null
    ? angleOfQuarters(Rational.create(BigInt(step), 6n), unit)
    : angleOf(arcTangentOf(otherLeg(sine), sine), unit);
}

function arcCosine(value: Value, unit: AngleUnit): Value {
  const cosine = inDomain(value);
  const step = tableStep(value, sines());
  return step !== null
    ? angleOfQuarters(Rational.create(BigInt(6 - step), 6n), unit)
    : angleOf(arcTangentOf(cosine, otherLeg(cosine)), unit);
}

/** @throws Ti30xException Domain for a value above 1 or below −1. */
function inDomain(value: Value): Rational {
  const number = approximate(value);
  if (number.abs().isGreater(Rational.one)) {
    throw new Ti30xException('Domain');
  }

  return number;
}

/** √(1 − x²), with all digits also for x near 1. */
const otherLeg = (value: Rational): Rational =>
  squareRoot(Rational.one.subtract(value).multiply(Rational.one.add(value)));

/** The place of an exact value in a table, below 0 for a negative value; null if it is not there. */
function tableStep(value: Value, table: readonly (Surd | null)[]): number | null {
  if (value.isDecimal || value.form instanceof PiMultiple) {
    return null;
  }

  const surd = Arithmetic.surdOf(value);
  const opposite = Surd.scale(surd, Rational.one.negate());
  for (const [step, entry] of table.entries()) {
    if (entry === null) {
      continue;
    }

    if (areEqual(entry, surd)) {
      return step;
    }

    if (areEqual(entry, opposite)) {
      return -step;
    }
  }

  return null;
}

// ---- Coordinates ----

/**
 * r·cos θ or r·sin θ, rounded only once.
 * @param radius r, which may be negative.
 * @param angle θ.
 * @param unit The unit of θ.
 * @param quarters 1 for x, 0 for y.
 */
function coordinate(radius: Value, angle: Value, unit: AngleUnit, quarters: number): Value {
  const factor = radius.isDecimal ? null : exactSine(angle, unit, quarters);
  if (factor !== null) {
    const exact = Arithmetic.multiply(radius, factor);
    if (!exact.isDecimal) {
      return exact;
    }
  }

  return Value.decimal(approximate(radius).multiply(sine(angle, unit, quarters)));
}

/**
 * √(x² + y²), exact where the root is. The squares have no limit, so they cannot overflow.
 * @throws Ti30xException Overflow.
 */
function radiusOf(x: Value, y: Value): Value {
  const exact = x.isDecimal || y.isDecimal ? null : exactRadius(x, y);
  if (exact !== null) {
    return exact;
  }

  const [a, b] = [approximate(x), approximate(y)];
  return Value.decimal(squareRoot(a.multiply(a).add(b.multiply(b))));
}

/** @returns Null if the radius is not exact. */
function exactRadius(x: Value, y: Value): Value | null {
  if (isExactZero(x) || isExactZero(y)) {
    const other = isExactZero(x) ? y : x;
    return approximate(other).sign < 0 ? Arithmetic.negate(other) : other;
  }

  const legs = commonSurds(x, y);
  if (legs === null) {
    return null;
  }

  const square = Surd.add(Surd.multiply(legs.x, legs.x), Surd.multiply(legs.y, legs.y)).asRational;
  const root = square === null ? null : exactRoot(square);
  if (root === null) {
    return null;
  }

  if (!(x.form instanceof PiMultiple)) {
    const value = Value.ofSurd(root);
    return value.isDecimal ? null : value;
  }

  const factor = root.asRational;
  return factor === null ? null : Value.ofPi(factor);
}

/**
 * The root of a sum of squares, simplified. With many digits, only a rational root stays exact (own choice): the
 * search for square factors would take long, and such a root is shown as a decimal number anyway.
 * @returns Null if the root is not exact.
 */
function exactRoot(square: Rational): Surd | null {
  const radicand = square.numerator * square.denominator;
  if (countDigits(radicand) <= longestRadicand) {
    return Surd.squareRoot(square);
  }

  const root = Powers.integerRoot(radicand, 2);
  return root * root === radicand ? Surd.of(Rational.create(root, square.denominator)) : null;
}

/** The angle of the point (x,y), above −180° to 180°; 0 for (0,0). */
function theta(x: Value, y: Value, unit: AngleUnit): Value {
  const [a, b] = [approximate(x), approximate(y)];
  const found = x.isDecimal || y.isDecimal ? null : thetaStep(x, y);
  if (found !== null) {
    // The table gives the angle to the x-axis.
    const step = a.sign < 0 ? 12 - found : found;
    return angleOfQuarters(Rational.create(BigInt(b.sign < 0 ? -step : step), 6n), unit);
  }

  return angleOf(arcTangentOf(a, b), unit);
}

/**
 * The angle between the x-axis and the line to an exact point as a multiple of 15°, from 0 to 6.
 * @returns Null if the angle is not exact.
 */
function thetaStep(x: Value, y: Value): number | null {
  if (isExactZero(y)) {
    return 0;
  }

  if (isExactZero(x)) {
    return 6;
  }

  const legs = commonSurds(x, y);
  if (legs === null) {
    return null;
  }

  // y = x·tan θ needs no division, so it also works for a sum of roots.
  const opposite = Surd.scale(legs.y, Rational.one.negate());
  for (const [step, tangent] of tangents().entries()) {
    if (step === 0 || tangent === null) {
      continue;
    }

    const product = Surd.multiply(legs.x, tangent);
    if (areEqual(product, legs.y) || areEqual(product, opposite)) {
      return step;
    }
  }

  return null;
}

/**
 * Two exact values as sums of roots, or their factors if both are multiples of π.
 * @returns Null if only one is a multiple of π.
 */
function commonSurds(x: Value, y: Value): { x: Surd; y: Surd } | null {
  if (x.form instanceof PiMultiple && y.form instanceof PiMultiple) {
    return { x: Surd.of(x.form.factor), y: Surd.of(y.form.factor) };
  }

  return x.form instanceof PiMultiple || y.form instanceof PiMultiple
    ? null
    : { x: Arithmetic.surdOf(x), y: Arithmetic.surdOf(y) };
}

// ---- Hyperbolic functions ----

/** @throws Ti30xException Overflow. */
function sinh(x: Rational): Fraction {
  // For a small x, the two powers of e nearly cancel.
  if (x.abs().isLess(Rational.one)) {
    const { sine, places } = sineAndCosine(x, true);
    return { numerator: sine, denominator: powerOfTen(places) };
  }

  // (p − 1/p) / 2 for the power p of e.
  const { numerator: n, denominator: d } = Powers.exp(x.abs());
  return { numerator: BigInt(x.sign) * ((n * n) - (d * d)), denominator: 2n * n * d };
}

/** @throws Ti30xException Overflow. */
function cosh(x: Rational): Fraction {
  const { numerator: n, denominator: d } = Powers.exp(x.abs());
  return { numerator: (n * n) + (d * d), denominator: 2n * n * d };
}

function tanh(x: Rational): Fraction {
  if (x.abs().isGreater(largestTanhArgument)) {
    return Rational.fromInteger(x.sign);
  }

  if (x.abs().isLess(Rational.one)) {
    const { sine, cosine } = sineAndCosine(x, true);
    return { numerator: sine, denominator: cosine };
  }

  // (p − 1/p) / (p + 1/p) for the power p of e.
  const { numerator: n, denominator: d } = Powers.exp(x.abs());
  return { numerator: BigInt(x.sign) * ((n * n) - (d * d)), denominator: (n * n) + (d * d) };
}

function arSinh(x: Rational): Rational {
  const size = x.abs();
  const root = squareRoot(x.multiply(x).add(Rational.one));
  if (size.isLess(quarter)) {
    return rationalOf(inverseSeries(x.divide(root), true));
  }

  const result = Powers.ln(size.add(root));
  return x.sign < 0 ? result.negate() : result;
}

/**
 * cosh⁻¹(x) = 2·sinh⁻¹(√((x − 1)/2)) keeps all digits also near 1.
 * @throws Ti30xException Domain below 1.
 */
function arCosh(x: Rational): Rational {
  if (x.isLess(Rational.one)) {
    throw new Ti30xException('Domain');
  }

  return two.multiply(arSinh(squareRoot(x.subtract(Rational.one).divide(two))));
}

/** @throws Ti30xException Domain from 1 on and from −1 down. */
function arTanh(x: Rational): Rational {
  if (x.abs().isAtLeast(Rational.one)) {
    throw new Ti30xException('Domain');
  }

  if (x.abs().isAtMost(largestSeriesArgument)) {
    return rationalOf(inverseSeries(x, true));
  }

  return Powers.ln(Rational.one.add(x).divide(Rational.one.subtract(x))).divide(two);
}

// ---- Series ----

interface FixedSineAndCosine {
  readonly sine: bigint;
  readonly cosine: bigint;
  readonly places: number;
}

/** A fixed point number of a series. */
interface Fixed {
  readonly number: bigint;
  readonly places: number;
}

const rationalOf = ({ number, places }: Fixed): Rational => Rational.createDecimal(number, places);

/**
 * sin and cos, or sinh and cosh, of an argument of at most 1, as fixed point numbers with this number of places. A small
 * sine keeps its digits.
 */
function sineAndCosine(x: Fraction, isHyperbolic: boolean): FixedSineAndCosine {
  const places = placesFor(x);
  const scale = powerOfTen(places);
  const argument = toFixed(x, scale);
  const second = isHyperbolic ? argument : -argument;
  let sine = 0n;
  let cosine = 0n;
  let term = scale;
  for (let i = 1n; term !== 0n; i += 2n) {
    cosine += term;
    term = term * argument / scale / i;
    sine += term;
    term = term * second / scale / (i + 1n);
  }

  return { sine, cosine, places };
}

/** atan or atanh of an argument of at most 1/3. A small result keeps its digits. */
function inverseSeries(x: Fraction, isHyperbolic: boolean): Fixed {
  const places = placesFor(x);
  const scale = powerOfTen(places);
  let power = toFixed(x, scale);
  const square = power * power / scale * (isHyperbolic ? 1n : -1n);
  let sum = 0n;
  for (let i = 1n; power !== 0n; i += 2n) {
    sum += power / i;
    power = power * square / scale;
  }

  return { number: sum, places };
}

/** The angle of the point (x,y) in radians, from −π to π; 0 for (0,0). */
function arcTangentOf(x: Rational, y: Rational): Fraction {
  let angle: Fraction;
  if (y.isZero) {
    angle = Rational.zero;
  } else if (y.abs().isGreater(x.abs())) {
    angle = subtract(halfPi, arcTangent(quotientOf(x, y)));
  } else {
    angle = arcTangent(quotientOf(y, x));
  }

  angle = x.sign < 0 ? subtract(pi, angle) : angle;
  return y.sign < 0 ? { numerator: -angle.numerator, denominator: angle.denominator } : angle;
}

/** |left ÷ right|. */
const quotientOf = (left: Rational, right: Rational): Fraction => ({
  numerator: abs(left.numerator) * right.denominator, denominator: left.denominator * abs(right.numerator),
});

/** The scale of an argument while it is halved: ten digits more than the series needs. */
const scaleOfHalving = powerOfTen(leadingPlaces + 10);

/** atan of an argument from 0 to 1, halved until the series is fast: t / (1 + √(1 + t²)) is the tangent of half the angle. */
function arcTangent(tangent: Fraction): Fraction {
  let argument = tangent;
  let halvings = 0n;
  if (3n * tangent.numerator > tangent.denominator) {
    let t = toFixed(tangent, scaleOfHalving);
    for (; 3n * t > scaleOfHalving; halvings++) {
      const root = Powers.integerRoot((scaleOfHalving * scaleOfHalving) + (t * t), 2);
      t = t * scaleOfHalving / (scaleOfHalving + root);
    }

    argument = { numerator: t, denominator: scaleOfHalving };
  }

  const { number, places } = inverseSeries(argument, false);
  return { numerator: number << halvings, denominator: powerOfTen(places) };
}

const subtract = (left: Fraction, right: Fraction): Fraction => ({
  numerator: (left.numerator * right.denominator) - (right.numerator * left.denominator),
  denominator: left.denominator * right.denominator,
});

// ---- Numbers ----

/** The value with far more than 13 digits, also after the reduction of a large angle. */
export function approximate(value: Value): Rational {
  const form = value.form;
  if (form === null) {
    return value.number;
  }

  return form instanceof PiMultiple ? form.factor.multiply(pi) : form.approximate();
}

const isExactZero = (value: Value): boolean => value.isRational && value.number.isZero;

export const areEqual = (left: Surd, right: Surd): boolean => left.terms.length === right.terms.length
  && left.terms.every((term, index) => {
    const other = right.terms[index]!;
    return term.radicand === other.radicand && term.coefficient.equals(other.coefficient);
  });

/** √radicand / denominator. */
const rootOver = (radicand: bigint, denominator: bigint): Surd =>
  Surd.create([{ radicand, coefficient: Rational.create(1n, denominator) }]);

const squareRoot = (value: Rational): Rational => (value.isZero ? value : Powers.approximateRoot(value, 2));

/** The places of a fixed point number that keep the digits of a small value. */
function placesFor({ numerator, denominator }: Fraction): number {
  const size = abs(numerator);
  if (size === 0n || size >= denominator) {
    return leadingPlaces;
  }

  // The digits after the point up to the first one that is not 0; the difference of the lengths is this number or one less.
  let zeros = 10n * size >= denominator ? 1 : countDigits(denominator) - countDigits(size);
  while (size * powerOfTen(zeros) < denominator) {
    zeros++;
  }

  return leadingPlaces + zeros;
}

const toFixed = ({ numerator, denominator }: Fraction, scale: bigint): bigint => numerator * scale / denominator;

/**
 * The fraction as a decimal number of 13 digits. Its sign may stand in the denominator.
 * @throws Ti30xException Overflow.
 */
export function decimalOf({ numerator, denominator }: Fraction): Value {
  // The digits that are cut off here cannot change the rounding, whose ties are decimal numbers.
  const fraction = denominator < 0n ? { numerator: -numerator, denominator: -denominator } : { numerator, denominator };
  const places = placesFor(fraction);
  return Value.decimal(Rational.createDecimal(toFixed(fraction, powerOfTen(places)), places));
}

/** The nearest whole number. */
export function nearest({ numerator, denominator }: Fraction): bigint {
  const doubled = (2n * numerator) + denominator;
  const quotient = doubled / (2n * denominator);
  return doubled < 0n && quotient * 2n * denominator !== doubled ? quotient - 1n : quotient;
}

/** The remainder from 0 to below the divisor. */
function modulo(value: bigint, divisor: number): number {
  const remainder = Number(value % BigInt(divisor));
  return remainder < 0 ? remainder + divisor : remainder;
}
