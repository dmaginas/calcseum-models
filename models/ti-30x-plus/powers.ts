import * as Arithmetic from './arithmetic';
import { abs, bitLength, countDigits, greatestCommonDivisor, powerOfTen } from './big-integer';
import { Surd } from './forms';
import { lazy } from './lazy';
import { Rational } from './rational';
import { Ti30xException } from './ti30x-error';
import { Value } from './value';

/**
 * Powers and roots (section Order of operations, level 4, and section Errors). They stay exact where the result is
 * rational, a square root of a rational, or a whole power of a sum of roots (section Exact results); else they are
 * calculated with far more than 13 digits on whole numbers and then rounded.
 */

/** Digits of the fixed point numbers of `exp` and `ln`. */
const places = 45;

/** Above this index, a root is calculated as a power with the exponent 1/n. */
const largestIndex = 50n;

const scale = powerOfTen(places);

/** e^231 is above 1E100, so a larger exponent always overflows, and one below -231 always gives 0. */
const largestNaturalExponent = 231n;

/** Above this exponent, a power of a root is decimal (own choice), so that no step takes long. */
const largestExactExponent = 1000n;

/** A part of a sum of roots with so many digits is surely not too long, also if it is not in lowest terms. */
const surelyShort = 300;

const isEven = (value: bigint): boolean => (value & 1n) === 0n;

/** @throws Ti30xException Domain, Division by 0, or Overflow. */
export function power(base: Value, exponent: Value): Value {
  if (base.form !== null && exponent.isRational) {
    return irrationalPower(base, exponent.number);
  }

  if (base.form !== null || exponent.form !== null) {
    return power(base.toDecimal(), exponent.toDecimal());
  }

  const isDecimal = base.isDecimal || exponent.isDecimal;
  let b = base.number;
  const e = exponent.number;
  if (b.isZero) {
    if (e.sign <= 0) {
      throw new Ti30xException(e.isZero ? 'Domain' : 'DivisionByZero');
    }

    return Value.of(Rational.zero, isDecimal);
  }

  if (e.isWhole) {
    return wholePower(b, e.numerator, isDecimal);
  }

  // A negative base needs an exponent p/q with an odd q.
  let isNegative = false;
  if (b.sign < 0) {
    if (isEven(e.denominator)) {
      throw new Ti30xException('Domain');
    }

    isNegative = !isEven(e.numerator);
    b = b.negate();
  }

  if (!isDecimal && e.denominator <= largestIndex) {
    const root = exactRoot(b, Number(e.denominator));
    if (root !== null) {
      const result = wholePower(root, e.numerator, false);
      return isNegative ? Value.exact(result.number.negate()) : result;
    }
  }

  const result = expOf(e.numerator * lnFixed(b), e.denominator * scale);
  return Value.decimal(isNegative ? result.negate() : result);
}

/**
 * The square root: of an exact rational it is a simplified root (D20); of an irrational it is decimal (D23).
 * @throws Ti30xException Domain or Overflow.
 */
export function squareRoot(radicand: Value): Value {
  const exact = radicand.isRational && radicand.number.sign >= 0 ? Surd.squareRoot(radicand.number) : null;
  return exact !== null
    ? Value.ofSurd(exact)
    : root(Value.exact(Rational.fromInteger(2)), radicand.toDecimal());
}

/**
 * The n-th root (section Errors: Domain); exact only where it is rational (D23).
 * @throws Ti30xException Domain, Division by 0, or Overflow.
 */
export function root(index: Value, radicand: Value): Value {
  if (!index.isRational || !radicand.isRational) {
    [index, radicand] = [index.toDecimal(), radicand.toDecimal()];
  }

  const n = index.number;
  const y = radicand.number;
  if (n.isZero) {
    throw new Ti30xException('Domain');
  }

  const isOddWhole = n.isWhole && !isEven(n.numerator);
  if (y.sign < 0 && !isOddWhole) {
    throw new Ti30xException('Domain');
  }

  const isDecimal = index.isDecimal || radicand.isDecimal;
  let result: Value;
  if (!n.isWhole || abs(n.numerator) > largestIndex) {
    result = power(new Value(y.abs(), radicand.isDecimal), Value.of(Rational.one.divide(n.abs()), index.isDecimal));
  } else if (y.isZero) {
    result = Value.of(Rational.zero, isDecimal);
  } else {
    const degree = Number(abs(n.numerator));
    const exact = isDecimal ? null : exactRoot(y.abs(), degree);
    result = exact !== null ? Value.exact(exact) : Value.decimal(approximateRoot(y.abs(), degree));
  }

  if (y.sign < 0) {
    result = Arithmetic.negate(result);
  }

  return n.sign < 0 ? Value.of(Rational.one.divide(result.number), result.isDecimal) : result;
}

