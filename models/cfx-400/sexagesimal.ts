import { requireSexagesimalRange } from './cfx400-functions';
import { Cfx400Number, innerDigits, powerOfTen } from './cfx400-number';

/** Degrees, minutes, and seconds (cfx400-behaviour.md, Own choices, Calculator). */

/** From here on, °′″ ← shows the decimal number unchanged (decided 2026-12-28). */
const degreeLimit = Cfx400Number.fromInteger(10_000n);

/**
 * °′″ →: degrees, minutes, and seconds as a decimal number. The minutes and seconds count in the direction of the degrees,
 * so −12 and 30 minutes is −12.5 (own choice).
 */
export function toDecimal(degrees: Cfx400Number, minutes: Cfx400Number, seconds: Cfx400Number): Cfx400Number {
  const exponent = Math.min(degrees.exponent, minutes.exponent, seconds.exponent);
  const parts = minutes.scale(exponent) * 60n + seconds.scale(exponent);
  const total = degrees.scale(exponent) * 3600n + (degrees.isNegative ? -parts : parts);
  return Cfx400Number.round(total, 3600n, exponent);
}

/**
 * °′″ ←: the text of the display, as `27°17′17`, with minutes and seconds of two digits each and the seconds cut to whole
 * seconds; undefined from 10 000° on, where the decimal number stays.
 * @throws ArithmeticError The size is 10^96 or more.
 */
export function formatSexagesimal(x: Cfx400Number): string | undefined {
  requireSexagesimalRange(x);
  const size = x.abs();
  if (size.compareTo(degreeLimit) >= 0) {
    return undefined;
  }

  // The digits below 10^-12 are cut; they are far below a second.
  const seconds = Number(size.toFixed(innerDigits) * 3600n / powerOfTen(innerDigits));
  const twoDigits = (value: number) => String(value % 60).padStart(2, '0');
  const text = `${Math.floor(seconds / 3600)}°${twoDigits(Math.floor(seconds / 60))}′${twoDigits(seconds)}`;
  return (x.isNegative ? '-' : '') + text;
}
