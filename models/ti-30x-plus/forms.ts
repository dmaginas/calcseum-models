import { abs, countDigits, greatestCommonDivisor, powerOfTen } from './big-integer';
import { EntrySymbol, FractionTemplate, type Item, RootTemplate, Row, Texts } from './items';
import * as Powers from './powers';
import { Rational } from './rational';
import { Ti30xException } from './ti30x-error';

/** Above this, a step goes on as a decimal number (own choice, like the denominator of a fraction). */
const longestPart = 300;

/** The factor of π and the rational part of a sum have at most 10 digits (D22b; own choice above). */
const largestFactor = 9_999_999_999n;

/** The common denominator is at most 1000 (D22; own choice for roots, like fractions). */
const largestDenominator = 1000n;

const countPartDigits = (value: Rational): number =>
  Math.max(countDigits(value.numerator), countDigits(value.denominator));

const digitsOf = (value: bigint): Item[] => [...abs(value).toString()].map((digit) => new EntrySymbol(digit));

/** An exact irrational value (section Exact results): a sum of roots, or a rational multiple of π. */
export type Form = Surd | PiMultiple;

/** What the forms have in common. */
interface ExactForm {
  /** A part has more than 300 digits. */
  readonly isTooLong: boolean;

  /** The value with far more than 13 correct digits. */
  approximate(): Rational;

  /**
   * The limits of the section Exact results that a result must keep to be shown exactly.
   * @param mayBeFraction False for an entry with ÷ and without a fraction template: then a coefficient that is no whole
   * number makes the result decimal, as for a fraction (section Fractions).
   */
  fits(mayBeFraction: boolean): boolean;

  /** The result as the screen shows it, in the notation of the entry: `2√{2}`, `{5π/6}`. */
  toRow(): Row;
}

export interface SurdTerm {
  readonly radicand: bigint;
  readonly coefficient: Rational;
}

/** Square factors are searched up to this prime (own choice); a larger one is found only as a square. */
const largestTrialDivisor = 10_000;

const knownSquarefree = BigInt(largestTrialDivisor + 1) ** 3n;

/** The primes to search: a sum of roots does this for each of its terms. */
const trialDivisors: readonly number[] = findPrimes(largestTrialDivisor);

function findPrimes(largest: number): number[] {
  const primes: number[] = [];
  for (let number = 2; number <= largest; number++) {
    if (!primes.some((prime) => prime * prime <= number && number % prime === 0)) {
      primes.push(number);
    }
  }

  return primes;
}

/** The digits that a sum may lose by terms that nearly cancel; more are calculated anew. */
const largestLoss = 10;

/**
 * A sum of rational multiples of square roots with squarefree radicands; the radicand 1 is the rational part. The terms
 * stand in the order of the screen: the rational part first, then the roots by falling radicand (D21).
 */
export class Surd implements ExactForm {
  /** More different roots make a step decimal (own choice of story 14), so that no power or product takes long. */
  static readonly mostRoots = 50;

  /** The terms without zeros, in the order of the screen. */
  readonly terms: readonly SurdTerm[];

  /** The value, once it was calculated: each step needs it more than once. */
  #digits: Rational | null = null;

  private constructor(terms: readonly SurdTerm[]) {
    this.terms = terms;
  }

  /** The value if it has no root, else null. */
  get asRational(): Rational | null {
    const first = this.terms[0];
    return first === undefined ? Rational.zero : this.terms.length === 1 && first.radicand === 1n ? first.coefficient : null;
  }

  /** A part has more than 300 digits, or the sum has more than 50 different roots. */
  get isTooLong(): boolean {
    return this.terms.filter((term) => term.radicand !== 1n).length > Surd.mostRoots || this.terms.some((term) =>
      countDigits(term.radicand) > longestPart || countPartDigits(term.coefficient) > longestPart);
  }

  static of(value: Rational): Surd {
    return Surd.create([{ radicand: 1n, coefficient: value }]);
  }

  /** Adds up equal radicands and leaves out zeros. */
  static create(terms: Iterable<SurdTerm>): Surd {
    const sums = new Map<bigint, Rational>();
    for (const { radicand, coefficient } of terms) {
      sums.set(radicand, sums.get(radicand)?.add(coefficient) ?? coefficient);
    }

    return new Surd([...sums]
      .map(([radicand, coefficient]) => ({ radicand, coefficient }))
      .filter((term) => !term.coefficient.isZero)
      .sort(({ radicand: a }, { radicand: b }) => (a === 1n ? -1 : b === 1n ? 1 : a > b ? -1 : 1)));
  }

