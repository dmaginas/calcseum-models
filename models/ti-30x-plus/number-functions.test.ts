import { expect, test } from 'vitest';
import * as Arithmetic from './arithmetic';
import { Surd } from './forms';
import { EntrySymbol } from './items';
import * as NumberFunctions from './number-functions';
import { Rational } from './rational';
import * as Series from './series';
import { Term, TermCount } from './series';
import { check } from './shared-cases';
import { expectError, expectSame, parse, parseDecimal } from './test-values';
import type { Ti30xError } from './ti30x-error';
import { Value } from './value';

/**
 * The mathematics of story 14 (sections Menus MATH and NUM and Own choices of story 14). The digits are own calculations
 * outside of the engine.
 */

const calculate = (name: string, args: string): Value =>
  new EntrySymbol(name).function!.calculate(args.split(' ').map(parse), 'Degree');

const rootOf = (radicand: bigint, coefficient = Rational.one) => ({ radicand, coefficient });

const whole = (number: number): Value => Value.exact(Rational.fromInteger(number));

const sum = (lower: number, upper: number, term: (number: number) => Value): Value => Series.evaluate(
  false, whole(lower), whole(upper), () => {}, (number) => term(Number(number.number.numerator)));

// REQ-09: an exact value stays exact, and a decimal one makes the result decimal.
test.each([
  ['lcm(', '12 18', '36'],
  ['lcm(', '0 5', '0'],
  ['lcm(', '4. 6', '12.'],
  ['gcd(', '18 33', '3'],
  ['gcd(', '0 0', '0'],
  ['gcd(', '18 33.', '3.'],
  ['abs(', '-3/4', '3/4'],
  ['abs(', '-√5', '√5'],
  ['abs(', '-π', 'π'],
  ['abs(', '-0.5', '0.5'],
  ['abs(', '0', '0'],
  ['iPart(', '-7/2', '-3'],
  ['iPart(', '-5.6', '-5.'],
  ['iPart(', '-√5', '-2'],
  ['iPart(', '100π', '314'],
  ['fPart(', '-7/2', '-1/2'],
  ['fPart(', '-5.6', '-0.6'],
  ['fPart(', '4', '0'],
  ['fPart(', 'π', '0.1415926535898'],
  ['int(', '-7/2', '-4'],
  ['int(', '-4', '-4'],
  ['int(', '-5.6', '-6.'],
  ['int(', '-√5', '-3'],
  ['int(', '-π', '-4'],
  ['min(', '1/2 0.7', '0.5'],
  ['min(', '√2 √3', '√2'],
  ['max(', '√2 π', 'π'],
  ['max(', '355/113 π', '355/113'],
  ['max(', '-1/2 -1/3', '-1/3'],
  ['mod(', '17 12', '5'],
  ['mod(', '-17 12', '7'],
  ['mod(', '17 -12', '-7'],
  ['mod(', '-17 -12', '-5'],
  ['mod(', '24 -12', '0'],
  ['mod(', '7/2 1', '1/2'],
  ['mod(', '5.5 0.1', '0.'],
  ['mod(', '5π/2 π', 'π/2'],
  ['mod(', '-5√2 3√2', '√2'],
  ['mod(', 'π √2', '0.3131655288436'],
  ['mod(', '100π 7', '6.159265358979'],
  ['round(', '2/3 2', '0.67'],
  ['round(', '-2.5 0', '-3.'],
  ['round(', '2.4999 0', '2.'],
  ['round(', '√2 9', '1.414213562'],
  ['round(', '-0.04 1', '0.'],
])('%s%s) is %s', (name, args, expected) => {
  expectSame(parse(expected), calculate(name, args));
});

