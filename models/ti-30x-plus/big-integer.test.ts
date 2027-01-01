import { expect, test } from 'vitest';
import { bitLength, commonDecimalDivisor, countDigits, greatestCommonDivisor } from './big-integer';

/** What `BigInteger` of .NET has; the expected values are those of plain, slow calculations. */

const edges = [1, 10, 52, 53, 54, 63, 64, 300, 1022, 1023, 1024, 1025, 3000].flatMap((bits) => {
  const power = 1n << BigInt(bits);
  return [power - 1n, power, power + 1n, -power];
}).concat([0n, 9n, 10n, ...[15, 16, 17, 100, 400, 1200].flatMap((digits) => [10n ** BigInt(digits) - 1n, 10n ** BigInt(digits)])]);

test('the digits are counted', () => {
  for (const value of edges) {
    const size = value < 0n ? -value : value;
    expect(countDigits(value), `${value}`).toBe(size.toString().length);
    expect(bitLength(value), `${value}`).toBe(size === 0n ? 0 : size.toString(2).length);
  }
});

const euclid = (a: bigint, b: bigint): bigint => (b === 0n ? (a < 0n ? -a : a) : euclid(b, a % b));

test('the greatest common divisor is that of Euclid', () => {
  let seed = 7n;
  const next = (digits: number): bigint => {
    let value = 0n;
    while (value < 10n ** BigInt(digits)) {
      seed = (seed * 6364136223846793005n + 1442695040888963407n) % (1n << 64n);
      value = (value << 64n) + seed;
    }

    return value % (10n ** BigInt(digits));
  };
  for (let i = 0; i < 2000; i++) {
    const common = next(i % 40);
    const [a, b] = [next(1 + (i % 90)) * common, next(1 + (i * 7 % 90)) * common];
    expect(greatestCommonDivisor(a, -b)).toBe(euclid(a, b));
    const decimal = (2n ** BigInt(i % 130)) * (5n ** BigInt(i * 11 % 70));
    const number = (next(30) + 1n) * (i % 2 === 0 ? 1n : 10n ** BigInt(i % 50));
    expect(commonDecimalDivisor(-number, decimal)).toBe(euclid(number, decimal));
  }

  expect(greatestCommonDivisor(0n, 5n)).toBe(5n);
  expect(greatestCommonDivisor(0n, 0n)).toBe(0n);
});
