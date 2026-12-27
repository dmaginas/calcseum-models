/**
 * Calculations on the nibbles of the registers, without `bigint`. All registers are in one array, 16 nibbles each,
 * nibble 0 the lowest; a register is named by the index of its nibble 0. A field is `count` nibbles from `low` up.
 * The functions change only the target, and only in the field, as hp48gx-processor.md, section Fields, says.
 */

/**
 * Adds y to x in each nibble of the field, the lowest first, and writes the result to the target. Returns the carry out
 * of the field. The rule for each digit is that of the section Decimal mode; in DEC the digits A to F give the results
 * of our own rule, because no source describes them.
 */
export function add(
  nibbles: Uint8Array, target: number, x: number, y: number, low: number, count: number, carry: boolean, isDecimal: boolean,
): boolean {
  let c = carry ? 1 : 0;
  const end = low + count;
  for (let i = low; i < end; i++) {
    const sum = (nibbles[x + i] as number) + (nibbles[y + i] as number) + c;
    if (isDecimal) {
      c = sum > 9 ? 1 : 0;
      nibbles[target + i] = c === 1 ? (sum - 10) & 0xf : sum;
    } else {
      c = sum >> 4;
      nibbles[target + i] = sum & 0xf;
    }
  }

  return c === 1;
}

/** Subtracts y from x in the same way. The carry means a borrow. */
export function subtract(
  nibbles: Uint8Array, target: number, x: number, y: number, low: number, count: number, borrow: boolean, isDecimal: boolean,
): boolean {
  let b = borrow ? 1 : 0;
  const end = low + count;
  for (let i = low; i < end; i++) {
    const difference = (nibbles[x + i] as number) - (nibbles[y + i] as number) - b;
    b = difference < 0 ? 1 : 0;
    nibbles[target + i] = isDecimal && b === 1 ? (difference + 10) & 0xf : difference & 0xf;
  }

  return b === 1;
}

/** Copies the field of the source into the target. */
export function copy(nibbles: Uint8Array, target: number, source: number, low: number, count: number): void {
  nibbles.copyWithin(target + low, source + low, source + low + count);
}

/** Exchanges the fields of two registers. */
export function exchange(nibbles: Uint8Array, first: number, second: number, low: number, count: number): void {
  const end = low + count;
  for (let i = low; i < end; i++) {
    const nibble = nibbles[first + i] as number;
    nibbles[first + i] = nibbles[second + i] as number;
    nibbles[second + i] = nibble;
  }
}

export function clear(nibbles: Uint8Array, target: number, low: number, count: number): void {
  nibbles.fill(0, target + low, target + low + count);
}

/** AND, or OR, of the target with the source. */
export function combine(nibbles: Uint8Array, target: number, source: number, low: number, count: number, isOr: boolean): void {
  const end = low + count;
  for (let i = low; i < end; i++) {
    const x = nibbles[target + i] as number;
    const y = nibbles[source + i] as number;
    nibbles[target + i] = isOr ? x | y : x & y;
  }
}

/** Compares the fields without a sign: negative if x is smaller, 0 if they are equal, positive if x is larger. */
export function compare(nibbles: Uint8Array, x: number, y: number, low: number, count: number): number {
  for (let i = low + count - 1; i >= low; i--) {
    const difference = (nibbles[x + i] as number) - (nibbles[y + i] as number);
    if (difference !== 0) {
      return difference;
    }
  }

  return 0;
}

/** One nibble left in the field; a 0 comes in below. */
export function shiftNibbleLeft(nibbles: Uint8Array, target: number, low: number, count: number): void {
  nibbles.copyWithin(target + low + 1, target + low, target + low + count - 1);
  nibbles[target + low] = 0;
}

/** One nibble right in the field; a 0 comes in above. Returns whether the lost nibble was not 0. */
export function shiftNibbleRight(nibbles: Uint8Array, target: number, low: number, count: number): boolean {
  const lost = nibbles[target + low] !== 0;
  nibbles.copyWithin(target + low, target + low + 1, target + low + count);
  nibbles[target + low + count - 1] = 0;
  return lost;
}

/** One bit right in the field; a 0 comes in at the top. Returns whether the lost bit was 1. */
export function shiftBitRight(nibbles: Uint8Array, target: number, low: number, count: number): boolean {
  const lost = ((nibbles[target + low] as number) & 1) !== 0;
  const top = low + count - 1;
  for (let i = low; i < top; i++) {
    nibbles[target + i] = ((nibbles[target + i] as number) >> 1) | (((nibbles[target + i + 1] as number) & 1) << 3);
  }

  nibbles[target + top] = (nibbles[target + top] as number) >> 1;
  return lost;
}

/** The whole register one nibble left; nibble 15 goes to 0. */
export function rotateLeft(nibbles: Uint8Array, target: number): void {
  const top = nibbles[target + 15] as number;
  nibbles.copyWithin(target + 1, target, target + 15);
  nibbles[target] = top;
}

/** The whole register one nibble right; nibble 0 goes to 15. Returns whether it was not 0. */
export function rotateRight(nibbles: Uint8Array, target: number): boolean {
  const bottom = nibbles[target] as number;
  nibbles.copyWithin(target, target + 1, target + 16);
  nibbles[target + 15] = bottom;
  return bottom !== 0;
}
