import { abs } from './big-integer';
import * as ComplexNumbers from './complex-numbers';
import * as Arithmetic from './arithmetic';
import { EntrySymbol, FractionTemplate, isText, MixedTemplate, PowerTemplate, Row, Texts } from './items';
import type { ComplexFormat } from './mode-menu';
import * as NumberBases from './number-base';
import { type AngleUnit, NumberFormat } from './number-format';
import * as NumberFunctions from './number-functions';
import { Rational } from './rational';
import { Ti30xException } from './ti30x-error';
import { Ti30xNumber } from './ti30x-number';
import * as Trigonometry from './trigonometry';
import { Value } from './value';

/** The reduced denominator is at most 1000 (D5d). */
const largestDenominator = 1000n;

/** The value is below 1000 (D5f). */
const fractionLimit = Rational.fromInteger(1000);

/** From 1E10 seconds on, an angle stays decimal (own choice). */
const secondsLimit = Rational.powerOfTen(10);

const largestWholeAnswer = Rational.powerOfTen(Ti30xNumber.digits);

/** The shown parts of a complex result (Own choices of story 5: Form of a+bi). */
export interface ComplexParts {
  /** The real part, or the absolute value of r∠θ. */
  readonly first: Ti30xResult;

  /** The imaginary part without its sign, or the angle of r∠θ. */
  readonly second: Ti30xResult;

  /** The imaginary part is negative. */
  readonly isNegative: boolean;
  readonly isPolar: boolean;
}

/** What `Ti30xResult.with` changes. */
type Changes = Partial<Pick<Ti30xResult, 'value' | 'answer' | 'shown' | 'isExact' | 'parts' | 'base'>>;

/**
 * The result of an entry as the screen shows it: a reduced improper fraction (section Fractions), an exact root or
 * multiple of π (section Exact results), an angle in degrees, minutes, and seconds, a mixed number, prime factors, or a
 * decimal number of at most 10 digits (section Digits). A complex result is a+bi or r∠θ, each part in one of these
 * forms (Own choices of story 5). In HEX, BIN, and OCT, it is a whole number with its sign (section Number bases).
 */
export class Ti30xResult {
  /** The whole value with its exact form, which the toggle shows in the other form. */
  readonly value: Value;

  /** What `ans` gets: an exact result stays exact, a decimal one gets 13 digits. */
  readonly answer: Value;

  /**
   * The result in the notation of the entry, which the screen lays out and enter in the history pastes: `{41/9}`,
   * `2√{2}`, `{5π/6}`, `0.625`, `6.67E⁻11`, `1°30′0″`, `4{1/2}`, `2^{3}×3`.
   */
  readonly shown: Row;

  /**
   * A fraction, a root, a multiple of π, an angle of ▸DMS, a mixed number, prime factors, or a number with a sign of
   * TYPE are shown: a form that the modes leave alone and that ◂▸≈ makes decimal. False for a decimal or whole number.
   */
  readonly isExact: boolean;

  /** The parts of a result in the form a+bi or r∠θ; null for every other result. */
  readonly parts: ComplexParts | null;

  /** The base whose sign the shown number has; null for a result of DEC. */
  readonly base: NumberBases.NumberBase | null;

  constructor(
    value: Value, answer: Value, shown: Row, isExact: boolean, parts: ComplexParts | null = null,
    base: NumberBases.NumberBase | null = null) {
    this.value = value;
    this.answer = answer;
    this.shown = shown;
    this.isExact = isExact;
    this.parts = parts;
    this.base = base;
  }

  /** 0, as each variable has it after a reset. */
  static get zero(): Ti30xResult {
    return Ti30xResult.choose(Value.exact(Rational.zero), true, false);
  }

  /**
   * Where a result in the form a+bi or r∠θ that is wider than the line breaks (Own choices of story 5: Wide result):
   * the place of the sign of its imaginary part, or of ∠, outside of parentheses; null if it has no such place.
   */
  get breakPlace(): number | null {
    if (this.parts === null) {
      return null;
    }

    let place: number | null = null;
    let depth = 0;
    const items = this.shown.items;
    for (let i = 1; i < items.length; i++) {
      const before = items[i - 1];
      depth += before instanceof EntrySymbol && before.isOpen ? 1 : isText(before, Texts.close) ? -1 : 0;
      if (depth === 0 && isText(items[i], Texts.add, Texts.subtract, Texts.angle)) {
        place = i;
      }
    }

    return place;
  }

