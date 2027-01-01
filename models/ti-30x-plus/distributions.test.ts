import { expect, test } from 'vitest';
import * as Distributions from './distributions';
import type { Rational } from './rational';
import * as StatFormat from './stat-format';
import { parseDecimal } from './test-values';
import { Ti30xNumber } from './ti30x-number';

/**
 * REQ-17: the seven distributions as mathematics. The values are those of the table Values of an own calculation of
 * ti30x-behaviour.md and, for all further inputs, those of the table Further values under "The build added" of the Own
 * choices of story 19, which names how they were calculated.
 */

/** All 13 digits; the message shows them. */
function expectDigits(expected: string, actual: Rational): void {
  expect(StatFormat.withExponent(Ti30xNumber.fromRational(actual).toRational()))
    .toBe(StatFormat.withExponent(parseDecimal(expected)));
}

function expectAllDigits(expected: string, actual: readonly Rational[]): void {
  const values = expected.split(' ');
  expect(actual.length).toBe(values.length);
  values.forEach((value, i) => expectDigits(value, actual[i]!));
}

const wholeNumbers = (text: string): bigint[] => text.split(' ').map((number) => parseDecimal(number).numerator);

// The table Values; then a very small deviation, whose power of e alone is far below 1E-99, and a small density.
test.each([
  ['1', '0', '1', '0.2419707245191'],
  ['0', '0', '1', '0.3989422804014'],
  ['105', '100', '15', '0.0251588818462'],
  ['25E-99', '0', '1E-99', '7.653929736419E-38'],
  ['1E-98', '0', '2E-99', '7.433597573671E92'],
  ['4E-98', '0', '1E-99', '0'],
  ['1E50', '0', '1E51', '3.96952547477E-52'],
  ['21', '0', '1', '6.902029420127E-97'],
  ['-9E99', '9E99', '1E-99', '0'],
])('the normal density at %s with mu=%s and sigma=%s is %s', (x, mean, deviation, expected) => {
  expectDigits(expected, Distributions.normalDensity(parseDecimal(x), parseDecimal(mean), parseDecimal(deviation)));
});

/**
 * The table Values; then tails on both sides, bounds on both sides of the limit of the series, and bounds very near each
 * other, where the difference of two tails would lose all digits.
 */
test.each([
  ['-1', '1', '0', '1', '0.6826894921371'],
  ['90', '120', '100', '15', '0.6562962427272'],
  ['-1E99', '1E99', '0', '1', '1'],
  ['10', '1E99', '0', '1', '7.619853024161E-24'],
  ['-1E99', '-10', '0', '1', '7.619853024161E-24'],
  ['9', '10', '0', '1', '1.128512207424E-19'],
  ['-10', '-9', '0', '1', '1.128512207424E-19'],
  ['0', '1', '0', '1', '0.3413447460685'],
  ['-4', '0.5', '0', '1', '0.6914307900322'],
  ['2.9', '8', '0', '1', '0.001865813300383'],
  ['2.999', '3.001', '0', '1', '8.863708642141E-6'],
  ['0.001', '0.004', '0', '1', '0.001196822652321'],
  ['-0.0005', '0.0005', '0', '1', '3.989422637788E-4'],
  ['3', '3.0000000001', '0', '1', '4.431848411273E-13'],
  ['7', '7.0001', '0', '1', '9.131523986877E-16'],
  ['1', '2', '0', '1E50', '3.989422804014E-51'],
  ['-1', '2', '0', '1E50', '1.196826841204E-50'],
  ['1', '2', '5E50', '1E50', '1.486719514734E-56'],
  ['20', '1E99', '0', '1', '2.753624118606E-89'],
  ['-1E99', '-21', '0', '1', '3.279278018979E-98'],
  ['1', '1', '0', '1', '0'],
  ['50', '60', '0', '1', '0'],
  ['0', '9E98', '0', '1', '0.5'],
])('the normal probability from %s to %s with mu=%s and sigma=%s is %s', (lower, upper, mean, deviation, expected) => {
  expectDigits(expected, Distributions.normalProbability(
    parseDecimal(lower), parseDecimal(upper), parseDecimal(mean), parseDecimal(deviation)));
});

// Own choice Ends of the normal distribution: 1E99 and more is infinity, whatever mu and sigma are.
test.each([
  ['-1E99', '1E99', '1'],
  ['-9E99', '9E99', '1'],
  ['1E99', '9E99', '0'],
  ['-9E99', '-1E99', '0'],
  ['-1E99', '5E98', '0.5'],
])('the bounds %s and %s count as infinite: %s', (lower, upper, expected) => {
  expectDigits(expected, Distributions.normalProbability(
    parseDecimal(lower), parseDecimal(upper), parseDecimal('5E98'), parseDecimal('9E99')));
});

