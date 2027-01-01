/** What `BigInteger` of .NET has and `bigint` lacks. Division and remainder of `bigint` cut toward 0, as in C#. */

const largestSafe = BigInt(Number.MAX_SAFE_INTEGER);

export const abs = (value: bigint): bigint => (value < 0n ? -value : value);

export const signOf = (value: bigint): number => (value > 0n ? 1 : value < 0n ? -1 : 0);

const float = new Float64Array(1);
const floatBits = new BigUint64Array(float.buffer);
const mantissaBits = 52n;
const exponentBias = 1022;
const infiniteExponent = 2047;

/** The number of binary digits without the sign; 0 for 0. */
export function bitLength(value: bigint): number {
  const size = abs(value);
  if (size === 0n) {
    return 0;
  }

  // The exponent of a `number` has them at once. Only a number of many ones is rounded up to the next power of two.
  float[0] = Number(size);
  const bits = floatBits[0]!;
  const exponent = Number(bits >> mantissaBits);
  if (exponent === infiniteExponent) {
    const digits = size.toString(16);
    return ((digits.length - 1) * 4) + 32 - Math.clz32(parseInt(digits[0]!, 16));
  }

  const length = exponent - exponentBias;
  const isPower = BigInt.asUintN(Number(mantissaBits), bits) === 0n;
  return isPower && size >> BigInt(length - 1) === 0n ? length - 1 : length;
}

/** The number of decimal digits; 1 for 0. */
export function countDigits(value: bigint): number {
  const size = abs(value);
  if (size <= largestSafe) {
    const small = Number(size);
    let digits = 1;
    for (let next = 10; small >= next; next *= 10) {
      digits++;
    }

    return digits;
  }

  const fewest = Math.floor((bitLength(size) - 1) * Math.LOG10E * Math.LN2) + 1;
  return size >= powerOfTen(fewest) ? fewest + 1 : fewest;
}

const powersOfTen: bigint[] = [1n];

/** 10 to a power of 0 or more; the powers in use are kept. */
export function powerOfTen(exponent: number): bigint {
  if (exponent > 1000) {
    return 10n ** BigInt(exponent);
  }

  for (let next = powersOfTen.length; next <= exponent; next++) {
    powersOfTen.push(powersOfTen[next - 1]! * 10n);
  }

  return powersOfTen[exponent]!;
}

/** Factors of powers of ten, the large ones first. */
const decimalFactors = [5n ** 24n, 2n ** 48n, 5n ** 6n, 2n ** 12n, 5n, 2n ** 3n, 2n];

/** The greatest common divisor of any number other than 0 and a divisor of a power of ten; much faster than the general one. */
export function commonDecimalDivisor(number: bigint, decimal: bigint): bigint {
  let common = 1n;
  for (const factor of decimalFactors) {
    while (number % factor === 0n && decimal % factor === 0n) {
      number /= factor;
      decimal /= factor;
      common *= factor;
    }
  }

  return common;
}

/** The leading bits that fit into a `number` in the steps of `greatestCommonDivisor`. */
const leadingBits = 50;

/** The greatest common divisor, 0 or more. */
export function greatestCommonDivisor(left: bigint, right: bigint): bigint {
  let a = abs(left);
  let b = abs(right);
  if (a < b) {
    [a, b] = [b, a];
  }

  // The algorithm of Lehmer: the steps of Euclid are made with the leading bits, and then on the whole numbers at once.
  while (b > largestSafe) {
    const shift = BigInt(bitLength(a) - leadingBits);
    let x = Number(a >> (shift > 0n ? shift : 0n));
    let y = Number(b >> (shift > 0n ? shift : 0n));
    let [aa, ab, ba, bb] = [1, 0, 0, 1];
    while (y + ba !== 0 && y + bb !== 0) {
      const quotient = Math.floor((x + aa) / (y + ba));
      if (quotient !== Math.floor((x + ab) / (y + bb))) {
        break;
      }

      [aa, ba] = [ba, aa - (quotient * ba)];
      [ab, bb] = [bb, ab - (quotient * bb)];
      [x, y] = [y, x - (quotient * y)];
    }

    if (ab === 0) {
      [a, b] = [b, a % b];
    } else {
      [a, b] = [(BigInt(aa) * a) + (BigInt(ab) * b), (BigInt(ba) * a) + (BigInt(bb) * b)];
    }
  }

  if (b === 0n) {
    return a;
  }

  let small = Number(b);
  let rest = Number(a % b);
  while (rest !== 0) {
    [small, rest] = [rest, small % rest];
  }

  return BigInt(small);
}