  /** A mixed number is shown, in MathPrint or in Classic. */
  get isMixed(): boolean {
    return this.shown.items.some((item) => item instanceof MixedTemplate || isText(item, Texts.mixedSpace));
  }

  /** The text form, with `-` for the negative sign: `-{2/3}`, `6.67E-11`. */
  get text(): string {
    return this.shown.toText().replaceAll(Texts.negative, '-');
  }

  /** A kept result with all its members, as it was shown. */
  static restore(
    value: Value, answer: Value, shown: Row, isExact: boolean, parts: ComplexParts | null,
    base: NumberBases.NumberBase | null): Ti30xResult {
    return new Ti30xResult(value, answer, shown, isExact, parts, base);
  }

  /**
   * @param mayBeFraction The entry has no ÷ or %, or it has a fraction template (D6, D12).
   * @param converts The entry ends with ▸f◂▸d, which changes between fraction and decimal.
   * @param format The format of a complex result; a real one stays real (Own choices of story 5: r∠θ).
   * @param unit The unit of the angle of r∠θ.
   * @throws Ti30xException Overflow.
   */
  static choose(
    value: Value, mayBeFraction: boolean, converts: boolean, format: ComplexFormat = 'Real',
    unit: AngleUnit = 'Degree'): Ti30xResult {
    if (value.isComplex) {
      return format === 'Polar' ? Ti30xResult.polar(value, unit) : rectangular(value);
    }

    if (value.form !== null) {
      // ▸f◂▸d leaves an exact root or multiple of π as it is (D24, D24b).
      return value.form.fits(mayBeFraction) ? exact(value) : decimal(value);
    }

    const number = value.number;
    const isFraction = value.isRational && !number.isWhole && mayBeFraction && fits(number);
    if (converts && !number.isWhole) {
      const fraction = isFraction ? null : findFraction(value);
      return fraction !== null ? exact(Value.exact(fraction)) : decimal(value);
    }

    return isFraction ? exact(value) : decimal(value);
  }

  /**
   * ◂▸≈: an exact result, or an angle of ▸DMS, becomes decimal; a decimal one becomes its exact form if it fits, else
   * the fraction that ▸f◂▸d finds; a whole number stays (p. 8, D18).
   * @throws Ti30xException Overflow.
   */
  static toggle(shown: Ti30xResult): Ti30xResult {
    const { value, parts } = shown;
    if (parts !== null) {
      // Both parts at once (Own choices of story 5: Digits).
      const change = shown.isExact ? (part: Ti30xResult) => decimal(part.value) : Ti30xResult.toggle;
      const first = change(parts.first);
      const second = change(parts.second);

      // Parts that become exact give their exact value to ans, as a real result does (REQ-13).
      const toggled = shown.isExact || parts.isPolar
        ? value
        : Value.complex(first.value, parts.isNegative ? Arithmetic.negate(second.value) : second.value);
      return combine(toggled, { ...parts, first, second });
    }

    if (shown.isExact) {
      return decimal(value);
    }

    if (value.form !== null) {
      return value.form.fits(true) ? exact(value) : decimal(value);
    }

    if (value.number.isWhole) {
      return decimal(value);
    }

    const fraction = findFraction(value.isRational ? value : value.toDecimal());
    return fraction !== null ? exact(Value.exact(fraction)) : decimal(value);
  }

  /**
   * The result with the sign of a base: in HEX, BIN, and OCT its whole part, which `ans` gets too; with d, as ▸Dec
   * shows it while another base is set, the decimal number (Own choices of story 24).
   * @throws Ti30xException Invalid data type for a complex value, or Overflow.
   */
  static inBase(value: Value, base: NumberBases.NumberBase): Ti30xResult {
    value = ComplexNumbers.realOnly(value);
    let result: Ti30xResult;
    if (base === 'Decimal') {
      result = decimal(value);
    } else {
      const whole = NumberFunctions.wholePart(value).number.numerator;
      value = Value.exact(Rational.fromInteger(whole));
      const digits = [...NumberBases.write(base, whole)].map((digit) => EntrySymbol.ofDigit(digit));
      result = new Ti30xResult(value, value, new Row(...digits), true);
    }

    result.shown.add(new EntrySymbol(EntrySymbol.signOf(base)));
    return result.with({ isExact: true, base });
  }