// The table Values; then the ends, areas next to 0, 1/2, and 1, and an x next to 0.
test.each([
  ['0.975', '0', '1', '1.95996398454'],
  ['0.5', '0', '1', '0'],
  ['0.5', '7', '3', '7'],
  ['0.9', '100', '15', '119.2232734832'],
  ['1E-20', '0', '1', '-9.262340089798'],
  ['1E-99', '0', '1', '-21.16517934394'],
  ['0.001', '0', '1', '-3.090232306168'],
  ['0.4999999999999', '0', '1', '-2.506628274631E-13'],
  ['0.5000000000001', '0', '1', '2.506628274631E-13'],
  ['0.9999999999999', '0', '1', '7.348796102801'],
  ['0.025', '1.95996398454', '1', '-5.423552459443E-14'],
  ['0', '100', '15', '-1E99'],
  ['1', '100', '15', '1E99'],
])('the area %s with mu=%s and sigma=%s ends at %s', (area, mean, deviation, expected) => {
  expectDigits(expected, Distributions.normalInverse(parseDecimal(area), parseDecimal(mean), parseDecimal(deviation)));
});

/**
 * The table Values; then many trials, where a power alone is far below 1E-99, tails, and the ends (own choice Ends of the
 * discrete distributions).
 */
test.each<[isCumulative: boolean, trials: number, success: string, successes: string, expected: string]>([
  [false, 20, '0.6', '3 6 9', '4.230370987868E-5 0.004854350708579 0.07099487911296'],
  [true, 20, '0.6', '3 6 9', '4.734497069203E-5 0.006465875352035 0.1275212461472'],
  [true, 20, '0.6', '9 3 6 3', '0.1275212461472 4.734497069203E-5 0.006465875352035 4.734497069203E-5'],
  [false, 4, '0.5', '0 1 2 3 4', '0.0625 0.25 0.375 0.25 0.0625'],
  [true, 4, '0.5', '0 1 2 3 4', '0.0625 0.3125 0.6875 0.9375 1'],
  [false, 1000, '0.5', '500 200', '0.02522501817836 6.17555054274E-86'],
  [true, 1000, '0.5', '200', '8.224993677887E-86'],
  [false, 10000, '0.5', '5000 4000 3500 10000', '0.007978646139382 2.906489316175E-90 0 0'],
  [true, 10000, '0.5', '5000 4000 3500 10000', '0.5039893230697 8.702158206134E-90 0 1'],
  [false, 10000, '0.0001', '0 1 20', '0.3678610464329 0.3678978362166 1.48652033145E-19'],
  [true, 10000, '0.9999', '9970', '1.375940778208E-33'],
  [false, 4, '0.5', '5 9E99', '0 0'],
  [true, 4, '0.5', '5 9E99', '1 1'],
  [false, 4, '0', '0 1 4 5', '1 0 0 0'],
  [true, 4, '0', '0 1 4 5', '1 1 1 1'],
  [false, 4, '1', '0 3 4 5', '0 0 1 0'],
  [true, 4, '1', '0 3 4 5', '0 0 1 1'],
  [false, 0, '0', '0 1', '1 0'],
  [false, 0, '1', '0 1', '1 0'],
  [true, 0, '0.5', '0 1', '1 1'],
])('the binomial distribution (cdf: %s) with n=%i and p=%s at %s is %s', (isCumulative, trials, success, successes, expected) => {
  expectAllDigits(expected, Distributions.binomial(isCumulative, trials, parseDecimal(success), wholeNumbers(successes)));
});

// The table Values; then large and small means and tails.
test.each<[isCumulative: boolean, mean: string, events: string, expected: string]>([
  [false, '1', '0', '0.3678794411714'],
  [false, '2.5', '3', '0.2137630172497'],
  [false, '300', '300 100', '0.02302654614919 2.843002530679E-41'],
  [true, '2.5', '3', '0.7575761331331'],
  [true, '3', '0 1 2', '0.04978706836786 0.1991482734715 0.4231900811268'],
  [true, '300', '100 300', '4.254024040891E-41 0.5153487572629'],
  [false, '10000', '10000 8000', '0.003989389558963 2.190285894855E-96'],
  [true, '10000', '10000 8000', '0.502659581219 1.092967817875E-95'],
  [true, '5000', '4000', '6.96136428511E-49'],
  [false, '1E-99', '0 1 2', '1 1E-99 0'],
  [false, '225', '0', '1.921947727824E-98'],
  [false, '231', '0', '0'],
  [true, '1000000', '10000', '0'],
  [true, '9E99', '10000', '0'],
])('the Poisson distribution (cdf: %s) with mu=%s at %s is %s', (isCumulative, mean, events, expected) => {
  expectAllDigits(expected, Distributions.poisson(isCumulative, parseDecimal(mean), wholeNumbers(events)));
});

/**
 * Own choice Large numbers: 10000 trials take no noticeable time. The limit is far above what a computer needs, so that
 * a busy one does not fail.
 */
test('many trials take no noticeable time', { timeout: 2000 }, () => {
  expectAllDigits('1', Distributions.binomial(true, 10_000, parseDecimal('0.5'), [10_000n]));
  expectAllDigits('0.502659581219', Distributions.poisson(true, parseDecimal('10000'), [10_000n]));
});
