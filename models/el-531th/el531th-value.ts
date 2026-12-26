import { abs, El531thNumber } from './el531th-number';
import * as functions from './el531th-functions';
import { Fraction } from './fraction';
import { Sexagesimal } from './sexagesimal';

/**
 * How the display shows a value. `MixedNumber` is 4r5r6, below 1 only 5r6; `ImproperFraction` is 29r6; `Time` has
 * degrees, minutes, and seconds.
 */
export type ValueForm = 'Decimal' | 'MixedNumber' | 'ImproperFraction' | 'Time';

/** Digits and signs `r` of a fraction in the display. */
export const fractionPlaces = 10;

const third = Fraction.create(1, 3);
const half = Fraction.create(1, 2);

/**
 * A number with its form. During a calculation, a decimal number can also carry an exact fraction, which is shown only
 * after a fraction has joined it: 2×3+1r2 is 6r1r2. The rules are in el531th-behaviour.md, Own choices for story 3.
 * The exact fraction is always there for a fraction, never for a time. If a calculation loses it, it does not return.
 */
export class El531thValue {
  readonly number: El531thNumber;
  readonly form: ValueForm;
  readonly exact: Fraction | null;

  constructor(number: El531thNumber, form: ValueForm = 'Decimal', exact: Fraction | null = null) {
    this.number = number;
    this.form = form;
    this.exact = exact;
  }

  get isFraction(): boolean {
    return this.form === 'MixedNumber' || this.form === 'ImproperFraction';
  }

  private get isTime(): boolean {
    return this.form === 'Time';
  }

  /** ↔DEG is possible. */
  get hasOtherTimeForm(): boolean {
    return this.isTime || Sexagesimal.isInRange(this.number);
  }

  equals(other: El531thValue): boolean {
    return this.number.equals(other.number) && this.form === other.form
      && (this.exact === null ? other.exact === null : other.exact !== null && this.exact.equals(other.exact));
  }

  negate(): El531thValue {
    return new El531thValue(this.number.negate(), this.form, this.exact?.negate() ?? null);
  }

  /** @throws OverflowError The result is 10^100 or more. */
  add(right: El531thValue): El531thValue {
    return combine(this, right, this.number.add(right.number), (x, y) => x.add(y), this.isTime && right.isTime);
  }

  /** @throws OverflowError The result is 10^100 or more. */
  subtract(right: El531thValue): El531thValue {
    return this.add(right.negate());
  }

  /** @throws OverflowError The result is 10^100 or more. */
  multiply(right: El531thValue): El531thValue {
    return combine(this, right, this.number.multiply(right.number), (x, y) => x.multiply(y), this.isTime !== right.isTime);
  }

  /** @throws ArithmeticError The divisor is 0, or the result is 10^100 or more. */
  divide(right: El531thValue): El531thValue {
    return combine(
      this, right, this.number.divide(right.number), (x, y) => (y.numerator === 0n ? null : x.divide(y)),
      this.isTime && !right.isTime);
  }

  /** yˣ */
  static power(y: El531thValue, x: El531thValue): El531thValue {
    return combine(y, x, functions.power(y.number, x.number), (number, exponent) => number.power(exponent));
  }

  /** ˣ√y */
  static root(x: El531thValue, y: El531thValue): El531thValue {
    return combine(
      x, y, functions.root(x.number, y.number),
      (index, number) => (index.numerator === 0n ? null : number.power(Fraction.create(index.denominator, index.numerator))));
  }

  /**
   * The sign r: numerator ÷ denominator, after a whole part if there is one.
   * @throws ArithmeticError The denominator is 0, or the result is 10^100 or more.
   */
  static createFraction(whole: El531thValue | null, numerator: El531thValue, denominator: El531thValue): El531thValue {
    let fraction = numerator.exactPart.divide(denominator.exactPart);
    if (whole !== null) {
      fraction = whole.exactPart.add(fraction);
    }

    const hasTime = numerator.isTime || denominator.isTime || (whole?.isTime ?? false);
    if (hasTime) {
      const isTime = whole === null && !denominator.isTime;
      return new El531thValue(fraction.number, isTime ? 'Time' : 'Decimal');
    }

    const exact = fraction.orLost();
    return exact !== null ? fromFraction(exact) : new El531thValue(fraction.number);
  }

