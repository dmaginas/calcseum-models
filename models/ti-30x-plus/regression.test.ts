import { expect, test } from 'vitest';
import { expectDots, invert, newDots } from './page-dots';
import { Rational } from './rational';
import { Regression } from './regression';
import { Statistics } from './statistics';
import { allShown, drawText, numbers, shown } from './test-statistics';
import { expectError, parse } from './test-values';
import type { Ti30xError } from './ti30x-error';
import { Ti30xNumber } from './ti30x-number';
import { Ti30xResult } from './ti30x-result';
import type { Value } from './value';

/**
 * REQ-15: the nine regressions without keys, their estimates and errors, and the dots of their setup screen (sections
 * Regressions, Digits of the regressions, Measures of the regression setup screen, and Own choices of story 17 of
 * ti30x-behaviour.md). Values that no picture shows are an own calculation in the steps of this document.
 */

const growth = '0 1 2 3 4';
const growthY = '10 14 23 35 48';
const rising = '1 2 3 4 5';
const risingY = '2 5 9 15 22';

const calculate = (name: string, x: string, y: string, frequencies: string | null = null): Statistics =>
  Statistics.ofRegression(
    Regression.all().find((regression) => regression.label.split(' ')[0] === name)!, numbers(x), numbers(y),
    frequencies === null ? null : numbers(frequencies));

const estimateOf = (name: string, x: string, y: string, estimate: string, argument: string): Value =>
  Statistics.estimate(calculate(name, x, y), `${estimate}′(`, parse(argument));

// The values of each equation before n; ExpReg of p. 40, the exact fits p. 31, the others an own calculation.
test.each<[name: string, x: string, y: string, frequencies: string | null, expected: string]>([
  ['ExpReg', growth, growthY, null, 'a=9.875259892315; b=1.499830732542; r²=0.9948028114493; r=0.9973980205762'],
  ['ExpReg', growth, growthY, '2 1 1 1 3', 'a=9.966570062063; b=1.488081675176; r²=0.9970432139491; r=0.998520512533'],
  ['ExpReg', '0 1 2', '8 5 2', null, 'a=8.617738760125; b=0.5000000000002; r²=0.9666076686914; r=-0.983162076512'],
  ['expReg', growth, growthY, null, 'a=9.875259892315; b=0.405352256769; r²=0.9948028114493; r=0.9973980205762'],
  ['LnReg', rising, risingY, null, 'a=-0.54740957914; b=11.64222329568; r²=0.8513436222083; r=0.9226828394461'],
  ['PwrReg', rising, risingY, null, 'a=1.894415293099; b=1.483940132776; r²=0.995604007059; r=0.9977995826112'],
  ['QuadraticReg', rising, risingY, null, 'a=0.7142857142857; b=0.7142857142857; c=0.6; R²=0.9997778271495'],
  ['QuadraticReg', '1 2 3 4', '2 5 9 15', '1 2 1 3', 'a=0.7359550561798; b=0.623595505618; c=0.7078651685393; R²=0.999640859884'],
  ['QuadraticReg', '0 1 2', '1 3 9', null, 'a=2; b=0; c=1; R²=1'],
  ['CubicReg', growth, '1 2 9 30 60', null, 'a=0.25; b=3.642857142857; c=-3.821428571429; d=1.185714285714; R²=0.9990362902306'],
  ['CubicReg', '0 1 2 3', '1 2 9 28', null, 'a=1; b=0; c=0; d=1; R²=1'],
  ['RecipReg', '1 2 4', '6 3 2', null, 'a=5.428571428571; b=0.5; r²=0.9917582417582; r=0.9958705948858'],
  ['PropReg', '1 2 3', '2 4 7', null, 'a=2.214285714286'],
  ['PropReg', '2 2', '3 5', null, 'a=2'],
  ['PropReg', '2', '6', null, 'a=3'],
  ['LinReg', '33 49 65 79', '5.3 14.45 20.21 38.45', null, 'a=0.6773251895535; b=-18.66637320977; r²=0.9281621369968; r=0.9634117172823'],
  ['LinReg', '1 2 3', '5 5 5', null, 'a=0; b=5; r²=Error; r=Error'],
  ['RecipReg', '1 2 3', '5 5 5', null, 'a=0; b=5; r²=Error; r=Error'],
  ['QuadraticReg', '1 2 3', '5 5 5', null, 'a=0; b=0; c=5; R²=Error'],
  ['CubicReg', '1 2 3 4', '5 5 5 5', null, 'a=0; b=0; c=0; d=5; R²=Error'],
  ['LnReg', '1 2 3', '5 5 5', null, 'a=5; b=0; r²=Error; r=Error'],
  ['PwrReg', '1 2 3', '5 5 5', null, 'a=5; b=0; r²=Error; r=Error'],
  ['ExpReg', '1 2 3', '5 5 5', null, 'a=5; b=1; r²=Error; r=Error'],
  ['expReg', '1 2 3', '5 5 5', null, 'a=5; b=0; r²=Error; r=Error'],
])('%s of %s and %s (frequencies %s): %s', (name, x, y, frequencies, expected) => {
  const values = allShown(calculate(name, x, y, frequencies));
  const first = expected.split('; ');
  expect(values.slice(0, first.length)).toEqual(first);

  // Behind them follow the values of 2-Var without a, b, r², and r; the curves have no x′( (own choice Order).
  const isCurve = name === 'QuadraticReg' || name === 'CubicReg';
  const others = Statistics.ofTwo(numbers(x), numbers(y), frequencies === null ? null : numbers(frequencies)).values
    .filter((value) => !['a', 'b', 'r²', 'r'].includes(value.name))
    .filter((value) => value.name !== Statistics.estimateX || !isCurve);
  expect(values.slice(first.length)).toEqual(others.map(shown));
});

