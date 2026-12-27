import { OverflowError } from './arithmetic-error';
import { DisplaySigns } from './display';
import { abs, digits as mantissaDigits, El531thNumber, powerOfTen } from './el531th-number';
import { Fraction } from './fraction';
import type { SymbolKind } from './symbol';

export const maxBaseDigits = 10;

/**
 * So many units of the 14th digit a number can differ from a whole one and still count as this one, because each step of
 * a calculation rounds.
 */
const tolerance = 2n;

/** The digits of the decimal numbers and, in a number base, `A` to `F`. */
export const digitCharacters = '0123456789ABCDEF';

/** The character of a digit from 0 to 15 in the upper line. */
export const toCharacter = (digit: number): string => digitCharacters[digit]!;

/**
 * A base for whole numbers with up to 10 digits; the upper half of them stands for the negative numbers. The rules are in
 * el531th-behaviour.md, Own choices for story 6. Decimal numbers have no `NumberBase`: there it is null.
 */
export class NumberBase {
  // The limits are those of the table [16].
  static readonly binary = new NumberBase('BIN', 2, DisplaySigns.Binary, -512n, 511n);
  static readonly pental = new NumberBase('PEN', 5, DisplaySigns.Pental, -4_882_812n, 4_882_812n);
  static readonly octal = new NumberBase('OCT', 8, DisplaySigns.Octal, -536_870_912n, 536_870_911n);
  static readonly hexadecimal =
    new NumberBase('HEX', 16, DisplaySigns.Hexadecimal, -9_999_999_999n, 9_999_999_999n);

  /** As in the upper line after ▶. */
  readonly name: string;
  readonly radix: number;

  /** The flag of `DisplaySigns`. */
  readonly sign: number;
  readonly smallest: bigint;
  readonly largest: bigint;

  /** The number of different texts with 10 digits. */
  readonly #modulus: bigint;

  private constructor(name: string, radix: number, sign: number, smallest: bigint, largest: bigint) {
    this.name = name;
    this.radix = radix;
    this.sign = sign;
    this.smallest = smallest;
    this.largest = largest;
    this.#modulus = BigInt(radix) ** BigInt(maxBaseDigits);
  }

  /** The lower line shows some letters small. */
  static toLowerLine(digits: string): string {
    return digits.replaceAll('B', 'b').replaceAll('D', 'd');
  }

  /** Cuts off the places after the decimal point. A number that is almost whole counts as this whole one. */
  static cut(value: El531thNumber): bigint {
    const lastPlace = mantissaDigits - 1;
    if (value.exponent >= lastPlace) {
      return value.signedMantissa * powerOfTen(value.exponent - lastPlace);
    }

    if (value.exponent < -1) {
      return 0n;
    }

    const divisor = powerOfTen(lastPlace - value.exponent);
    let whole = value.mantissa / divisor;
    const rest = value.mantissa % divisor;

    // The next whole number can have a digit more; then a unit of its 14th digit is ten times as large.
    const next = El531thNumber.create(whole + 1n, 0);
    if (divisor - rest <= tolerance * powerOfTen(next.exponent - value.exponent)) {
      whole++;
    }

    return value.isNegative ? -whole : whole;
  }

  /** The whole number that a number equals or almost equals; null if there is none. */
  static findWhole(value: El531thNumber): bigint | null {
    const whole = NumberBase.cut(value);
    const unit = powerOfTen(Math.max(mantissaDigits - 1 - El531thNumber.create(whole, 0).exponent, 0));
    const difference = Fraction.fromNumber(value).subtract(Fraction.create(whole, 1));
    return abs(difference.numerator) * unit <= tolerance * difference.denominator ? whole : null;
  }

  /**
   * The value of a number as it is typed. Zeros at its beginning do not count.
   * @throws OverflowError It has too many digits, or it lies between the positive and the negative numbers.
   */
  read(digits: string): El531thNumber {
    const significant = digits.replace(/^0+/, '');
    if (significant.length > maxBaseDigits) {
      throw new OverflowError();
    }

    const value = [...significant].reduce(
      (sum, digit) => sum * BigInt(this.radix) + BigInt(digitCharacters.indexOf(digit)), 0n);
    return this.#checkRange(value > this.largest ? value - this.#modulus : value);
  }

  /** The digits of a whole number inside the range; a negative one is a complement. */
  format(value: El531thNumber): string {
    const whole = NumberBase.cut(value);
    return (whole < 0n ? whole + this.#modulus : whole).toString(this.radix).toUpperCase();
  }

  /**
   * The value as a number of this base.
   * @throws OverflowError It is outside the range.
   */
  convert(value: El531thNumber): El531thNumber {
    return this.#checkRange(NumberBase.cut(value));
  }

  /** Changes the sign of a number that is being typed. The digits stay if there is no such number, and with 0. */
  negateDigits(digits: string): string {
    try {
      return this.format(this.convert(this.read(digits).negate()));
    } catch (error) {
      if (error instanceof OverflowError) {
        return digits;
      }

      throw error;
    }
  }

  /**
   * NEG: only the range looks at the whole number, the value keeps its places.
   * @throws OverflowError The value or the result is outside the range.
   */
  negate(value: El531thNumber): El531thNumber {
    this.convert(value);
    this.convert(value.negate());
    return value.negate();
  }

  /**
   * NOT: all bits of the two's complement change, so it is −x − 1.
   * @throws OverflowError The value or the result is outside the range.
   */
  not(value: El531thNumber): El531thNumber {
    return this.#checkRange(~this.#toBits(value));
  }

  /**
   * AND, OR, XOR, or XNOR of the bits of the two's complement.
   * @throws OverflowError A value or the result is outside the range.
   */
  combine(operation: SymbolKind, left: El531thNumber, right: El531thNumber): El531thNumber {
    const [x, y] = [this.#toBits(left), this.#toBits(right)];
    switch (operation) {
      case 'And':
        return this.#checkRange(x & y);
      case 'Or':
        return this.#checkRange(x | y);
      case 'Xor':
        return this.#checkRange(x ^ y);
      case 'Xnor':
        return this.#checkRange(~(x ^ y));
      default:
        throw new Error(`${operation} is not a logical operation.`);
    }
  }

  #toBits(value: El531thNumber): bigint {
    return NumberBase.cut(this.convert(value));
  }

  #checkRange(value: bigint): El531thNumber {
    if (value < this.smallest || value > this.largest) {
      throw new OverflowError();
    }

    return El531thNumber.create(value, 0);
  }
}
