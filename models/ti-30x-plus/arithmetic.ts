import { PiMultiple, Surd } from './forms';
import { Rational } from './rational';
import { Value } from './value';

/**
 * The steps +, −, ×, ÷, and negation on exact and decimal values (section Exact results, D21, D22). Sums and products
 * of roots stay exact, and so do rational multiples of π among themselves; π beside a rational or a root, π × π, and a
 * rational ÷ π are decimal. A decimal number makes every step decimal. Complex values are calculated part by part with
 * these rules (Own choices of story 5: Exact parts).
 */

export function add(left: Value, right: Value): Value {
  if (left.isComplex || right.isComplex) {
    return Value.complex(add(left.real, right.real), add(left.imaginaryValue, right.imaginaryValue));
  }

  if (left.isRational && right.isRational) {
    return Value.exact(left.number.add(right.number));
  }

  if (left.isDecimal || right.isDecimal) {
    return Value.decimal(left.number.add(right.number));
  }

  if (left.form instanceof PiMultiple || right.form instanceof PiMultiple) {
    if (left.form instanceof PiMultiple && right.form instanceof PiMultiple) {
      return Value.ofPi(left.form.factor.add(right.form.factor));
    }

    if (right.isRational && right.number.isZero) {
      return left;
    }

    return left.isRational && left.number.isZero ? right : Value.decimal(left.number.add(right.number));
  }

  return Value.ofSurd(Surd.add(surdOf(left), surdOf(right)));
}

export const subtract = (left: Value, right: Value): Value => add(left, negate(right));

/** (a + bi)(c + di) = ac − bd + (ad + bc)i; a real factor multiplies each part. */
export function multiply(left: Value, right: Value): Value {
  if (left.isComplex || right.isComplex) {
    return multiplyComplex(left, right);
  }

  if (left.isRational && right.isRational) {
    return Value.exact(left.number.multiply(right.number));
  }

  if (left.isDecimal || right.isDecimal) {
    return Value.decimal(left.number.multiply(right.number));
  }

  if (left.form instanceof PiMultiple && right.form === null) {
    return Value.ofPi(left.form.factor.multiply(right.number));
  }

  if (left.form === null && right.form instanceof PiMultiple) {
    return Value.ofPi(right.form.factor.multiply(left.number));
  }

  return left.form instanceof PiMultiple || right.form instanceof PiMultiple
    ? Value.decimal(left.number.multiply(right.number))
    : Value.ofSurd(Surd.multiply(surdOf(left), surdOf(right)));
}

/** @throws Ti30xException Division by 0. */
export function divide(left: Value, right: Value): Value {
  if (left.isComplex || right.isComplex) {
    return divideComplex(left, right);
  }

  if (left.isRational && right.isRational) {
    return Value.exact(left.number.divide(right.number));
  }

  if (left.isDecimal || right.isDecimal) {
    return Value.decimal(left.number.divide(right.number));
  }

  if (left.form instanceof PiMultiple && right.form === null) {
    return Value.ofPi(left.form.factor.divide(right.number));
  }

  if (left.form instanceof PiMultiple && right.form instanceof PiMultiple) {
    return Value.exact(left.form.factor.divide(right.form.factor));
  }

  if (left.form instanceof PiMultiple || right.form instanceof PiMultiple) {
    return Value.decimal(left.number.divide(right.number));
  }

  const quotient = Surd.divide(surdOf(left), surdOf(right));
  return quotient !== null ? Value.ofSurd(quotient) : Value.decimal(left.number.divide(right.number));
}

export function negate(value: Value): Value {
  if (value.isComplex) {
    return Value.complex(negate(value.real), negate(value.imaginaryValue));
  }

  if (value.form instanceof PiMultiple) {
    return Value.ofPi(value.form.factor.negate());
  }

  if (value.form instanceof Surd) {
    return Value.ofSurd(Surd.scale(value.form, Rational.one.negate()));
  }

  const angle = value.unconverted;
  return Value.of(value.number.negate(), value.isDecimal).with({
    unconverted: angle === null ? null : { ...angle, number: angle.number.negate() },
  });
}

/** The conjugate a − bi (p. 59). */
export const conjugate = (value: Value): Value => Value.complex(value.real, negate(value.imaginaryValue));

function multiplyComplex(left: Value, right: Value): Value {
  if (!left.isComplex) {
    return Value.complex(multiply(left, right.real), multiply(left, right.imaginaryValue));
  }

  if (!right.isComplex) {
    return Value.complex(multiply(left.real, right), multiply(left.imaginaryValue, right));
  }

  const [a, b, c, d] = [left.real, left.imaginaryValue, right.real, right.imaginaryValue];
  return Value.complex(subtract(multiply(a, c), multiply(b, d)), add(multiply(a, d), multiply(b, c)));
}

/**
 * (a + bi) ÷ (c + di) = ((ac + bd) + (bc − ad)i) ÷ (c² + d²); a real divisor divides each part.
 * @throws Ti30xException Division by 0.
 */
function divideComplex(left: Value, right: Value): Value {
  if (!right.isComplex) {
    return Value.complex(divide(left.real, right), divide(left.imaginaryValue, right));
  }

  const [a, b, c, d] = [left.real, left.imaginaryValue, right.real, right.imaginaryValue];
  const square = add(multiply(c, c), multiply(d, d));
  return Value.complex(
    divide(add(multiply(a, c), multiply(b, d)), square),
    divide(subtract(multiply(b, c), multiply(a, d)), square));
}

/** A rational or a sum of roots as a sum of roots. */
export const surdOf = (value: Value): Surd => (value.form instanceof Surd ? value.form : Surd.of(value.number));