  /**
   * r∠θ: the absolute value and the argument in the set unit (p. 60), each chosen as a real result; ▸r∠θ shows a real
   * value so too, 5∠0 (own choice).
   * @throws Ti30xException Overflow.
   */
  static polar(value: Value, unit: AngleUnit): Ti30xResult {
    return combine(value, {
      first: choosePart(ComplexNumbers.abs(value)),
      second: choosePart(ComplexNumbers.angle(value, unit)),
      isNegative: false,
      isPolar: true,
    });
  }

  /** The characters of a number as symbols, with ⁻ for its signs. */
  static digitRow(text: string): Row {
    return new Row(...[...text].map((character) => new EntrySymbol(character === '-' ? Texts.negative : character)));
  }

  /**
   * At most 10 digits; zeros at the end are left out, and a number below 1 has a 0 before the point. More than 10
   * digits before the point, or a number that would show only zeros, switch to scientific notation (D7, D8; the
   * limit for small numbers is an own choice).
   */
  static formatDecimal(number: Rational): string {
    if (number.isZero) {
      return '0';
    }

    const shown = 10;
    const magnitude = number.magnitude();
    if (magnitude < shown) {
      const places = magnitude >= 0 ? shown - 1 - magnitude : shown - 1;
      const fixedNumber = Ti30xNumber.roundToPlaces(number, places);
      if (!fixedNumber.isZero && fixedNumber.firstExponent < shown) {
        return Ti30xResult.formatFixed(fixedNumber);
      }
    }

    const scientific = Ti30xNumber.roundTo(number, shown);
    const exponent = scientific.firstExponent;
    const mantissa = Ti30xNumber.roundTo(scientific.toRational().divide(Rational.powerOfTen(exponent)), shown);
    return `${Ti30xResult.formatFixed(mantissa)}E${exponent}`;
  }

  /** All digits without an exponent. */
  static formatFixed(number: Ti30xNumber): string {
    const digits = abs(number.mantissa).toString();
    const sign = number.mantissa < 0n ? '-' : '';
    if (number.exponent >= 0) {
      return sign + digits + '0'.repeat(number.exponent);
    }

    const before = digits.length + number.exponent;
    return before <= 0
      ? `${sign}0.${'0'.repeat(-before)}${digits}`
      : `${sign}${digits.slice(0, before)}.${digits.slice(before)}`;
  }

  with(changes: Changes): Ti30xResult {
    const {
      value = this.value, answer = this.answer, shown = this.shown, isExact = this.isExact, parts = this.parts,
      base = this.base,
    } = changes;
    return new Ti30xResult(value, answer, shown, isExact, parts, base);
  }

  /** The same value without the sign of a base, as a variable keeps it. */
  withoutBase(): Ti30xResult {
    return this.base === null ? this : decimal(this.value);
  }

  /**
   * ▸DMS: the same value and `ans`, shown in degrees, minutes, and seconds (p. 23, 24). The angle is rounded as a
   * number of seconds, to at most 10 digits and at most 6 decimals (own choice).
   * @param unit The unit of the value.
   * @throws Ti30xException Overflow.
   */
  toDms(unit: AngleUnit): Ti30xResult {
    const digits = 10;
    const mostPlaces = 6;
    let degrees: Rational;
    try {
      degrees = Trigonometry.convert(this.value, unit, 'Degree').number;
    } catch (error) {
      if (!(error instanceof Ti30xException)) {
        throw error;
      }

      // In degrees the angle leaves the range, so it is far above the limit of the seconds.
      return decimal(this.value).with({ answer: this.answer });
    }

    const all = degrees.multiply(Rational.fromInteger(3600));
    const places = Math.min(Math.max(digits - 1 - (all.isZero ? 0 : all.magnitude()), 0), mostPlaces);
    const seconds = Ti30xNumber.roundToPlaces(all, places).toRational();
    if (seconds.abs().isAtLeast(secondsLimit)) {
      return decimal(this.value).with({ answer: this.answer });
    }

    const whole = abs(seconds.numerator) / seconds.denominator;
    const rest = seconds.abs().subtract(Rational.fromInteger(whole - (whole % 60n)));
    const text = `${seconds.sign < 0 ? '-' : ''}${whole / 3600n}${Texts.degree}${whole / 60n % 60n}${Texts.minute}`
      + `${Ti30xResult.formatFixed(Ti30xNumber.roundToPlaces(rest, places))}${Texts.second}`;
    return this.with({ shown: Ti30xResult.digitRow(text), isExact: true });
  }