// The digits that a result shows; own calculation, and own choice y′( and x′(.
test.each([
  ['ExpReg', growth, growthY, 'y', '5', '74.94795299'],
  ['ExpReg', growth, growthY, 'x', '48', '3.900726728'],
  ['expReg', growth, growthY, 'y', '5', '74.94795299'],
  ['expReg', growth, growthY, 'x', '48', '3.900726728'],
  ['LnReg', rising, risingY, 'y', '6', '20.31265425'],
  ['LnReg', rising, risingY, 'x', '10', '2.474310572'],
  ['PwrReg', rising, risingY, 'y', '6', '27.05235394'],
  ['PwrReg', rising, risingY, 'x', '10', '3.068288541'],
  ['PwrReg', rising, risingY, 'y', '0', '0'],
  ['PwrReg', rising, risingY, 'x', '0', '0'],
  ['QuadraticReg', rising, risingY, 'y', '6', '30.6'],
  ['CubicReg', '0 1 2 3', '1 2 9 28', 'y', '4', '65'],
  ['RecipReg', '1 2', '3 2', 'y', '4', '1.5'],
  ['RecipReg', '1 2', '3 2', 'x', '1.5', '4'],
  ['PropReg', '2 2', '3 5', 'y', '7', '14'],
  ['PropReg', '2 2', '3 5', 'x', '7', '3.5'],
  ['LinReg', '1 2', '5 8', 'y', '10', '32'],
  ['LinReg', '1 2', '5 8', 'x', '32', '10'],
  ['ExpReg', '1 2 3', '5 5 5', 'y', '7', '5'],
  // Own choice Range of the estimates: the power is below 1E-99.
  ['PwrReg', '1E30 1E40', '1 1E-20', 'y', '1E51', '0'],
])('after %s of %s and %s, %s′(%s) is %s', (name, x, y, estimate, argument, expected) => {
  expect(Ti30xResult.formatDecimal(estimateOf(name, x, y, estimate, argument).number)).toBe(expected);
});

test('own choice x′( after PwrReg: a negative x only where a negative x has such a power', () => {
  const power = Regression.all().find((regression) => regression.title === 'ax^b')!;
  const y = numbers('-40')[0]!;
  expect(Ti30xNumber.fromRational(power.estimateX(numbers('5 3'), y)).toRational()).toEqual(Rational.fromInteger(-2));
  expectError('Domain', () => power.estimateX(numbers('5 2'), y));
  expectError('Domain', () => power.estimateX(numbers('5 1.5'), y));
});

