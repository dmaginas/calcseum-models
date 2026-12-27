import { El531thNumber } from './el531th-number';
import { fractionPlaces } from './el531th-value';
import { digitCharacters, toCharacter } from './number-base';
import { join, joinFraction, joinTime, type NumberText } from './number-format';
import { maxTimeDigits } from './sexagesimal';
import { Symbol } from './symbol';

const maxDigits = 10;
const maxExponentDigits = 2;
const maxTimeParts = 3;

const count = (text: string, character: string): number => text.split(character).length - 1;

/**
 * A number that the user is typing. It stands only in the lower line until the next operation.
 *
 * `mantissa` has the digits and the decimal point as typed; it is empty after +/− alone. A fraction of whole numbers
 * contains `r`, a time `°` after its degrees and minutes. In a number base, `A` to `F` are digits too.
 * `exponentDigits` is null before Exp, then up to two digits.
 */
export class NumberEntry {
  readonly isNegative: boolean;
  readonly mantissa: string;
  readonly exponentDigits: string | null;
  readonly isExponentNegative: boolean;

  constructor(isNegative = false, mantissa = '', exponentDigits: string | null = null, isExponentNegative = false) {
    this.isNegative = isNegative;
    this.mantissa = mantissa;
    this.exponentDigits = exponentDigits;
    this.isExponentNegative = isExponentNegative;
  }

  private with(changes: Partial<Pick<NumberEntry, 'isNegative' | 'mantissa' | 'exponentDigits' | 'isExponentNegative'>>) {
    const next = { ...this.fields, ...changes };
    return new NumberEntry(next.isNegative, next.mantissa, next.exponentDigits, next.isExponentNegative);
  }

  private get fields() {
    const { isNegative, mantissa, exponentDigits, isExponentNegative } = this;
    return { isNegative, mantissa, exponentDigits, isExponentNegative };
  }

  /** The number with other digits, as NEG in a base changes them. */
  withMantissa(mantissa: string): NumberEntry {
    return this.with({ mantissa });
  }

  equals(other: NumberEntry): boolean {
    return this.isNegative === other.isNegative && this.mantissa === other.mantissa
      && this.exponentDigits === other.exponentDigits && this.isExponentNegative === other.isExponentNegative;
  }

  /** The exponent has two digits in both lines. */
  private get exponent(): string {
    return (this.exponentDigits ?? '').padStart(maxExponentDigits, '0');
  }

  private get isFraction(): boolean {
    return this.mantissa.includes('r');
  }

  private get isTime(): boolean {
    return this.mantissa.includes('°');
  }

  /** The part of a fraction or a time that is being typed. */
  private get lastPart(): string {
    return this.mantissa.slice(Math.max(this.mantissa.lastIndexOf('r'), this.mantissa.lastIndexOf('°')) + 1);
  }

  private get digitCount(): number {
    return [...this.mantissa].filter((character) => digitCharacters.includes(character)).length;
  }

  /** False if there is no room for a digit. */
  private get takesDigit(): boolean {
    return this.isTime ? this.digitCount < maxTimeDigits
      : this.isFraction ? this.mantissa.length < fractionPlaces
      : this.digitCount < maxDigits;
  }

  get text(): NumberText {
    if (this.isFraction) {
      return { number: joinFraction(this.isNegative, this.mantissa), exponent: '' };
    }

    if (this.isTime) {
      return { number: joinTime(this.isNegative, this.mantissa.split('°')), exponent: '' };
    }

    const parts = this.mantissa.split('.');
    return {
      number: join(this.isNegative, parts[0]!.length > 0 ? parts[0]! : '0', parts[1] ?? ''),
      exponent: this.exponentDigits === null ? '' : (this.isExponentNegative ? '-' : '') + this.exponent,
    };
  }

  get symbols(): Symbol[] {
    // In the equation, each part of a time has its °, but not minutes with a decimal point: there it is not valid.
    const parts = this.mantissa.split('°');
    const isOpen = this.isTime && this.lastPart.length > 0 && (parts.length === maxTimeParts || !this.lastPart.includes('.'));
    const mantissa = toSymbols((this.isNegative ? '-' : '') + this.mantissa + (isOpen ? '°' : ''));
    return this.exponentDigits === null
      ? mantissa
      : [...mantissa, new Symbol('Exponent'), ...toSymbols((this.isExponentNegative ? '-' : '') + this.exponent)];
  }