test('two values that share their first 13 digits still differ: roots are compared with all their digits', () => {
  // (1E15+1)√2 and √2·1E15 + 1 have the same 13 digits.
  const tenPower = Rational.powerOfTen(15);
  const left = Value.ofSurd(Surd.create([rootOf(2n, tenPower.add(Rational.one))]));
  const right = Value.ofSurd(Surd.create([rootOf(2n, tenPower), rootOf(1n)]));
  expect(right.number).toEqual(left.number);

  expect(NumberFunctions.minimum(left, right)).toBe(right);
  expect(NumberFunctions.maximum(right, left)).toBe(left);

  // √(1E30 + 1) − 1E15 is a little above 0, so its int is 0 and that of its negative −1.
  const tiny = Value.ofSurd(Surd.create([rootOf((10n ** 30n) + 1n), rootOf(1n, tenPower.negate())]));
  expect(NumberFunctions.floor(tiny).number).toEqual(Rational.zero);
  expect(NumberFunctions.floor(Arithmetic.negate(tiny)).number).toEqual(Rational.fromInteger(-1));
  expect(NumberFunctions.wholePart(Arithmetic.negate(tiny)).number).toEqual(Rational.zero);
});

test('the parts of large multiples keep their digits (own calculation)', () => {
  expectSame(
    Value.decimal(parseDecimal('0.264338327950288419')), NumberFunctions.fractionalPart(Value.ofPi(Rational.powerOfTen(20))));
  const root = Value.ofSurd(Surd.create([rootOf(2n, Rational.powerOfTen(30))]));
  expectSame(Value.decimal(parseDecimal('0.698078569671875376')), NumberFunctions.modulo(root, parse('0.7')));
});

test.each<[name: string, args: string, error: Ti30xError]>([
  ['lcm(', '2.5 2', 'Domain'],
  ['lcm(', '1/2 2', 'Domain'],
  ['lcm(', '2 -2', 'Domain'],
  ['gcd(', '-6 9', 'Domain'],
  ['gcd(', '√2 9', 'Domain'],
  ['round(', '1 10', 'Domain'],
  ['round(', '1 -1', 'Domain'],
  ['round(', '1 0.5', 'Domain'],
  ['round(', '1 π', 'Domain'],
  ['mod(', '5 0', 'DivisionByZero'],
  ['mod(', '√2 0', 'DivisionByZero'],
  ['mod(', 'π 0.0', 'DivisionByZero'],
])('%s%s) is the error %s', (name, args, error) => {
  expectError(error, () => calculate(name, args));
});

test('the prime factors multiply to the number, and none of them has a divisor', () => {
  const numbers = [...Array.from({ length: 2000 }, (_, i) => i + 1), 9_999_999_999, 9_999_999_967, 99_991 * 99_991];
  for (const number of numbers) {
    const factors = NumberFunctions.primeFactors(whole(number));

    expect(factors.reduce((product, factor) => product * (factor.prime ** factor.count), 1)).toBe(number);
    for (const { prime } of factors) {
      for (let divisor = 2; divisor * divisor <= prime; divisor++) {
        if (prime % divisor === 0) {
          expect.fail(`${prime} of ${number} has the divisor ${divisor}`);
        }
      }
    }

    expect([...factors].sort((left, right) => left.prime - right.prime)).toEqual(factors);
  }
});

test.each([
  ['0'],
  ['-6'],
  ['5/2'],
  ['√2'],
  ['10000000000'],
])('%s has no prime factors', (value) => {
  expectError('Domain', () => NumberFunctions.primeFactors(parse(value)));
});

/**
 * Own choice, Terms: a decimal total is rounded only once. 0.1 + 0.2 + … in steps of 13 digits would lose the last
 * digits of 1E12 + 0.04 a hundred times.
 */
test('a decimal total is rounded once', () => {
  expectSame(parse('1.000000000004E12'), sum(1, 101, (number) => parse(number === 1 ? '1E12' : '0.04')));
});

test('own choice, Terms: more than 50 different roots make a total decimal; up to 50 it stays exact', () => {
  const squarefree = Array.from({ length: 200 }, (_, i) => i + 2)
    .filter((number) => ![4, 9, 25, 49, 121, 169].some((square) => number % square === 0));
  const root = (place: number) => Value.ofSurd(Surd.create([rootOf(BigInt(squarefree[place - 1]!))]));

  expect(sum(1, 50, root).isDecimal).toBe(false);
  expect(sum(1, 51, root).isDecimal).toBe(true);
});

