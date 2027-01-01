import { Texts } from './items';
import type { NumberFormat } from './number-format';
import { Rational } from './rational';
import * as Screens from './screens';
import { Ti30xNumber } from './ti30x-number';
import { Ti30xResult } from './ti30x-result';

/**
 * The value of a cell of the data editor in seven characters and the point (p. 41; own choice of story 3, Shown value
 * of a cell). It always starts from the 13 digits of the value, so that nothing is rounded twice.
 */

/** The characters of a cell; the point does not count, the signs and E do. */
export const characters = 7;

/** A decimal number below it takes an exponent if it does not fit. */
const smallestFixed = Rational.powerOfTen(-3);

/** @returns The characters as the dot font has them, with `⁻` and `ᴇ`. */
export function of(result: Ti30xResult, format: NumberFormat): string {
  if (!result.isExact) {
    return formatNumber(result.answer.number, format).replaceAll('-', '⁻').replaceAll('E', 'ᴇ');
  }

  const text = Screens.oneLine(result.shown, Texts.fractionSlash);
  return text.length > characters ? `${text.slice(0, characters - 1)}▸` : text;
}

function formatNumber(number: Rational, format: NumberFormat): string {
  const text = format.format(number);
  if (text.replaceAll('.', '').length <= characters) {
    return text;
  }

  const isFixed = format.notation === 'Normal' && (number.isZero || number.abs().isAtLeast(smallestFixed));
  const short = (isFixed ? withoutExponent(number, format.decimals) : null)
    ?? (format.notation === 'Engineering' ? withExponent(number, format.decimals, 3) : null)
    ?? withExponent(number, format.decimals, 1);
  if (short === null) {
    throw new Error('One digit and an exponent always fit.');
  }

  return short;
}

/** @returns Null if the digits before the point do not fit. */
function withoutExponent(number: Rational, decimals: number | null): string | null {
  const room = characters - (number.sign < 0 ? 1 : 0);
  for (let before = Math.max(magnitudeOf(number), 0) + 1; before <= room; before++) {
    const places = Math.min(room - before, decimals ?? Infinity);
    const rounded = Ti30xNumber.roundToPlaces(number, places);
    if (rounded.firstExponent < before) {
      return write(rounded, decimals === null ? 0 : places);
    }

    // Rounding gave a further digit before the point.
  }

  return null;
}

/**
 * @param step The exponent is a multiple of it, and up to so many digits stand before the point.
 * @returns Null if the digits before the point do not fit.
 */
function withExponent(number: Rational, decimals: number | null, step: number): string | null {
  for (let magnitude = magnitudeOf(number); ; magnitude++) {
    const before = (((magnitude % step) + step) % step) + 1;
    const exponent = magnitude - before + 1;
    const end = `E${exponent}`;
    const room = characters - (number.sign < 0 ? 1 : 0) - end.length;
    if (before > room) {
      return null;
    }

    const places = Math.min(room - before, decimals ?? Infinity);
    const mantissa = number.divide(Rational.powerOfTen(exponent));
    const rounded = Ti30xNumber.roundToPlaces(mantissa, places);
    if (rounded.firstExponent < before) {
      // Zeros at the end stay with FIX, and where digits were cut off (p. 41).
      const isCut = !rounded.toRational().equals(mantissa);
      return write(rounded, decimals !== null || isCut ? places : 0) + end;
    }

    // Rounding gave 10, 100, or 1000.
  }
}

const magnitudeOf = (number: Rational): number => (number.isZero ? 0 : number.magnitude());

/** The digits, filled with zeros up to this number of decimals. */
function write(number: Ti30xNumber, places: number): string {
  const text = Ti30xResult.formatFixed(number);
  if (places === 0) {
    return text;
  }

  const point = text.indexOf('.');
  return point < 0 ? `${text}.${'0'.repeat(places)}` : text.padEnd(point + 1 + places, '0');
}
