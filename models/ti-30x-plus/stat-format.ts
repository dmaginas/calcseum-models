import { NumberFormat } from './number-format';
import { Rational } from './rational';
import type { StatValue } from './statistics';
import { Ti30xNumber } from './ti30x-number';
import { Ti30xResult } from './ti30x-result';

/**
 * A value of StatVars as its line shows it (section Digits of the values in StatVars; own choice Shown values): S and σ
 * as a result, every other value with its 13 digits, cut off at the end of the line and not rounded.
 */

/**
 * @param places The places of the line behind the equals sign.
 * @returns The characters as the dot font has them, with `⁻` and `ᴇ`.
 */
export function of(value: StatValue, format: NumberFormat, places: number): string {
  const number = value.number;
  if (number === null) {
    return 'Error';
  }

  // Digits before the point are never cut, and a value is not shown as 0 if it is none: then it takes an exponent.
  const isWhole = format.equals(NumberFormat.default) && !value.isDeviation;
  const text = cut(isWhole ? allDigits(number) : format.format(number), places)
    ?? cut(isWhole ? withExponent(number) : format.with({ notation: 'Scientific' }).format(number), places);
  if (text === null) {
    throw new Error('One digit and an exponent always fit.');
  }

  return text.replaceAll('-', '⁻').replaceAll('E', 'ᴇ');
}

/** All 13 digits, with an exponent where a result has one (own choice); SUM LIST shows them too. */
export const allDigits = (number: Rational): string =>
  (Ti30xResult.formatDecimal(number).includes('E')
    ? withExponent(number)
    : Ti30xResult.formatFixed(Ti30xNumber.fromRational(number)));

export function withExponent(number: Rational): string {
  const exponent = Ti30xNumber.fromRational(number).firstExponent;
  const mantissa = Ti30xNumber.fromRational(number.divide(Rational.powerOfTen(exponent)));
  return `${Ti30xResult.formatFixed(mantissa)}E${exponent}`;
}

/**
 * Cuts digits after the point, before the exponent if there is one.
 * @returns Null if a digit before the point would go, or if only zeros would stay of another number.
 */
function cut(text: string, places: number): string | null {
  if (text.length <= places) {
    return text;
  }

  const start = text.indexOf('E');
  const end = start >= 0 ? start : text.length;
  const digits = text.slice(0, end);
  const exponent = text.slice(end);
  const point = digits.indexOf('.');
  const room = places - exponent.length;
  if (room < (point < 0 ? digits.length : point)) {
    return null;
  }

  const kept = digits.slice(0, room).replace(/\.+$/, '');
  return /[1-9]/.test(digits) && !/[1-9]/.test(kept) ? null : kept + exponent;
}
