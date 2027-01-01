import * as Arithmetic from './arithmetic';
import { bitLength } from './big-integer';
import { PiMultiple, Surd } from './forms';
import * as NumberFunctions from './number-functions';
import { Rational } from './rational';
import { Ti30xException } from './ti30x-error';
import { Ti30xNumber } from './ti30x-number';
import * as Trigonometry from './trigonometry';
import { Value } from './value';

/**
 * sum and prod: the terms of one evaluation, added or multiplied by the rules of + and × (Own choices of story 14). An
 * exact total stays exact; a decimal one is rounded to 13 digits only once, at the end.
 */

/** The digits that a total keeps while the terms are added. */
const keptDigits = 60;

/** A value from 2^−290 to 2^290 is far from both ends of the range. */
const safeBits = 290;

/** The total of the terms so far. */
interface Total {
  /** Only its kind counts for an irrational or a decimal total: its `number` is not rounded before the end. */
  readonly value: Value;

  /** The total with far more than 13 digits. */
  readonly digits: Rational;
}

/**
 * @param isProduct Multiplies the terms, else adds them.
 * @param lower The first number of the running variable.
 * @param upper Its last number.
 * @param start Is told the number of terms before the first one is evaluated.
 * @param term Evaluates the expression for a number of the running variable.
 * @throws Ti30xException Domain for a bound that is no whole number, Argument for a lower bound above the upper one,
 * Overflow, or what the expression throws.
 */
export function evaluate(
  isProduct: boolean, lower: Value, upper: Value, start: (terms: bigint) => void, term: (number: Value) => Value): Value {
  const first = NumberFunctions.wholeOf(lower);
  const last = NumberFunctions.wholeOf(upper);
  if (first === null || last === null) {
    throw new Ti30xException('Domain');
  }

  if (first > last) {
    throw new Ti30xException('Argument');
  }

  start(last - first + 1n);
  const termAt = (number: bigint) => term(Value.exact(Rational.fromInteger(number)));
  const begin = termAt(first).with({ unconverted: null });
  let total: Total = { value: begin, digits: Trigonometry.approximate(begin) };
  for (let number = first + 1n; number <= last; number++) {
    total = step(isProduct, total, termAt(number));
  }

  // The digits of a sum of roots are those of the exact form, also if the terms nearly cancel.
  const { value, digits } = total;
  const result = value.isDecimal ? Value.decimal(digits) : value.form instanceof Surd ? Value.ofSurd(value.form) : value;
  return lower.isDecimal || upper.isDecimal ? result.toDecimal() : result;
}

/** One step with its range, as every step of an entry has it. */
function step(isProduct: boolean, { value, digits }: Total, term: Value): Total {
  const isExact = !value.isDecimal && !term.isDecimal;
  const hasRoot = value.form instanceof Surd || term.form instanceof Surd;
  if (isExact && !hasRoot) {
    const exact = withoutRoots(isProduct, value, term);
    if (exact !== null && exact.isRational) {
      return { value: exact, digits: exact.number };
    }
  }

  const addend = Trigonometry.approximate(term);
  const next = isProduct ? digits.multiply(addend) : digits.add(addend);
  const exact = isExact ? exactStep(isProduct, value, term, next) : null;
  if (exact !== null) {
    return { value: exact, digits: exact.isRational ? exact.number : shorten(next) };
  }

  return { value: new Value(next, true), digits: isZeroInRange(next) ? Rational.zero : shorten(next) };
}

/** @returns Null if the step does not stay exact. */
function exactStep(isProduct: boolean, total: Value, term: Value, digits: Rational): Value | null {
  if ((!(total.form instanceof Surd) && !(term.form instanceof Surd))
    || total.form instanceof PiMultiple || term.form instanceof PiMultiple) {
    return withoutRoots(isProduct, total, term);
  }

  const [left, right] = [Arithmetic.surdOf(total), Arithmetic.surdOf(term)];
  const surd = isProduct ? Surd.multiply(left, right) : Surd.add(left, right);
  const rational = surd.asRational;
  if (rational !== null) {
    const value = Value.exact(rational);
    return value.isDecimal ? null : value;
  }

  if (surd.isTooLong) {
    return null;
  }

  isZeroInRange(digits);
  return new Value(digits, false, surd);
}

/** The step by the rules of + and ×; null if it does not stay exact. */
function withoutRoots(isProduct: boolean, total: Value, term: Value): Value | null {
  const value = isProduct ? Arithmetic.multiply(total, term) : Arithmetic.add(total, term);
  return value.isDecimal ? null : value;
}

/**
 * The value is 0 within the range of the calculator.
 * @throws Ti30xException Overflow for a value above the range.
 */
function isZeroInRange(value: Rational): boolean {
  const size = bitLength(value.numerator) - bitLength(value.denominator);
  return value.isZero || (Math.abs(size) > safeBits && Ti30xNumber.fromRational(value).isZero);
}

const shorten = (value: Rational): Rational => Ti30xNumber.roundTo(value, keptDigits).toRational();

/** One term while it is evaluated. */
export class Term {
  holdsLoop: boolean;

  constructor(holdsLoop = false) {
    this.holdsLoop = holdsLoop;
  }
}

/**
 * The most work of all terms, in units of about a microsecond of a computer of 2026: a term with one function or root
 * can be evaluated 10000 times, and an entry ends after about 2 seconds.
 */
const mostWork = 2_500_000;

/**
 * What one evaluation has spent on sums and products. The calculator has no clock, so an entry that needs more than 10000
 * terms ends with Break, and so does one whose terms take too much work (own choices).
 */
export class TermCount {
  static readonly most = 10_000;

  #count = 0;
  #work = 0;

  /**
   * Counts the terms of a loop before it starts, so that Break comes at once.
   * @param enclosing The term of an outer loop that holds this one: its terms take its place, so that 100 times 100 are
   * 10000.
   * @throws Ti30xException Break.
   */
  take(terms: bigint | number, enclosing: Term | null): void {
    if (enclosing !== null && !enclosing.holdsLoop) {
      enclosing.holdsLoop = true;
      this.#count--;
    }

    if (this.#count + Number(terms) > TermCount.most) {
      throw new Ti30xException('Break');
    }

    this.#count += Number(terms);
  }

  /**
   * Counts the work of a step in a term.
   * @throws Ti30xException Break.
   */
  spend(work: number): void {
    this.#work += work;
    if (this.#work > mostWork) {
      throw new Ti30xException('Break');
    }
  }
}