  /**
   * The sum with exactly these terms, as it was kept.
   * @returns Null if no calculation gives it: terms in another order or twice, a radicand with a square factor, no root at
   * all, or too long parts.
   */
  static restore(terms: readonly SurdTerm[]): Surd | null {
    // A radicand whose factors cannot be found was never simplified by a root, but by a product of two roots.
    if (terms.some(({ radicand }) =>
      radicand <= 0n || countDigits(radicand) > longestPart || (Surd.splitSquare(radicand)?.root ?? 1n) !== 1n)) {
      return null;
    }

    const surd = Surd.create(terms);
    const isSame = surd.terms.length === terms.length && surd.terms.every((term, index) =>
      term.radicand === terms[index]!.radicand && term.coefficient.equals(terms[index]!.coefficient));
    return isSame && surd.asRational === null && !surd.isTooLong ? surd : null;
  }

  /**
   * The square root of a rational of at least 0, simplified: √(p/q) = √(pq)/q (D20).
   * @returns Null if the radicand is too long or its square factors cannot be found (own choice).
   */
  static squareRoot(value: Rational): Surd | null {
    const radicand = value.numerator * value.denominator;
    const split = countDigits(radicand) > longestPart ? null : Surd.splitSquare(radicand);
    return split && Surd.create([{ radicand: split.free, coefficient: Rational.create(split.root, value.denominator) }]);
  }

  /** n = root² × free with a squarefree free; null if a large factor stays unknown. */
  static splitSquare(value: bigint): { root: bigint; free: bigint } | null {
    if (value === 0n) {
      return { root: 0n, free: 1n };
    }

    let root = 1n;
    let free = 1n;
    let isPrime = false;
    for (const [index, divisor] of trialDivisors.entries()) {
      if (value <= Number.MAX_SAFE_INTEGER) {
        // Small numbers are divided much faster without `bigint`.
        const small = splitSmall(Number(value), index);
        return small && { root: root * BigInt(small.root), free: free * BigInt(small.free) };
      }

      const large = BigInt(divisor);
      if (large * large > value) {
        // Without a factor up to its root, the rest is 1 or a prime.
        isPrime = true;
        break;
      }

      let count = 0;
      while (value % large === 0n) {
        value /= large;
        count++;
      }

      root *= large ** BigInt(Math.floor(count / 2));
      free *= count % 2 === 1 ? large : 1n;
    }

    if (value === 1n) {
      return { root, free };
    }

    const square = Powers.integerRoot(value, 2);
    if (square * square === value) {
      return { root: root * square, free };
    }

    // All prime factors left are above the largest divisor: below its cube, the rest is a prime or a product of two.
    return isPrime || value < knownSquarefree ? { root, free: free * value } : null;
  }

  static add(left: Surd, right: Surd): Surd {
    return Surd.create([...left.terms, ...right.terms]);
  }

  static scale(surd: Surd, factor: Rational): Surd {
    return Surd.create(surd.terms.map(({ radicand, coefficient }) => ({ radicand, coefficient: coefficient.multiply(factor) })));
  }

  /** √a × √b = g√(ab/g²) with g = gcd(a, b), which is squarefree again. */
  static multiply(left: Surd, right: Surd): Surd {
    return Surd.create(left.terms.flatMap((a) => right.terms.map((b) => {
      const common = greatestCommonDivisor(a.radicand, b.radicand);
      return {
        radicand: (a.radicand / common) * (b.radicand / common),
        coefficient: a.coefficient.multiply(b.coefficient).multiply(Rational.fromInteger(common)),
      };
    })));
  }

  /**
   * Divides by a surd of one term, so that the root moves into the numerator: 1/√2 = √2/2 (D20).
   * @returns Null for a divisor of two or more terms (own choice: then the step is decimal).
   * @throws Ti30xException Division by 0.
   */
  static divide(dividend: Surd, divisor: Surd): Surd | null {
    const first = divisor.terms[0];
    if (first === undefined) {
      throw new Ti30xException('DivisionByZero');
    }

    if (divisor.terms.length > 1) {
      return null;
    }

    const { radicand, coefficient } = first;
    const inverse = Rational.one.divide(coefficient.multiply(Rational.fromInteger(radicand)));
    return Surd.multiply(dividend, Surd.create([{ radicand, coefficient: inverse }]));
  }

  approximate(): Rational {
    this.#digits ??= this.#calculate();
    return this.#digits;
  }

