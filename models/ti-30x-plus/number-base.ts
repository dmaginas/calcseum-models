import { Ti30xException } from './ti30x-error';

/**
 * Reads and writes whole numbers in HEX, BIN, and OCT, with the range of each base and the two's complement of negative
 * numbers (p. 53, 54; Own choices of story 24: Range). Typed numbers, results, and RECALL VAR all come here.
 */

/** The number base of the MODE menu (p. 4, 5). */
export type NumberBase = 'Decimal' | 'Hexadecimal' | 'Binary' | 'Octal';

/** A number in a base has at most so many digits; zeros before it do not count. */
const mostDigits = 10;

const allDigits = '0123456789ABCDEF';

interface Measures {
  readonly radix: number;
  readonly modulus: bigint;
  readonly smallest: bigint;
  readonly largest: bigint;
}

/** The range of HEX is that of the 10 digits of DEC, so it is narrower than its own 10 digits. */
const measures: Partial<Record<NumberBase, Measures>> = {
  Hexadecimal: { radix: 16, modulus: 1n << 40n, smallest: -9_999_999_999n, largest: 9_999_999_999n },
  Octal: { radix: 8, modulus: 1n << 30n, smallest: -(1n << 29n), largest: (1n << 29n) - 1n },
  Binary: { radix: 2, modulus: 1n << 10n, smallest: -(1n << 9n), largest: (1n << 9n) - 1n },
};

function measuresOf(base: NumberBase): Measures {
  const found = measures[base];
  if (found === undefined) {
    throw new RangeError(`${base} has no range`);
  }

  return found;
}

/**
 * The number lies within the range of the base.
 * @param base HEX, BIN, or OCT.
 */
export function holds(base: NumberBase, number: bigint): boolean {
  const { smallest, largest } = measuresOf(base);
  return number >= smallest && number <= largest;
}

/**
 * Checks that the base has all of the typed digits, whatever number they give.
 * @param base HEX, BIN, or OCT.
 * @throws Ti30xException Syntax.
 */
export function checkDigits(base: NumberBase, digits: string): void {
  const { radix } = measuresOf(base);
  if ([...digits].some((digit) => allDigits.indexOf(digit) >= radix)) {
    throw new Ti30xException('Syntax');
  }
}

/**
 * The value of typed digits; those above the largest number stand for a negative one.
 * @param base HEX, BIN, or OCT.
 * @param digits 0 to 9 and A to F.
 * @throws Ti30xException Syntax for a digit that the base does not have, or Overflow.
 */
export function read(base: NumberBase, digits: string): bigint {
  checkDigits(base, digits);
  const { radix, modulus, largest } = measuresOf(base);
  const significant = digits.replace(/^0+/, '');
  if (significant.length > mostDigits) {
    throw new Ti30xException('Overflow');
  }

  const typed = [...significant].reduce(
    (value, digit) => (value * BigInt(radix)) + BigInt(allDigits.indexOf(digit)), 0n);
  const number = typed > largest ? typed - modulus : typed;
  if (!holds(base, number)) {
    throw new Ti30xException('Overflow');
  }

  return number;
}

/**
 * The digits of a whole number, those of a negative one as its two's complement.
 * @param base HEX, BIN, or OCT.
 * @throws Ti30xException Overflow.
 */
export function write(base: NumberBase, number: bigint): string {
  if (!holds(base, number)) {
    throw new Ti30xException('Overflow');
  }

  const { radix, modulus } = measuresOf(base);
  return (number < 0n ? number + modulus : number).toString(radix).toUpperCase();
}