  /**
   * ▸n/d◂▸Un/d: a fraction above 1 or below −1 as a mixed number, with the sign before its whole number; every other
   * result stays (own choice). The value and `ans` are the same.
   */
  toMixed(): Ti30xResult {
    const number = this.value.number;
    if (!this.isExact || !this.value.isRational || number.abs().isLess(Rational.one)) {
      return this;
    }

    const numerator = abs(number.numerator);
    const row = Ti30xResult.digitRow(number.sign < 0 ? '-' : '');
    row.add(new MixedTemplate(
      Ti30xResult.digitRow(`${numerator / number.denominator}`), Ti30xResult.digitRow(`${numerator % number.denominator}`),
      Ti30xResult.digitRow(`${number.denominator}`)));
    return this.with({ shown: row });
  }

  /**
   * ▸Pfactor: the prime factors with × between them, equal ones as a power; 1 and a prime number show themselves (own
   * choice). The value and `ans` are the same.
   * @throws Ti30xException Domain for a value that is no whole number from 1 to 9999999999.
   */
  toFactors(): Ti30xResult {
    const row = new Row();
    for (const { prime, count } of NumberFunctions.primeFactors(this.value)) {
      if (row.count > 0) {
        row.add(new EntrySymbol(Texts.multiply));
      }

      for (const digit of `${prime}`) {
        row.add(new EntrySymbol(digit));
      }

      if (count > 1) {
        row.add(new PowerTemplate(Ti30xResult.digitRow(`${count}`)));
      }
    }

    return this.with({ shown: row.count > 0 ? row : Ti30xResult.digitRow('1'), isExact: true });
  }

  /**
   * The result as the modes show it: a decimal or whole number in this form, from its 13 digits; an exact result, prime
   * factors, and an angle of ▸DMS stay (REQ-11, p. 24). The parts of a complex result each take the form on their own
   * (Own choices of story 5: Digits). The values stay in full.
   */
  in(format: NumberFormat): Ti30xResult;

  /**
   * A complex result in the set format and unit, as RECALL VAR shows and pastes it (Own choices of story 5: Variables
   * and ans); a real result stays as it is.
   * @throws Ti30xException Overflow.
   */
  in(format: ComplexFormat, unit: AngleUnit): Ti30xResult;
  in(format: NumberFormat | ComplexFormat, unit: AngleUnit = 'Degree'): Ti30xResult {
    if (!(format instanceof NumberFormat)) {
      return this.parts === null
        ? this
        : Ti30xResult.choose(this.value, true, false, format, unit).with({ answer: this.answer });
    }

    if (this.parts !== null) {
      const parts = { ...this.parts, first: this.parts.first.in(format), second: this.parts.second.in(format) };
      return this.with({ shown: rowOf(parts), parts });
    }

    return this.isExact ? this : this.with({ shown: Ti30xResult.digitRow(format.format(this.answer.number)) });
  }
}

/** a+bi, each part chosen as a real result, its fractions stacked also after ÷ (own choice of story 5). */
function rectangular(value: Value): Ti30xResult {
  const imaginary = value.imaginaryValue;
  const isNegative = Trigonometry.approximate(imaginary).sign < 0;
  return combine(value, {
    first: choosePart(value.real),
    second: choosePart(isNegative ? Arithmetic.negate(imaginary) : imaginary),
    isNegative,
    isPolar: false,
  });
}

const choosePart = (part: Value): Ti30xResult => Ti30xResult.choose(part, true, false);

/**
 * The parts as one result. If one part cannot be exact, both are decimal (Own choices of story 5: Exact parts); `ans`
 * keeps the exact value of an exact result, else 13 digits of each part.
 */