  #calculate(): Rational {
    // Terms that nearly cancel lose as many digits as the sum lies below the coefficients: then once more with them.
    const digits = Math.max(...this.terms.map((term) => countPartDigits(term.coefficient)));
    const sum = this.#approximateTo(60 + digits);
    const lost = sum.isZero ? 60 + (2 * digits) : digits - sum.magnitude();
    return lost > largestLoss ? this.#approximateTo(60 + digits + lost) : sum;
  }

  #approximateTo(places: number): Rational {
    const scale = powerOfTen(places);
    return this.terms.reduce((sum, { radicand, coefficient }) => {
      const root = radicand === 1n ? scale : Powers.integerRoot(radicand * scale * scale, 2);
      return sum.add(coefficient.multiply(Rational.createDecimal(root, places)));
    }, Rational.zero);
  }

  /**
   * The simplified radicand is at most 1000 and the numerator of a coefficient at most 99 (D20c, D20d, D21); at most two
   * terms, the rational part counted, with a common denominator of at most 1000 (own choices).
   */
  fits(mayBeFraction: boolean): boolean {
    const denominator = this.#commonDenominator();
    return this.terms.length <= 2
      && denominator <= largestDenominator
      && (mayBeFraction || denominator === 1n)
      && this.terms.every(({ radicand, coefficient }) => (radicand === 1n
        ? abs(coefficient.numerator) <= largestFactor
        : radicand <= 1000n && abs(coefficient.numerator) <= 99n));
  }

  /**
   * `2√{2}`, `1+√{2}`, `√{3}+√{2}`; with a denominator one fraction over it, `{√{2}/2}` or `{1+√{2}/2}`. The sign of a
   * single term stands before the fraction, as for a fraction (own choice).
   */
  toRow(): Row {
    const denominator = this.#commonDenominator();
    const whole = this.terms.map(({ radicand, coefficient }) =>
      ({ radicand, numerator: coefficient.numerator * denominator / coefficient.denominator }));
    const row = new Row();
    if (denominator === 1n) {
      addTerms(row, whole);
      return row;
    }

    const first = whole[0]!;
    if (whole.length === 1 && first.numerator < 0n) {
      row.add(new EntrySymbol(Texts.negative));
      first.numerator = -first.numerator;
    }

    const numerator = new Row();
    addTerms(numerator, whole);
    row.add(new FractionTemplate(numerator, new Row(...digitsOf(denominator))));
    return row;
  }

  #commonDenominator(): bigint {
    return this.terms.reduce((lcm, { coefficient: { denominator } }) =>
      lcm / greatestCommonDivisor(lcm, denominator) * denominator, 1n);
  }
}

/** The search of `splitSquare` from a place of `trialDivisors` on, for a rest that fits into a `number`. */
function splitSmall(value: number, start: number): { root: number; free: number } | null {
  let root = 1;
  let free = 1;
  for (let index = start; index < trialDivisors.length; index++) {
    const divisor = trialDivisors[index]!;
    if (divisor * divisor > value) {
      return { root, free: free * value };
    }

    let isOdd = false;
    while (value % divisor === 0) {
      value /= divisor;
      root *= isOdd ? divisor : 1;
      isOdd = !isOdd;
    }

    free *= isOdd ? divisor : 1;
  }

  const square = Math.round(Math.sqrt(value));
  if (square * square === value) {
    return { root: root * square, free };
  }

  return value < knownSquarefree ? { root, free: free * value } : null;
}

function addTerms(row: Row, terms: readonly { radicand: bigint; numerator: bigint }[]): void {
  for (const [index, { radicand, numerator }] of terms.entries()) {
    if (index > 0 || numerator < 0n) {
      row.add(new EntrySymbol(index === 0 ? Texts.negative : numerator < 0n ? Texts.subtract : Texts.add));
    }

    if (radicand === 1n || abs(numerator) !== 1n) {
      digitsOf(numerator).forEach((digit) => row.add(digit));
    }

    if (radicand !== 1n) {
      row.add(new RootTemplate(null, new Row(...digitsOf(radicand))));
    }
  }
}

/** A rational multiple of π other than 0 (section Exact results). */
export class PiMultiple implements ExactForm {
  /** π with 50 places; 13 digits give 3.141592653590 (p. 20). */
  static readonly pi = Rational.create(314159265358979323846264338327950288419716939937510n, 10n ** 50n);

  readonly factor: Rational;

  constructor(factor: Rational) {
    this.factor = factor;
  }

  get isTooLong(): boolean {
    return countPartDigits(this.factor) > longestPart;
  }

  approximate(): Rational {
    return this.factor.multiply(PiMultiple.pi);
  }

  /** The factor has a numerator of at most 10 digits (D22b) and a denominator of at most 1000 (D22). */
  fits(mayBeFraction: boolean): boolean {
    return abs(this.factor.numerator) <= largestFactor
      && this.factor.denominator <= largestDenominator
      && (mayBeFraction || this.factor.isWhole);
  }

  /** `2π` without a sign between (p. 20), `π`, `{5π/6}`, `⁻{π/2}`. */
  toRow(): Row {
    const { numerator, denominator, isWhole, sign } = this.factor;
    const row = new Row(...(sign < 0 ? [new EntrySymbol(Texts.negative)] : []));
    const multiple = [...(abs(numerator) === 1n ? [] : digitsOf(numerator)), new EntrySymbol(Texts.pi)];
    if (isWhole) {
      multiple.forEach((item) => row.add(item));
    } else {
      row.add(new FractionTemplate(new Row(...multiple), new Row(...digitsOf(denominator))));
    }

    return row;
  }
}
