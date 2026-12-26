import { digits as mantissaDigits, El531thNumber, maxExponent, powerOfTen } from './el531th-number';
import { El531thValue } from './el531th-value';
import { Sexagesimal } from './sexagesimal';

/** The notations of the menu SET UP, in the order of their digits. */
export const notations = ['Fix', 'Sci', 'Eng', 'Norm1', 'Norm2'] as const;

export type Notation = (typeof notations)[number];

/** The lower line: up to 10 digits with a sign, a decimal point, and high strokes, and an exponent or "". */
export interface NumberText {
  readonly number: string;
  readonly exponent: string;
}

/** The same number as the upper line writes it: 1.5E05, 2r1r2, or 2°30°0°. */
export function equationTextOf({ number, exponent }: NumberText): string {
  const text = number.replaceAll("'", '').replaceAll('′', '°').replaceAll('"', '°').replace(/\.+$/, '');
  return exponent.length > 0 ? `${text}E${exponent}` : text;
}

const places = 10;

/**
 * Shows a number in a notation (el531th-behaviour.md, Digits of the result). `tab` is the number of places after the
 * decimal point with FIX, SCI, and ENG.
 */
export class NumberFormat {
  /** The setting after RESET. */
  static readonly default = new NumberFormat('Norm1', places - 1);

  readonly notation: Notation;
  readonly tab: number;

  constructor(notation: Notation, tab: number) {
    this.notation = notation;
    this.tab = tab;
  }

  format(value: El531thNumber): NumberText {
    switch (this.notation) {
      case 'Fix':
        return this.formatFixed(value);
      case 'Sci':
        return this.formatExponential(value, 1);
      case 'Eng':
        return this.formatExponential(value, 3);
      case 'Norm1':
        return formatNormal(value, 1 - places);
      case 'Norm2':
        return formatNormal(value, -2);
    }
  }

  /** A fraction and a time look the same in all notations. */
  formatValue(value: El531thValue): NumberText {
    switch (value.form) {
      case 'Decimal':
        return this.format(value.number);
      case 'Time':
        return { number: formatTime(value.number), exponent: '' };
      default:
        return { number: joinFraction(value.number.isNegative, value.fractionText), exponent: '' };
    }
  }

  /** The value that the display shows. A fraction is exact already. */
  modifyValue(value: El531thValue): El531thValue {
    if (value.form === 'Time') {
      const shown = Sexagesimal.fromNumber(value.number).number;
      return new El531thValue(value.number.isNegative ? shown.negate() : shown, value.form, value.exact);
    }

    return value.isFraction ? value : new El531thValue(this.modify(value.number));
  }

  /** The number that the display shows for a value. */
  modify(value: El531thNumber): El531thNumber {
    const { number, exponent } = this.format(value);
    const parts = number.replaceAll("'", '').replace(/^-+/, '').split('.');
    const shown = El531thNumber.create(
      BigInt(parts[0]! + parts[1]!), (exponent.length > 0 ? Number.parseInt(exponent, 10) : 0) - parts[1]!.length);
    return value.isNegative ? shown.negate() : shown;
  }

  private formatFixed(value: El531thNumber): NumberText {
    // Rounding can add a digit before the decimal point; then one place less fits behind it.
    for (let wholeDigits = Math.max(value.exponent + 1, 1); wholeDigits <= places; wholeDigits++) {
      const placesBehind = Math.min(this.tab, places - wholeDigits);
      const rounded = roundMantissa(value.mantissa, value.exponent + 1 + placesBehind);
      const digits = rounded.toString().padStart(placesBehind + 1, '0');
      if (digits.length <= wholeDigits + placesBehind) {
        const cut = digits.length - placesBehind;
        return { number: join(value.isNegative && rounded !== 0n, digits.slice(0, cut), digits.slice(cut)), exponent: '' };
      }
    }

    return this.formatExponential(value, 1);
  }