/**
 * A whole power of a sum of roots is multiplied out: (√2)² = 2 (D21). Any other power of an irrational is decimal,
 * also π² (D22); π¹ stays.
 */
function irrationalPower(base: Value, exponent: Rational): Value {
  if (exponent.equals(Rational.one)) {
    return base;
  }

  const exact = base.form instanceof Surd && exponent.isWhole ? exactPower(base.form, abs(exponent.numerator)) : null;
  if (exact === null) {
    return power(base.toDecimal(), Value.exact(exponent));
  }

  const value = Value.ofSurd(exact);
  return exponent.sign < 0 ? Arithmetic.divide(Value.exact(Rational.one), value) : value;
}

/**
 * A sum of roots, multiplied out to a whole power of at least 0.
 * @returns Null if the exponent is too large or the power gets too long.
 */
export function exactPower(surd: Surd, exponent: bigint): Surd | null {
  if (exponent > largestExactExponent) {
    return null;
  }

  // Squared once for each binary digit, so that also a sum of 50 roots takes only a moment.
  let result = RootSum.of(Surd.of(Rational.one));
  const factor = RootSum.of(surd);
  for (let bit = bitLength(exponent) - 1; bit >= 0; bit--) {
    result = result.multiply(result);
    if (!result.isTooLong && ((exponent >> BigInt(bit)) & 1n) === 1n) {
      result = result.multiply(factor);
    }

    if (result.isTooLong) {
      return null;
    }
  }

  return result.toSurd();
}

/** A sum of roots over one denominator, for products without the lowest terms of each coefficient. */
class RootSum {
  /** The whole coefficients other than 0 by their radicands. */
  readonly #numerators: ReadonlyMap<bigint, bigint>;
  readonly #denominator: bigint;

  private constructor(numerators: ReadonlyMap<bigint, bigint>, denominator: bigint) {
    this.#numerators = numerators;
    this.#denominator = denominator;
  }