test('roots that cancel leave an exact rational, and π beside a rational is decimal, as with +', () => {
  expectSame(parse('0'), sum(1, 2, (number) => parse(number === 1 ? '√2' : '-√2')));
  expectSame(parse('6π'), sum(1, 3, (number) => Value.ofPi(Rational.fromInteger(number))));
  expectSame(parse('4.14159265359'), sum(1, 2, (number) => parse(number === 1 ? 'π' : '1')));
  expectSame(parse('2'), Series.evaluate(true, parse('1'), parse('2'), () => {}, () => parse('√2')));
});

test('the range holds at each step: 1E60 × 1E60 is an overflow, although × 1E-60 follows', () => {
  expectError('Overflow', () => Series.evaluate(
    true, parse('1'), parse('3'), () => {}, ({ number }) => parse(number.numerator < 3n ? '1E60' : '1E-60')));
});

/**
 * Own choice, Long sums: the terms of an inner loop take the place of the outer term, and those of loops beside each
 * other are added.
 */
test('the terms of nested loops are multiplied', () => {
  const nested = new TermCount();
  nested.take(100, null);
  for (let i = 0; i < 100; i++) {
    nested.take(100, new Term());
  }

  expectError('Break', () => nested.take(1, null));

  const term = new Term();
  const beside = new TermCount();
  beside.take(1, null);
  beside.take(5000, term);
  beside.take(5000, term);
  expectError('Break', () => beside.take(1, term));
  expectError('Break', () => new TermCount().take(10n ** 90n, null));
});

/**
 * REQ-10, own choices Terms with much work, Many roots, and Exact values of story 15: no entry blocks the page. The limit
 * is generous, because the tests run beside each other: alone, each entry takes at most about 2 seconds.
 */
test.each<[start: string, repeated?: string, times?: number, end?: string]>([
  ['( math 5 1 ▶ 50 ▶ 2nd √ x ▶ ▶ ▶ ) xⁿ 1000 enter <Error; ; Overflow; >'],
  ['( math 5 1 ▶ 80 ▶ 2nd √ x ▶ ▶ ▶ ) x² x² x² enter [(Σ_{1}^{80}(√{x}))²²²|2.87940918E21]'],
  ['math 5 1 ▶ 2 ▶ ( math 5 1 ▶ 50 ▶ 2nd √ x ▶ ▶ ▶ ) xⁿ 1000 enter <Error; ; Overflow; >'],
  ['( ( 1 + 2nd √ 2 ▶ ) ( 1 + 2nd √ 3 ▶ ) ( 1 + 2nd √ 5 ▶ ) ( 1 + 2nd √ 7 ▶ ) ( 1 + 2nd √ 11 ▶ ) ÷ 400 ) xⁿ 1000 enter [((1+√{2})(1+√{3})(1+√{5})(1+√{7})(1+√{11})/400)^{1000}|1.423779451E-76]'],
  ['math 5 1 ▶ 10000 ▶ 2nd √ x ▶ ▶ + 2nd √ x + 1 enter [Σ_{1}^{10000}(√{x}+√{x+1})|1333531.923]'],
  ['1 EE 10 prb prb 5 EE 9 enter <Error; ; Overflow; >'],
  ['1 EE 99 prb prb prb 1 EE 98 enter <Error; ; Overflow; >'],
  ['math 5 1 ▶ 10000 ▶ 336 prb prb 168 ÷ 1 EE 99 enter [Σ_{1}^{10000}(336 nCr 168/1E99)|60887.17586]'],
  ['math 5 1 ▶ 10000 ▶ 0', '+ 336 prb prb 168 − 336 prb prb 168', 12, 'enter <Error; ; Break; >'],
  ['math 5 1 ▶ 10000 ▶ 0', '× 69 prb', 40, 'enter <Error; ; Break; >'],
  ['math 5 1 ▶ 10000 ▶ x', '2nd %', 150, 'enter <Error; ; Break; >'],
  ['mode ▼ ▼ ▼ ▼ ▼ ▶ enter clear math 5 x', 'n/d x', 100, '2nd , x 2nd , 1 2nd , 10000 ) enter <Error; ; Break; >'],
])('the heavy entry %s ends', { timeout: 10_000 }, (start, repeated = '', times = 0, end = '') => {
  check('Heavy entry', `${start} ${`${repeated} `.repeat(times)}${end}`.trim());
});