  /** The exponent is a multiple of `step`. */
  private formatExponential(value: El531thNumber, step: number): NumberText {
    if (value.isZero) {
      return { number: join(false, '0', '0'.repeat(this.tab)), exponent: formatExponent(0) };
    }

    const countWholeDigits = (power: number) => (((power % step) + step) % step) + 1;
    let wholeDigits = countWholeDigits(value.exponent);
    const [rounded, exponent] = round(value, wholeDigits + Math.min(this.tab, places - wholeDigits));
    let digits = rounded.toString();
    if (exponent !== value.exponent) {
      // Now it is a power of ten, so its places are zeros.
      wholeDigits = countWholeDigits(exponent);
      digits = '1'.padEnd(wholeDigits + Math.min(this.tab, places - wholeDigits), '0');
    }

    return {
      number: join(value.isNegative, digits.slice(0, wholeDigits), digits.slice(wholeDigits)),
      exponent: formatExponent(exponent - wholeDigits + 1),
    };
  }
}

/** Joins the parts of a number: the decimal point is always there, and high strokes set apart three digits. */
export function join(isNegative: boolean, whole: string, placesBehind: string): string {
  for (let i = whole.length - 3; i > 0; i -= 3) {
    whole = `${whole.slice(0, i)}'${whole.slice(i)}`;
  }

  return `${isNegative ? '-' : ''}${whole}.${placesBehind}`;
}

/** A fraction ends with a decimal point. `parts` are the numbers with `r` between them. */
export const joinFraction = (isNegative: boolean, parts: string): string => `${isNegative ? '-' : ''}${parts}.`;

/** Degrees, minutes, and seconds. The later ones can be missing or empty; then they have no mark. */
export const joinTime = (isNegative: boolean, parts: readonly string[]): string =>
  (isNegative ? '-' : '') + parts.slice(0, 3).map((part, i) => (part.length > 0 ? part + '°′"'[i] : '')).join('');

function formatTime(value: El531thNumber): string {
  const time = Sexagesimal.fromNumber(value);
  return joinTime(value.isNegative, [
    `${time.degrees}`, `${time.minutes}`, time.places.length > 0 ? `${time.seconds}.${time.places}` : `${time.seconds}`,
  ]);
}

/** NORM1 and NORM2: rounded to 10 digits, then cut to the places of the display. */
function formatNormal(value: El531thNumber, minExponent: number): NumberText {
  if (value.isZero) {
    return { number: join(false, '0', ''), exponent: '' };
  }

  const [rounded, exponent] = round(value, places);
  const digits = rounded.toString();
  if (exponent < minExponent || exponent >= places) {
    return {
      number: join(value.isNegative, digits.slice(0, 1), digits.slice(1).replace(/0+$/, '')),
      exponent: formatExponent(exponent),
    };
  }

  const [whole, placesBehind] = exponent >= 0
    ? [digits.slice(0, exponent + 1), digits.slice(exponent + 1)]
    : ['0', ('0'.repeat(-exponent - 1) + digits).slice(0, places - 1)];
  return { number: join(value.isNegative, whole, placesBehind.replace(/0+$/, '')), exponent: '' };
}

/**
 * Rounds a number other than zero to this many digits. The largest numbers are cut, because the display has no exponent
 * for 10^100.
 */
function round(value: El531thNumber, digits: number): [digits: bigint, exponent: number] {
  const rounded = roundMantissa(value.mantissa, digits);
  if (rounded < powerOfTenFrom(digits)) {
    return [rounded, value.exponent];
  }

  return value.exponent === maxExponent ? [rounded - 1n, value.exponent] : [rounded / 10n, value.exponent + 1];
}

/** The first digits of the mantissa, rounded; with a negative count, the number is too small to be seen. */
function roundMantissa(mantissa: bigint, digits: number): bigint {
  if (digits < 0) {
    return 0n;
  }

  const divisor = powerOfTenFrom(mantissaDigits - digits);
  return (mantissa + divisor / 2n) / divisor;
}

/** 10 to a power; 1 for a power below 0. */
const powerOfTenFrom = (exponent: number): bigint => powerOfTen(Math.max(exponent, 0));

const formatExponent = (exponent: number): string =>
  `${exponent < 0 ? '-' : ''}${String(Math.abs(exponent)).padStart(2, '0')}`;
