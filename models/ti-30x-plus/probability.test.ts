import { expect, test } from 'vitest';
import * as Arithmetic from './arithmetic';
import * as Probability from './probability';
import { RandomSequence } from './random-sequence';
import { Rational } from './rational';
import { checkOn } from './shared-cases';
import { expectError, expectSame, parse } from './test-values';
import { Ti30xCalculator } from './ti30x-calculator';
import type { Ti30xError } from './ti30x-error';
import { Value } from './value';

/**
 * The mathematics of story 15 (sections Probability, Random numbers, and Own choices of story 15). The numbers are own
 * calculations outside of the engine, unless they name a page.
 */

function calculate(name: string, args: string): Value {
  const [first, second] = args.split(' ').map(parse);
  switch (name) {
    case '!': return Probability.factorial(first!);
    case 'nCr': return Probability.combinations(first!, second!);
    case 'nPr': return Probability.permutations(first!, second!);
    default: return Probability.randomInteger(first!, second!, new RandomSequence(5));
  }
}

// REQ-09: exact values give exact results, and a decimal one makes the result decimal.
test.each([
  ['!', '0', '1'],
  ['!', '4', '24'],
  ['!', '4.', '24.'],
  ['!', '13', '6227020800'],
  ['nCr', '52 5', '2598960'],
  ['nCr', '52. 5', '2598960.'],
  ['nCr', '5 2.', '10.'],
  ['nCr', '52 47', '2598960'],
  ['nCr', '5 0', '1'],
  ['nCr', '0 0', '1'],
  ['nCr', '3 5', '0'],
  ['nCr', '3. 5', '0.'],
  ['nCr', '10000000000 9999999999', '10000000000'],
  ['nPr', '8 3', '336'],
  ['nPr', '8 0', '1'],
  ['nPr', '3 5', '0'],
  ['nPr', '8 3.', '336.'],
])('%s of %s is %s', (name, args, expected) => {
  expectSame(parse(expected), calculate(name, args));
});

test.each<[name: string, args: string, error: Ti30xError]>([
  ['!', '70', 'Domain'],
  ['!', '5/2', 'Domain'],
  ['!', '-3', 'Domain'],
  ['!', '1E99', 'Domain'],
  ['!', '√2', 'Domain'],
  ['!', 'π', 'Domain'],
  ['nCr', '5.5 2', 'Domain'],
  ['nCr', '-5 2', 'Domain'],
  ['nCr', '2 5/2', 'Domain'],
  ['nPr', '5 -1', 'Domain'],
  ['nCr', '337 168', 'Overflow'],
  ['nCr', '337 169', 'Overflow'],
  ['nCr', '1E99 5E98', 'Overflow'],
  ['nPr', '70 70', 'Overflow'],
  ['nPr', '1E99 1E98', 'Overflow'],
  ['randint', '1.5 3', 'Domain'],
  ['randint', '1 π', 'Domain'],
  ['randint', '5 3', 'Domain'],
])('%s of %s is the error %s', (name, args, error) => {
  expectError(error, () => calculate(name, args));
});

test("each number of Pascal's triangle is the sum of the two above it, and nPr is nCr × r!", () => {
  let above = [1n];
  for (let n = 1; n <= 69; n++) {
    const line = [1n, ...above.slice(1).map((right, i) => above[i]! + right), 1n];
    for (let r = 0; r <= n; r++) {
      const [all, chosen] = [Value.exact(Rational.fromInteger(n)), Value.exact(Rational.fromInteger(r))];
      const combinations = Probability.combinations(all, chosen);
      expect(combinations.number.numerator).toBe(line[r]);
      expectSame(
        Arithmetic.multiply(combinations, Probability.factorial(chosen)), Probability.permutations(all, chosen));
    }

    above = line;
  }
});

test('REQ-09, section Random numbers: the states after 5; the first one gives 0.000093165 (p. 43)', () => {
  const sequence = new RandomSequence(5);

  expect([sequence.next(), sequence.next(), sequence.next()]).toEqual([200_070, 1_563_150_291, 289_488_136]);
});

test('own choice, Start: a start counts modulo 2147483563, and 12345 stands in for 0', () => {
  const firstAfter = (start: bigint | number) => new RandomSequence(start).next();
  expect(firstAfter(2_147_483_568)).toBe(firstAfter(5));
  expect(firstAfter(0)).toBe(firstAfter(12_345));
  expect(firstAfter(2_147_483_563)).toBe(firstAfter(12_345));
  const large = firstAfter(10n ** 99n);
  expect(large >= 1 && large < RandomSequence.modulus).toBe(true);
  expect(() => new RandomSequence(-1)).toThrow(RangeError);

  const sequence = new RandomSequence(7);
  sequence.next();
  sequence.restart(5);
  expect(sequence.next()).toBe(200_070);
});

/** REQ-09: 10000 numbers from a further start. */
test('all numbers are between 0 and 1, and randint(1,6) gives each of 1 to 6 about as often', () => {
  const sequence = new RandomSequence(2026);
  for (let i = 0; i < 10_000; i++) {
    const { number, isDecimal } = Probability.random(sequence);
    if (!isDecimal || number.sign <= 0 || number.isAtLeast(Rational.one)) {
      expect.fail(`${number}`);
    }
  }

  const counts = new Map<number, number>();
  for (let i = 0; i < 10_000; i++) {
    const number = Number(Probability.randomInteger(parse('1'), parse('6'), sequence).number.numerator);
    counts.set(number, (counts.get(number) ?? 0) + 1);
  }

  expect([...counts.keys()].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  expect([...counts.values()].every((count) => count >= 1500 && count <= 1850)).toBe(true);
});

test('the bounds of randint: the smallest state gives A, the largest one B, and a decimal bound a decimal number', () => {
  // The start before a state s is s times the inverse of 40014.
  const inverse = inverseOf(40_014n, BigInt(RandomSequence.modulus));
  const [low, high] = [parse('-3'), parse('3')];
  expectSame(low, Probability.randomInteger(low, high, new RandomSequence(inverse)));
  expectSame(high, Probability.randomInteger(low, high, new RandomSequence(BigInt(RandomSequence.modulus) - inverse)));
  expectSame(parse('4.'), Probability.randomInteger(parse('4.'), parse('4'), new RandomSequence(5)));
});

/** The inverse modulo a prime number, the power with the exponent prime − 2. */
function inverseOf(value: bigint, prime: bigint): bigint {
  let inverse = 1n;
  let square = value;
  for (let exponent = prime - 2n; exponent > 0n; exponent >>= 1n) {
    inverse = (exponent & 1n) === 1n ? inverse * square % prime : inverse;
    square = square * square % prime;
  }

  return inverse;
}

test('INV-3: without a start, each engine gives the same numbers, and two engines do not disturb each other', () => {
  const [first, second, third] = [new Ti30xCalculator(), new Ti30xCalculator(), new Ti30xCalculator(5)];
  checkOn(first, 'Own choice: Start', '2nd random 1 enter [rand|0.230024033]');
  checkOn(second, 'Own choice: Start', '2nd random 1 enter [rand|0.230024033]');
  checkOn(third, 'G p. 43', '2nd random 1 enter [rand|0.000093165]');
});