// Own choice y′( and x′(: the errors of an estimate.
test.each<[name: string, x: string, y: string, estimate: string, argument: string, error: Ti30xError]>([
  ['RecipReg', '1 2 4', '6 3 2', 'y', '0', 'DivisionByZero'],
  ['RecipReg', '1 2 4', '6 3 2', 'x', '0.5', 'DivisionByZero'],
  ['RecipReg', '1 2', '5 5', 'x', '4', 'DivisionByZero'],
  ['LnReg', rising, risingY, 'y', '0', 'Domain'],
  ['LnReg', '1 2', '5 5', 'x', '5', 'DivisionByZero'],
  ['LnReg', rising, risingY, 'x', '10000', 'Overflow'],
  ['LinReg', '1 2', '5 5', 'x', '1', 'DivisionByZero'],
  ['PropReg', '1 2', '0 0', 'x', '1', 'DivisionByZero'],
  ['PwrReg', '1 2', '5 5', 'x', '4', 'DivisionByZero'],
  ['PwrReg', rising, risingY, 'x', '-1', 'Domain'],
  ['PwrReg', '1 2 4', '8 4 1', 'x', '0', 'DivisionByZero'],
  ['ExpReg', growth, growthY, 'x', '-1', 'Domain'],
  // Own choice Range of the estimates: the power is above the range, although a is 0.
  ['ExpReg', '2000 2001 2002 2003 2004', growthY, 'y', '2002', 'Overflow'],
  ['ExpReg', '1 2', '5 5', 'x', '4', 'DivisionByZero'],
  ['expReg', growth, growthY, 'x', '0', 'Domain'],
  ['expReg', '1 2', '5 5', 'x', '4', 'DivisionByZero'],
  ['QuadraticReg', rising, risingY, 'x', '9', 'NothingCalculated'],
  ['CubicReg', growth, growthY, 'x', '9', 'NothingCalculated'],
])('after %s of %s and %s, %s′(%s) is the error %s', (name, x, y, estimate, argument, error) => {
  expectError(error, () => estimateOf(name, x, y, estimate, argument));
});

// p. 31, 62 to 65; own choices Not enough points, Values without a logarithm, and Order of the errors.
test.each<[name: string, x: string, y: string, frequencies: string | null, error: Ti30xError]>([
  ['LinReg', '3 3', '1 2', null, 'Statistics'],
  ['RecipReg', '3 3', '1 2', null, 'Statistics'],
  ['LnReg', '3 3', '1 2', null, 'Statistics'],
  ['PwrReg', '3 3', '1 2', null, 'Statistics'],
  ['ExpReg', '3 3', '5 5', null, 'Statistics'],
  ['expReg', '3', '1', null, 'Statistics'],
  ['QuadraticReg', '1 2 1 2 1', '1 2 3 4 5', null, 'Statistics'],
  ['QuadraticReg', '1 2 3', '1 2 4', '1 1 0', 'Statistics'],
  ['CubicReg', '1 2 3 2 1', '1 2 3 4 5', null, 'Statistics'],
  ['PropReg', '0 0', '1 2', null, 'Statistics'],
  ['LnReg', '0 1 2', '1 2 3', null, 'Domain'],
  ['PwrReg', '0 1 2', '1 2 3', null, 'Domain'],
  ['RecipReg', '0 1 2', '1 2 3', null, 'DivisionByZero'],
  ['PwrReg', '1 2 3', '-1 2 3', null, 'Domain'],
  ['ExpReg', '1 2 3', '-1 2 3', null, 'Domain'],
  ['expReg', '1 2 3', '-1 2 3', null, 'Domain'],
  ['LnReg', '0 0', '1 2', null, 'Domain'],
  ['RecipReg', '0 0', '1 2', null, 'DivisionByZero'],
  ['LnReg', '0 1', '1 2 3', null, 'DimensionMismatch'],
  ['LnReg', '0 1', '1 2', '1 -1', 'Frequency'],
  ['LnReg', '0 1', '1 2', '0 0', 'Statistics'],
  ['LinReg', '', '', null, 'Statistics'],
  ['LinReg', '1E-60 2E-60', '1E40 2E40', null, 'Overflow'],
  ['LnReg', '1000000000000 1000000000001', '1 2', null, 'Statistics'],
])('%s of "%s" and "%s" (frequencies %s) is the error %s', (name, x, y, frequencies, error) => {
  expectError(error, () => calculate(name, x, y, frequencies));
});