function combine(value: Value, parts: ComplexParts): Ti30xResult {
  const canBeExact = (part: Ti30xResult) => part.isExact || (part.value.isRational && part.value.number.isWhole);
  if (!canBeExact(parts.first) || !canBeExact(parts.second)) {
    parts = { ...parts, first: decimal(parts.first.value), second: decimal(parts.second.value) };
  }

  const isExact = parts.first.isExact || parts.second.isExact;
  const answer = isExact ? value : Value.complex(decimal(value.real).answer, decimal(value.imaginaryValue).answer);
  return new Ti30xResult(value, answer, rowOf(parts), isExact, parts);
}

/**
 * `5∠{π/2}`; `3+4i`, `5+i`, `-i`, `5i`: the imaginary part follows with its sign, 1 before i and a real part 0 are left
 * out, in every mode (own choice). An imaginary part with a sign between its terms stands in parentheses (own choice).
 */
function rowOf({ first, second, isNegative, isPolar }: ComplexParts): Row {
  const factor = second.shown.clone().items;
  if (isPolar) {
    return new Row(...first.shown.clone().items, new EntrySymbol(Texts.angle), ...factor);
  }

  const hasReal = !first.value.number.isZero;
  const row = hasReal ? first.shown.clone() : new Row();
  if (isNegative || hasReal) {
    row.add(new EntrySymbol(!hasReal ? Texts.negative : isNegative ? Texts.subtract : Texts.add));
  }

  const isSum = factor.some((item) => isText(item, Texts.add, Texts.subtract));
  if (isSum) {
    row.add(new EntrySymbol(Texts.open));
  }

  if (second.value.form !== null || !second.value.number.equals(Rational.one)) {
    for (const item of factor) {
      row.add(item);
    }
  }

  if (isSum) {
    row.add(new EntrySymbol(Texts.close));
  }

  row.add(new EntrySymbol(Texts.imaginary));
  return row;
}

function exact(value: Value): Ti30xResult {
  if (value.form !== null) {
    return new Ti30xResult(value, value, value.form.toRow(), true);
  }

  const number = value.number;
  const row = new Row();
  if (number.sign < 0) {
    row.add(new EntrySymbol(Texts.negative));
  }

  row.add(new FractionTemplate(
    Ti30xResult.digitRow(`${abs(number.numerator)}`), Ti30xResult.digitRow(`${number.denominator}`)));
  return new Ti30xResult(value, value, row, true);
}

function decimal(value: Value): Ti30xResult {
  const number = value.number;
  const answer = value.isRational && number.isWhole && number.abs().isLess(largestWholeAnswer)
    ? value
    : Value.decimal(number);
  return new Ti30xResult(value, answer, Ti30xResult.digitRow(Ti30xResult.formatDecimal(answer.number)), false);
}

const fits = (number: Rational): boolean => number.denominator <= largestDenominator && number.abs().isLess(fractionLimit);

/** A fraction for ▸f◂▸d: the value itself, or the simplest one with the same 13 digits. */
function findFraction(value: Value): Rational | null {
  if (value.isRational) {
    return fits(value.number) ? value.number : null;
  }

  // The convergents of the continued fraction are the simplest fractions near the value.
  const target = Ti30xNumber.fromRational(value.number);
  let rest = value.number;
  let before = { numerator: 0n, denominator: 1n };
  let current = { numerator: 1n, denominator: 0n };
  while (current.denominator <= largestDenominator) {
    const whole = (rest.numerator - (rest.sign < 0 ? rest.denominator - 1n : 0n)) / rest.denominator;
    [before, current] = [current, {
      numerator: (whole * current.numerator) + before.numerator,
      denominator: (whole * current.denominator) + before.denominator,
    }];
    if (current.denominator > largestDenominator) {
      break;
    }

    const candidate = Rational.create(current.numerator, current.denominator);
    const rounded = Ti30xNumber.fromRational(candidate);
    if (rounded.mantissa === target.mantissa && rounded.exponent === target.exponent) {
      return fits(candidate) ? candidate : null;
    }

    const remainder = rest.subtract(Rational.fromInteger(whole));
    if (remainder.isZero) {
      break;
    }

    rest = Rational.one.divide(remainder);
  }

  return null;
}