  /** As `isTooLong` of the sum of roots. */
  get isTooLong(): boolean {
    const isShort = (number: bigint) => countDigits(number) <= surelyShort;
    const isSurelyShort = this.#numerators.size <= Surd.mostRoots && isShort(this.#denominator)
      && [...this.#numerators].every(([radicand, numerator]) => isShort(radicand) && isShort(numerator));
    return !isSurelyShort && this.toSurd().isTooLong;
  }

  static of(surd: Surd): RootSum {
    const denominator = surd.terms.reduce((product, { coefficient }) =>
      product / greatestCommonDivisor(product, coefficient.denominator) * coefficient.denominator, 1n);
    return new RootSum(
      new Map(surd.terms.map(({ radicand, coefficient }) =>
        [radicand, coefficient.numerator * (denominator / coefficient.denominator)])),
      denominator);
  }

  multiply(other: RootSum): RootSum {
    const products = new Map<bigint, bigint>();
    for (const [a, left] of this.#numerators) {
      for (const [b, right] of other.#numerators) {
        const common = greatestCommonDivisor(a, b);
        const radicand = (a / common) * (b / common);
        products.set(radicand, (products.get(radicand) ?? 0n) + (left * right * common));
      }
    }

    // The common factors of all coefficients leave, so that the numbers stay short.
    let divisor = this.#denominator * other.#denominator;
    const denominator = divisor;
    for (const product of products.values()) {
      divisor = divisor === 1n ? 1n : greatestCommonDivisor(divisor, product);
    }

    const numerators = [...products].filter(([, product]) => product !== 0n)
      .map(([radicand, product]) => [radicand, product / divisor] as const);
    return new RootSum(new Map(numerators), denominator / divisor);
  }

  toSurd(): Surd {
    return Surd.create([...this.#numerators].map(([radicand, numerator]) =>
      ({ radicand, coefficient: Rational.create(numerator, this.#denominator) })));
  }
}

function wholePower(b: Rational, exponent: bigint, isDecimal: boolean): Value {
  if (exponent < 0n) {
    b = Rational.one.divide(b);
    exponent = -exponent;
  }

  const numeratorBits = bitLength(b.numerator);
  const denominatorBits = bitLength(b.denominator);
  const lower = numeratorBits - denominatorBits - 1;
  const e = Number(exponent);

  // 2^333 is above 1E100.
  if (lower > 0 && lower * e > 333) {
    throw new Ti30xException('Overflow');
  }

  // A long exact power would take long and end below 1E-99 or very near 1 (own choice: then it is decimal).
  if ((numeratorBits + denominatorBits) * e > 20_000) {
    const result = expOf(exponent * lnFixed(b.abs()), scale);
    return Value.decimal(b.sign < 0 && !isEven(exponent) ? result.negate() : result);
  }

  return Value.of(Rational.create(b.numerator ** exponent, b.denominator ** exponent), isDecimal);
}

/** The root of a value of at least 0 if it is rational, else null. */
function exactRoot(value: Rational, degree: number): Rational | null {
  const exponent = BigInt(degree);
  const numerator = integerRoot(value.numerator, degree);
  if (numerator ** exponent !== value.numerator) {
    return null;
  }

  const denominator = integerRoot(value.denominator, degree);
  return denominator ** exponent === value.denominator ? Rational.create(numerator, denominator) : null;
}

/** The root of a value above 0, with far more than 13 correct digits. */
export function approximateRoot(value: Rational, degree: number): Rational {
  const { numerator, denominator } = value;
  const digits = 30 + Math.max(0, Math.trunc(-value.magnitude() / degree));
  const root = integerRoot(
    numerator * (denominator ** BigInt(degree - 1)) * powerOfTen(digits * degree), degree);

  // The denominator of a decimal number divides the power of ten with as many zeros as it has binary digits.
  const places = denominator === 1n ? 0 : bitLength(denominator);
  return powerOfTen(places) % denominator === 0n
    ? Rational.createDecimal(root * (powerOfTen(places) / denominator), digits + places)
    : Rational.create(root, denominator * powerOfTen(digits));
}

/** The leading bits that the first guess of `integerRoot` uses, besides those of one more turn of the degree. */
const guessBits = 53;

/** The largest whole number whose power does not exceed the value (Newton's method). */
export function integerRoot(value: bigint, degree: number): bigint {
  if (value <= 0n || degree === 1) {
    return value;
  }

  if (degree === 2 && value <= Number.MAX_SAFE_INTEGER) {
    const small = Number(value);
    const root = Math.floor(Math.sqrt(small));
    return BigInt(root * root > small ? root - 1 : root);
  }

  // The steps from a guess that is not too small fall to the root and then stop there.
  let x = guessRoot(value, degree);
  const divisor = BigInt(degree);
  while (true) {
    const next = degree === 2
      ? (x + (value / x)) >> 1n
      : (((divisor - 1n) * x) + (value / (x ** (divisor - 1n)))) / divisor;
    if (next >= x) {
      return x;
    }

    x = next;
  }
}

/** A little above the root, with about 45 correct bits. */
function guessRoot(value: bigint, degree: number): bigint {
  const turns = Math.max(0, Math.floor((bitLength(value) - guessBits) / degree));
  const leading = Number(value >> BigInt(turns * degree));
  const root = (degree === 2 ? Math.sqrt(leading) : Math.pow(leading, 1 / degree)) * (1 + (2 ** -45));
  const shift = 50 - Math.floor(Math.log2(root));
  const digits = BigInt(Math.ceil(root * (2 ** shift)));
  return turns >= shift ? digits << BigInt(turns - shift) : (digits >> BigInt(shift - turns)) + 1n;
}

/**
 * e to the power, with far more than 13 correct digits.
 * @throws Ti30xException Overflow.
 */
export const exp = (exponent: Rational): Rational => expOf(exponent.numerator, exponent.denominator);

/** The same for a fraction that need not be in lowest terms, with a denominator above 0. */
function expOf(numerator: bigint, denominator: bigint): Rational {
  const largest = largestNaturalExponent * denominator;
  if (numerator > largest) {
    throw new Ti30xException('Overflow');
  }

  if (numerator < -largest) {
    return Rational.zero;
  }

  // e^x = 2^k × e^r with |r| at most ln 2.
  const x = numerator * scale / denominator;
  const k = x / ln2();
  const r = x % ln2();
  let sum = scale;
  let term = scale;
  for (let i = 1n; term !== 0n; i++) {
    term = term * r / scale / i;
    sum += term;
  }

  return k >= 0n ? Rational.createDecimal(sum << k, places) : Rational.createDecimal(sum * (5n ** -k), places + Number(-k));
}

/** The natural logarithm of a value above 0. */
export const ln = (value: Rational): Rational => Rational.createDecimal(lnFixed(value), places);

/** The same as a fixed point number. */
function lnFixed({ numerator, denominator }: Rational): bigint {
  // value = m × 2^k with m from 1/2 to 2, where the series of atanh is fast.
  const k = bitLength(numerator) - bitLength(denominator);
  const n = k >= 0 ? numerator : numerator << BigInt(-k);
  const d = k >= 0 ? denominator << BigInt(k) : denominator;
  return (2n * atanh((n - d) * scale / (n + d))) + (BigInt(k) * ln2());
}

const ln2 = lazy(() => 2n * atanh(scale / 3n));

/** atanh of a fixed point number with an absolute value of at most 1/3. */
function atanh(z: bigint): bigint {
  const square = z * z / scale;
  let power = z;
  let sum = 0n;
  for (let i = 1n; power !== 0n; i += 2n) {
    sum += power / i;
    power = power * square / scale;
  }

  return sum;
}

export { bitLength };
