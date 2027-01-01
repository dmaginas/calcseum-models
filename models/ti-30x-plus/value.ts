import { countDigits } from './big-integer';
import { type Form, PiMultiple, type Surd } from './forms';
import type { AngleUnit } from './number-format';
import { Rational } from './rational';
import { Ti30xException } from './ti30x-error';
import { Ti30xNumber } from './ti30x-number';

/** An angle as it stood before a unit sign converted it. */
export interface UnconvertedAngle {
  readonly number: Rational;
  readonly unit: AngleUnit;
}

/** What `Value.with` changes. */
interface Changes {
  readonly unconverted?: UnconvertedAngle | null;
  readonly imaginary?: Value | null;
}

/** 1E100. */
const limit = Rational.powerOfTen(Ti30xNumber.maxExponent + 1);

/**
 * A value while an entry is evaluated: an exact rational, an exact irrational (`form`, section Exact results), or a
 * decimal number of 13 digits. A decimal number in the entry, or a step that does not stay exact, makes it decimal, and
 * it stays so. A complex value has an imaginary part (Own choices of story 5); the other members then describe its real
 * part.
 */
export class Value {
  /** The exact rational, or the 13 digits of an irrational or a decimal number. */
  readonly number: Rational;
  readonly isDecimal: boolean;

  /** The exact irrational form, or null for a rational or a decimal number. */
  readonly form: Form | null;

  /**
   * For an angle that a unit sign converted into a decimal number: the angle before, so that a function loses no digits
   * by the rounding. Every step but the negative sign drops it.
   */
  readonly unconverted: UnconvertedAngle | null;

  /** The imaginary part, a real value other than 0; null for a real value. */
  readonly imaginary: Value | null;

  constructor(
    number: Rational, isDecimal: boolean, form: Form | null = null, unconverted: UnconvertedAngle | null = null,
    imaginary: Value | null = null) {
    this.number = number;
    this.isDecimal = isDecimal;
    this.form = form;
    this.unconverted = unconverted;
    this.imaginary = imaginary;
  }

  /** The imaginary unit i (p. 59). */
  static get i(): Value {
    return Value.complex(Value.exact(Rational.zero), Value.exact(Rational.one));
  }

  /** The value has an imaginary part other than 0. */
  get isComplex(): boolean {
    return this.imaginary !== null;
  }

  /** The real part, a real value. */
  get real(): Value {
    return this.isComplex ? this.with({ imaginary: null }) : this;
  }

  /** The imaginary part as a real value, 0 for a real value. */
  get imaginaryValue(): Value {
    return this.imaginary ?? Value.exact(Rational.zero);
  }

  /** An exact rational: neither decimal nor irrational. */
  get isRational(): boolean {
    return !this.isDecimal && this.form === null;
  }

  static exact(number: Rational): Value {
    return check(new Value(number, false));
  }

  /**
   * Rounded to 13 digits.
   * @throws Ti30xException Overflow.
   */
  static decimal(number: Rational): Value {
    return new Value(Ti30xNumber.fromRational(number).toRational(), true);
  }

  /**
   * The result of a step: decimal if one of the values was, else exact.
   * @throws Ti30xException Overflow.
   */
  static of(number: Rational, isDecimal: boolean): Value {
    return isDecimal ? Value.decimal(number) : Value.exact(number);
  }

  /**
   * An exact irrational, or a rational if the form is one; with very long parts a decimal number.
   * @throws Ti30xException Overflow.
   */
  static ofSurd(surd: Surd): Value {
    const rational = surd.asRational;
    if (rational !== null) {
      return Value.exact(rational);
    }

    const number = Ti30xNumber.fromRational(surd.approximate()).toRational();
    return surd.isTooLong ? new Value(number, true) : new Value(number, false, surd);
  }

  /**
   * q·π, exact (section Exact results); 0 for q = 0.
   * @throws Ti30xException Overflow.
   */
  static ofPi(factor: Rational): Value {
    if (factor.isZero) {
      return Value.exact(Rational.zero);
    }

    const pi = new PiMultiple(factor);
    const number = Ti30xNumber.fromRational(pi.approximate()).toRational();
    return pi.isTooLong ? new Value(number, true) : new Value(number, false, pi);
  }

  /**
   * a + bi from two real values. If one part is decimal, so is the other one (Own choices of story 5: Exact parts); an
   * imaginary part of 0 gives the real part (Own choices of story 5: Real result).
   * @throws Ti30xException Overflow.
   */
  static complex(real: Value, imaginary: Value): Value {
    real = real.real.with({ unconverted: null });
    imaginary = imaginary.real.with({ unconverted: null });
    if (real.isDecimal || imaginary.isDecimal) {
      [real, imaginary] = [real.toDecimal(), imaginary.toDecimal()];
    }

    return imaginary.number.isZero ? real : real.with({ imaginary });
  }

  with(changes: Changes): Value {
    const { unconverted = this.unconverted, imaginary = this.imaginary } = changes;
    return unconverted === this.unconverted && imaginary === this.imaginary
      ? this
      : new Value(this.number, this.isDecimal, this.form, unconverted, imaginary);
  }

  /**
   * The same value as a decimal number of 13 digits.
   * @throws Ti30xException Overflow.
   */
  toDecimal(): Value {
    if (this.isComplex) {
      return Value.complex(this.real.toDecimal(), this.imaginaryValue.toDecimal());
    }

    return this.isDecimal ? this : Value.decimal(this.number);
  }
}

/**
 * An exact value outside the range is an overflow. One with very long parts goes on as a decimal number (own choice), so
 * that no step takes long.
 */
function check(value: Value): Value {
  if (value.number.abs().isAtLeast(limit)) {
    throw new Ti30xException('Overflow');
  }

  return !value.number.isWhole && countDigits(value.number.denominator) > 300 ? Value.decimal(value.number) : value;
}