// Own choice Values without a logarithm: an element with the frequency 0 does not count.
test.each([
  ['LnReg', '0 1 2 4', '3 1 2 5'],
  ['PwrReg', '0 1 2 4', '-1 1 2 5'],
  ['RecipReg', '0 1 2 4', '3 1 2 5'],
  ['ExpReg', '9 1 2 4', '-1 1 2 5'],
  ['expReg', '9 1 2 4', '-1 1 2 5'],
])('%s of %s and %s does not count the first element with the frequency 0', (name, x, y) => {
  expect(allShown(calculate(name, x, y, '0 1 1 1'))).toEqual(allShown(calculate(name, '1 2 4', '1 2 5')));
});

test('own choice Precision: points on a curve, whose steps would give more than 1, have at most r² = 1', () => {
  for (let factor = 2; factor < 40; factor++) {
    const y = [1, 2, 3, 4].map((x) => factor * x * x).join(' ');
    const values = calculate('PwrReg', '1 2 3 4', y).values.filter((value) => ['r²', 'r'].includes(value.name));
    expect(values.every((value) => value.number!.isAtMost(Rational.one))).toBe(true);
  }
});

/**
 * Measures of the regression setup screen, with the rows of the display counted below its status line (p. 39, 40), and
 * the equation of each item (own choice Equations below). `equationColumn` and `width` are the first inverted column of
 * RegEQ→ and how many follow.
 */
test.each<[item: string, keys: string, equation: string, equationColumn: number, width: number, isOnCalc: boolean]>([
  ['4', '', 'y=ax+b', 71, 17, false],
  ['5', '▼ ▼ ▼ ▼', 'y=ax', 71, 17, true],
  ['6', '▼ ▼ ▼ ▼', 'y=a/x+b', 71, 17, true],
  ['7', '▼ ▼ ▼ ▼', 'y=ax²+bx+c', 71, 17, true],
  ['8', '▼ ▼ ▼ ▼', 'y=ax³+bx²+cx+d', 71, 17, true],
  ['9', '▼ ▼ ▼ ▼', 'y=a+blnx', 71, 17, true],
  ['▲ ▲ ▲ enter', '▼ ▼ ▼ ▼', 'y=ax^b', 71, 17, true],
  ['▲ ▲ enter', '▼ ▼ ▼ ▶ enter', 'y=ab^x', 96, 29, true],
  ['▲ enter', '▼ ▼ ▼ ▶ ▶ enter', 'y=ae^(bx)', 134, 29, true],
])('the setup of item %s after "%s" (%s) has its places', (item, keys, equation, equationColumn, width, isOnCalc) => {
  const expected = newDots();
  drawText(expected, '↑', 184, 0);
  drawText(expected, 'x', 10, 0);
  drawText(expected, 'y', 10, 13);
  drawText(expected, 'DATA:', 20, 0);
  drawText(expected, 'DATA:', 20, 13);
  drawText(expected, 'FREQ:', 20, 26);
  drawText(expected, 'ONE', 64, 26);
  for (let list = 0; list < 3; list++) {
    drawText(expected, `L${list + 1}`, 72 + (24 * list), 0);
    drawText(expected, `L${list + 1}`, 72 + (24 * list), 13);
    drawText(expected, `L${list + 1}`, 96 + (24 * list), 26);
  }

  drawText(expected, 'RegEQ→', 2, 39);
  drawText(expected, ':', 52, 39);
  drawText(expected, 'NO', 72, 39);
  drawText(expected, 'f(x)', 96, 39);
  drawText(expected, 'g(x)', 134, 39);
  drawText(expected, equation, 2, 52);
  drawText(expected, 'CALC', 160, 52);
  invert(expected, 72, 0, 16, 12);
  invert(expected, 96, 13, 16, 12);
  invert(expected, 63, 26, 25, 12);
  invert(expected, equationColumn, 39, width, 12);
  if (isOnCalc) {
    invert(expected, 160, 52, 32, 12);
  } else {
    // The line of the chosen place in the set L1 of xDATA, with its free row.
    expected[10]!.fill(false, 72, 88);
    expected[11]!.fill(true, 72, 88);
  }

  expectDots(expected, `2nd data ${item} ${keys}`);
});
