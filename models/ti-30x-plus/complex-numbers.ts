import * as Arithmetic from './arithmetic';
import type { AngleUnit } from './number-format';
import { Rational } from './rational';
import { Ti30xException } from './ti30x-error';
import * as Trigonometry from './trigonometry';
import { Value } from './value';

/**
 * The operations that only complex numbers have (section Complex numbers and Own choices of story 5): the polar form ∠,
 * the absolute value, the argument, and the powers with the exponent 2 or 3. Each part keeps the exact rules of a real
 * value, through `Arithmetic` and the coordinates of `Trigonometry`.
 */

const two = Rational.fromInteger(2);
const three = Rational.fromInteger(3);

/**
 * r∠θ = r·cos θ + r·sin θ·i, with θ in the set unit (p. 60); exact where the sine and cosine are.
 * @throws Ti30xException Domain for a negative absolute value (own choice), or Overflow.
 */
export function polar(radius: Value, angle: Value, unit: AngleUnit): Value {
  if (Trigonometry.approximate(radius).sign < 0) {
    throw new Ti30xException('Domain');
  }

  return Value.complex(
    Trigonometry.evaluate('PolarToX', [radius, angle], unit), Trigonometry.evaluate('PolarToY', [radius, angle], unit));
}

/**
 * √(a² + b²), exact where the root is: abs(3+4i) is 5 (p. 60).
 * @throws Ti30xException Overflow.
 */
export const abs = (value: Value): Value =>
  Trigonometry.evaluate('RectangularToR', [value.real, value.imaginaryValue], 'Radian');

/**
 * The argument in the set unit, above −π and up to π, or the same in degrees and gradians (own choice); 0 for 0.
 * @throws Ti30xException Overflow.
 */
export const angle = (value: Value, unit: AngleUnit): Value =>
  Trigonometry.evaluate('RectangularToTheta', [value.real, value.imaginaryValue], unit);

/**
 * A power of a complex value, which takes only the exponent 2 or 3 (own choice), multiplied out.
 * @throws Ti30xException Invalid data type for any other exponent or a complex one, or Overflow.
 */
export function power(base: Value, exponent: Value): Value {
  const isSquare = exponent.number.equals(two);
  if (exponent.isComplex || exponent.form !== null || (!isSquare && !exponent.number.equals(three))) {
    throw new Ti30xException('InvalidDataType');
  }

  const square = Arithmetic.multiply(base, base);
  return isSquare ? square : Arithmetic.multiply(square, base);
}

/**
 * The value itself if it is real.
 * @throws Ti30xException Invalid data type for a complex value (p. 64).
 */
export function realOnly(value: Value): Value {
  if (value.isComplex) {
    throw new Ti30xException('InvalidDataType');
  }

  return value;
}