  /** A decimal number with all its digits, as if it was typed. */
  static fromNumber(number: El531thNumber): NumberEntry {
    const lastPlace = maxDigits - 1;
    let digits = number.mantissa.toString().replace(/0+$/, '');
    if (number.isZero) {
      return new NumberEntry(false, '0');
    }

    const [point, exponent] = number.exponent > lastPlace || number.exponent < -lastPlace
      ? [1, String(Math.abs(number.exponent)).padStart(2, '0')]
      : [Math.max(number.exponent, 0) + 1, null];
    if (exponent === null && number.exponent < 0) {
      digits = '0'.repeat(-number.exponent) + digits;
    }

    digits = digits.padEnd(point, '0');
    return new NumberEntry(
      number.isNegative, digits.length > point ? `${digits.slice(0, point)}.${digits.slice(point)}` : digits, exponent,
      exponent !== null && number.exponent < 0);
  }

  /** In the exponent, a third digit pushes the first one out. */
  appendDigit(digit: number): NumberEntry {
    if (this.exponentDigits !== null) {
      const digits = this.exponentDigits + digit;
      return this.with({ exponentDigits: digits.slice(Math.max(digits.length - maxExponentDigits, 0)) });
    }

    if (this.lastPart === '0') {
      return this.with({ mantissa: this.mantissa.slice(0, -1) + toCharacter(digit) });
    }

    return this.takesDigit ? this.with({ mantissa: this.mantissa + toCharacter(digit) }) : this;
  }

  appendPoint(): NumberEntry {
    if (this.exponentDigits !== null || this.mantissa.includes('.') || (this.lastPart.length === 0 && !this.takesDigit)) {
      return this;
    }

    return this.with({ mantissa: this.mantissa + (this.lastPart.length > 0 ? '.' : '0.') });
  }

  /**
   * ab/c continues a whole number or a fraction. Null for a number that stands in the equation then: one with a decimal
   * point or an exponent, or a time.
   */
  appendFractionSign(): NumberEntry | null {
    if (this.exponentDigits !== null || this.isTime || this.mantissa.includes('.')) {
      return null;
    }

    const isPossible = this.lastPart.length > 0 && this.mantissa.length < fractionPlaces && count(this.mantissa, 'r') < 2;
    return isPossible ? this.with({ mantissa: this.mantissa + 'r' }) : this;
  }

  /** D°M'S ends the degrees or the minutes. */
  appendSexagesimalSign(): NumberEntry {
    const isPossible = this.exponentDigits === null && !this.isFraction && !this.mantissa.includes('.')
      && this.lastPart.length > 0 && this.digitCount <= maxTimeDigits && count(this.mantissa, '°') < maxTimeParts - 1;
    return isPossible ? this.with({ mantissa: this.mantissa + '°' }) : this;
  }

  /** The last part of a fraction and what stands before it, with its `r`. Null without a fraction. */
  splitFraction(): [before: NumberEntry, last: NumberEntry] | null {
    return this.isFraction
      ? [
        this.with({ mantissa: this.mantissa.slice(0, this.mantissa.length - this.lastPart.length) }),
        new NumberEntry(false, this.lastPart),
      ]
      : null;
  }

  /** A time takes no exponent. */
  startExponent(): NumberEntry {
    return this.exponentDigits !== null || this.isTime
      ? this
      : this.with({ mantissa: this.mantissa.length > 0 ? this.mantissa : '1', exponentDigits: '' });
  }

  /** Null if nothing is left. */
  changeSign(): NumberEntry | null {
    if (this.exponentDigits !== null) {
      return this.with({ isExponentNegative: !this.isExponentNegative });
    }

    return this.with({ isNegative: !this.isNegative }).orNull();
  }

  /** Deletes the last character. Null if nothing is left. */
  deleteLast(): NumberEntry | null {
    const deleted = this.exponentDigits !== null && this.exponentDigits.length > 0
      ? this.with({ exponentDigits: this.exponentDigits.slice(0, -1) })
      : this.isExponentNegative ? this.with({ isExponentNegative: false })
      : this.exponentDigits !== null ? this.with({ exponentDigits: null })
      : this.mantissa.length > 0 ? this.with({ mantissa: this.mantissa.slice(0, -1) })
      : this.with({ isNegative: false });
    return deleted.orNull();
  }

  private orNull(): NumberEntry | null {
    return this.isNegative || this.mantissa.length > 0 ? this : null;
  }
}

function toSymbols(text: string): Symbol[] {
  return [...text].map((character) => {
    switch (character) {
      case '-':
        return new Symbol('Sign');
      case '.':
        return new Symbol('Point');
      case 'r':
        return new Symbol('Fraction');
      case '°':
        return new Symbol('Sexagesimal');
      default:
        return new Symbol('Digit', { digit: digitCharacters.indexOf(character) });
    }
  });
}
