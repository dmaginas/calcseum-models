/** The positions of the display. */
export const positions = 8;

/** With an error, the first position shows `E`. */
const errorPositions = positions - 1;

/** With an error, the display shows the result divided by 100 000 000. */
const errorPlaces = 8;

/**
 * A number that fits the display: a whole count of units and its decimal places. The zero before the point is one of the
 * digits, and a minus sign takes the place of one.
 */
export interface Mg880Number {
  readonly units: bigint;
  readonly places: number;
}

/** A number that is ready for the display. */
export interface Result {
  readonly number: Mg880Number;
  readonly isError: boolean;
}

export const zero: Mg880Number = { units: 0n, places: 0 };

export function isZero({ units }: Mg880Number): boolean {
  return units === 0n;
}

/** The digits and the sign, always with a point: `5.` or `-0.05`. */
export function format({ units, places }: Mg880Number): string {
  const digits = abs(units).toString().padStart(places + 1, '0');
  const wholeDigits = digits.length - places;
  return `${units < 0n ? '-' : ''}${digits.slice(0, wholeDigits)}.${digits.slice(wholeDigits)}`;
}

export function negate({ units, places }: Mg880Number): Mg880Number {
  return { units: -units, places };
}

/** Without the zeros at the end of the decimals. */
export function trim({ units, places }: Mg880Number): Mg880Number {
  while (places > 0 && units % 10n === 0n) {
    units /= 10n;
    places--;
  }

  return { units, places };
}

export function add(left: Mg880Number, right: Mg880Number): Result {
  return cut(
    left.units * powerOfTen(right.places) + right.units * powerOfTen(left.places),
    powerOfTen(left.places + right.places),
  );
}

export function multiply(left: Mg880Number, right: Mg880Number): Result {
  return cut(left.units * right.units, powerOfTen(left.places + right.places));
}

export function divide(left: Mg880Number, right: Mg880Number): Result {
  return cut(left.units * powerOfTen(right.places), right.units * powerOfTen(left.places));
}

/** `a × b %`: a × b ÷ 100. */
export function takePercent(number: Mg880Number, percentage: Mg880Number): Result {
  return cut(number.units * percentage.units, powerOfTen(number.places + percentage.places + 2));
}

/** `a ÷ b %`: a ÷ b × 100. */
export function divideToPercent(left: Mg880Number, right: Mg880Number): Result {
  return cut(left.units * powerOfTen(right.places + 2), right.units * powerOfTen(left.places));
}

/** `a + b %`: a ÷ (1 − b ÷ 100), the price of which b % are the profit. */
export function markUp(number: Mg880Number, percentage: Mg880Number): Result {
  const whole = powerOfTen(percentage.places + 2);
  return cut(number.units * whole, (whole - percentage.units) * powerOfTen(number.places));
}

/** `a − b %`: (a − b) ÷ b × 100, the change from b to a. */
export function findChange(number: Mg880Number, before: Mg880Number): Result {
  const beforeUnits = before.units * powerOfTen(number.places);
  return cut((number.units * powerOfTen(before.places) - beforeUnits) * 100n, beforeUnits);
}

/**
 * Cuts an exact fraction to the digits that fit, without rounding. A number that is too large, and a division by zero, are
 * an error.
 */
function cut(numerator: bigint, denominator: bigint): Result {
  if (denominator === 0n) {
    return { number: zero, isError: true };
  }

  const number = tryFit(numerator, denominator, positions);
  return number
    ? { number, isError: false }
    : { number: cutForError(numerator, denominator * powerOfTen(errorPlaces)), isError: true };
}

/** If the number still has too many integer digits, as after 99999999 × 99999999, the first ones stay. */
function cutForError(numerator: bigint, denominator: bigint): Mg880Number {
  let number: Mg880Number | undefined;
  while (!(number = tryFit(numerator, denominator, errorPositions))) {
    denominator *= 10n;
  }

  return number;
}

function tryFit(numerator: bigint, denominator: bigint, available: number): Mg880Number | undefined {
  const isNegative = numerator !== 0n && numerator < 0n !== denominator < 0n;
  const digits = isNegative ? available - 1 : available;
  const wholeDigits = abs(numerator / denominator).toString().length;
  if (wholeDigits > digits) {
    return undefined;
  }

  const places = digits - wholeDigits;
  return trim({ units: (numerator * powerOfTen(places)) / denominator, places });
}

function powerOfTen(exponent: number): bigint {
  return 10n ** BigInt(exponent);
}

function abs(value: bigint): bigint {
  return value < 0n ? -value : value;
}