  /** A number at the beginning of a calculation: only a whole one is exact. */
  toOperand(): El531thValue {
    if (this.form !== 'Decimal') {
      return this;
    }

    const whole = Fraction.fromNumber(this.number);
    return new El531thValue(this.number, 'Decimal', whole.isWhole ? whole.orLost() : null);
  }

  /**
   * The end of a calculation: what is whole, too long for a fraction, or outside the range of the times becomes a
   * decimal number.
   */
  toResult(): El531thValue {
    if (this.isTime) {
      return Sexagesimal.isInRange(this.number) ? this : new El531thValue(this.number);
    }

    return !this.isFraction
      ? new El531thValue(this.number)
      : this.findForm(this.form) ?? this.findForm('MixedNumber') ?? this.findForm('ImproperFraction')
        ?? new El531thValue(this.number);
  }

  square(): El531thValue {
    return this.apply(functions.square(this.number), Fraction.create(2, 1));
  }

  cube(): El531thValue {
    return this.apply(functions.cube(this.number), Fraction.create(3, 1));
  }

  reciprocal(): El531thValue {
    return this.apply(functions.reciprocal(this.number), Fraction.create(-1, 1));
  }

  squareRoot(): El531thValue {
    return this.apply(functions.squareRoot(this.number), half);
  }

  cubeRoot(): El531thValue {
    return this.apply(functions.cubeRoot(this.number), third);
  }

  /** ab/c after a result: from a fraction to the decimal number, and from there to a fraction if there is one. */
  exchangeFraction(): El531thValue {
    switch (this.form) {
      case 'Time':
        return this;
      case 'Decimal':
        return this.findForm('MixedNumber') ?? this.findForm('ImproperFraction') ?? this;
      default:
        return new El531thValue(this.number);
    }
  }

  /** d/c after a result: to the improper fraction, and from there to the mixed number. */
  exchangeImproperFraction(): El531thValue {
    switch (this.form) {
      case 'Time':
        return this;
      case 'ImproperFraction':
        return this.findForm('MixedNumber') ?? this;
      default:
        return this.findForm('ImproperFraction') ?? this;
    }
  }

  /** ↔DEG, only with `hasOtherTimeForm`. */
  exchangeTime(): El531thValue {
    return new El531thValue(this.number, this.isTime ? 'Decimal' : 'Time');
  }

  /** The parts of a fraction from left to right, without its sign. */
  get fractionText(): string {
    const fraction = this.exact!;
    const numerator = abs(fraction.numerator);
    if (this.form === 'ImproperFraction' || numerator < fraction.denominator) {
      return `${numerator}r${fraction.denominator}`;
    }

    return `${numerator / fraction.denominator}r${numerator % fraction.denominator}r${fraction.denominator}`;
  }

  /** A part of a fraction counts as it stands, also a decimal number. */
  private get exactPart(): Fraction {
    return this.exact ?? Fraction.fromNumber(this.number);
  }

  /** A function that is a power with this exponent. */
  private apply(number: El531thNumber, exponent: Fraction): El531thValue {
    return combine(this, this, number, (x) => x.power(exponent));
  }

  /** This value as a fraction in this form; null if it is whole or does not fit into the display. */
  private findForm(form: ValueForm): El531thValue | null {
    if (this.number.isZero) {
      return null;
    }

    const exact = this.isFraction ? this.exact! : Fraction.findSimplest(this.number);
    const value = new El531thValue(this.number, form, exact);
    return exact.isWhole || value.fractionText.length > fractionPlaces ? null : value;
  }
}

/** The number has no error from the steps before, because it is calculated from the fraction. */
const fromFraction = (fraction: Fraction): El531thValue => new El531thValue(fraction.number, 'MixedNumber', fraction);

/** `number` is the result as a decimal number. */
function combine(
  left: El531thValue, right: El531thValue, number: El531thNumber, calculate: (x: Fraction, y: Fraction) => Fraction | null,
  isTime = false,
): El531thValue {
  if (isTime) {
    return new El531thValue(number, 'Time');
  }

  const exact = left.exact !== null && right.exact !== null ? calculate(left.exact, right.exact)?.orLost() ?? null : null;
  if (exact === null) {
    return new El531thValue(number);
  }

  return left.isFraction || right.isFraction ? fromFraction(exact) : new El531thValue(number, 'Decimal', exact);
}
