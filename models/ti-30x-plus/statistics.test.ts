import { expect, test } from 'vitest';
import { DotFont } from './dot-font';
import { type Notation, NumberFormat } from './number-format';
import { drawDots, expectDots, invert, newDots } from './page-dots';
import { Picture } from './picture';
import { lineHeight, screenHeight, screenWidth } from './screen';
import { check, checkOn, press } from './shared-cases';
import * as StatFormat from './stat-format';
import { StatValue, Statistics } from './statistics';
import { allShown, drawText, numbers, shown } from './test-statistics';
import { expectError, parse, parseDecimal } from './test-values';
import { Ti30xCalculator } from './ti30x-calculator';
import type { Ti30xError } from './ti30x-error';

/**
 * REQ-15: the statistics without keys, the digits of their values, and the setup screen and StatVars in dots (sections
 * Statistics, Digits of the values in StatVars, Measures of the setup screen, and Own choices of story 16 of
 * ti30x-behaviour.md). Values that no picture shows are an own calculation with 60 digits.
 */

const expectValues = (statistics: Statistics, expected: string) => expect(allShown(statistics).join('; ')).toBe(expected);

/** The digits of a value, without its name. */
const digitsOf = (statistics: Statistics, name: string): string =>
  shown(statistics.values.find((value) => value.name === name)!).slice(name.length + 1);

test('p. 33, 34: two variables have every value with its 13 digits in order', () => {
  expectValues(
    Statistics.ofTwo(numbers('33 49 65 79'), numbers('5.3 14.45 20.21 38.45')),
    'n=4; x̄=56.5; Sx=19.89137166378; σx=17.22643317695; ȳ=19.6025; Sy=13.98459956524; σy=12.11101848525; Σx=226; '
      + 'Σx²=13956; Σy=78.41; Σy²=2123.7391; Σxy=5234.15; a=0.6773251895535; b=-18.66637320977; r²=0.9281621369968; '
      + 'r=0.9634117172823; x′(; y′(; minX=33; maxX=79; minY=5.3; maxY=38.45');
});

test('p. 37 with its decimal weights; own choices Order in 1-Var, S, and Quartiles', () => {
  expectValues(
    Statistics.ofOne(numbers('12 13 10 11'), numbers('1 0.5 1 0.5')),
    'n=3; x̄=11.33333333333; Sx=Error; σx=1.105541596785; Σx=34; Σx²=389; minX=10; Q1=10; Med=11.5; Q3=12; maxX=13');
});

test('a falling line has a negative r, which is exactly −1 for points on the line (p. 34)', () => {
  const statistics = Statistics.ofTwo(numbers('45 55'), numbers('30 25'));
  expect(['a', 'b', 'r²', 'r'].map((name) => digitsOf(statistics, name))).toEqual(['-0.5', '52.5', '1', '-1']);
});

/**
 * Own choice Quartiles: with whole frequencies the median itself belongs to neither half; with decimal ones the
 * frequencies are counted up to n/4, n/2, and 3n/4. A large frequency is not written out.
 */
test.each([
  ['5 1 4 2 3', '1 1 1 1 1', '1.5', '3', '4.5'],
  ['1 2 3 4', '1 1 1 1', '1.5', '2.5', '3.5'],
  ['1 2', '1 1', '1', '1.5', '2'],
  ['1 2 3', '1 1 1', '1', '2', '3'],
  ['7', '1', '7', '7', '7'],
  ['7 9', '1 0', '7', '7', '7'],
  ['1 2 3', '2 1 4', '1', '3', '3'],
  ['1 2', '1000000000 1000000000', '1', '1.5', '2'],
  ['3 1 2', '1000000000 1 1000000000', '2', '2', '3'],
  ['1 2 3 4', '0.5 0.5 0.5 0.5', '1.5', '2.5', '3.5'],
  ['1 2 3', '0.5 5 0.5', '2', '2', '2'],
])('the quartiles of %s with the frequencies %s are %s, %s, and %s', (x, frequencies, first, median, third) => {
  const statistics = Statistics.ofOne(numbers(x), numbers(frequencies));
  expect(['Q1', 'Med', 'Q3'].map((name) => digitsOf(statistics, name))).toEqual([first, median, third]);
});

test('own choice Frequencies: 0 leaves an element out, also for min and max', () => {
  const statistics = Statistics.ofTwo(numbers('1 2 100'), numbers('3 5 -100'), numbers('1 1 0'));
  expect(allShown(statistics)).toEqual(allShown(Statistics.ofTwo(numbers('1 2'), numbers('3 5'))));
  expect(digitsOf(statistics, 'maxX')).toBe('2');
});

// p. 62 to 65; own choice Frequencies: the order of the errors.
test.each<[x: string, y: string, frequencies: string | null, error: Ti30xError]>([
  ['', '', null, 'Statistics'],
  ['', '1', null, 'DimensionMismatch'],
  ['1 2', '1 2 3', null, 'DimensionMismatch'],
  ['1 2', '1 2', '-1', 'DimensionMismatch'],
  ['1 2', '1 2', '0 -1', 'Frequency'],
  ['1 2', '1 2', '0 0', 'Statistics'],
  ['1E60 2E60', '1 2', null, 'Overflow'],
  ['1E-60 2E-60', '1E40 2E40', null, 'Overflow'],
])('the lists "%s" and "%s" with the frequencies %s give %s', (x, y, frequencies, error) => {
  expectError(error, () =>
    Statistics.ofTwo(numbers(x), numbers(y), frequencies === null ? null : numbers(frequencies)));
});

test('x′( and y′( after p. 36 and 38, and their errors (own choice Regression without a line)', () => {
  const braking = Statistics.ofTwo(numbers('33 49 65 79'), numbers('5.3 14.45 20.21 38.45'));
  expect(Statistics.estimate(braking, Statistics.estimateY, parse('55')).number).toEqual(parseDecimal('18.58651221567'));
  expect(Statistics.estimate(braking, Statistics.estimateX, parse('20')).number).toEqual(parseDecimal('57.08686729230'));

  const level = Statistics.ofTwo(numbers('1 2'), numbers('3 3'));
  expectError('DivisionByZero', () => Statistics.estimate(level, Statistics.estimateX, parse('1')));
  const upright = Statistics.ofTwo(numbers('3 3'), numbers('1 2'));
  expectError('Statistics', () => Statistics.estimate(upright, Statistics.estimateX, parse('1')));
  expectError('Statistics', () => Statistics.estimate(upright, Statistics.estimateY, parse('1')));
  const one = Statistics.ofOne(numbers('1 2'));
  expectError('NothingCalculated', () => Statistics.estimate(one, Statistics.estimateY, parse('1')));
  expectError('NothingCalculated', () => Statistics.estimate(null, Statistics.estimateY, parse('1')));
  expectError('NothingCalculated', () => Statistics.valueOf(one, Statistics.meanY));
});

/**
 * The first two rows p. 37 and 38, the third one p. 40; the others own choice Shown values. The places are those behind
 * the equals sign.
 */
test.each<[number: string, isDeviation: boolean, format: string, places: number, expected: string]>([
  ['11.33333333333', false, 'NORMAL', 12, '11.333333333'],
  ['-18.66637320977', false, 'NORMAL', 12, '-18.66637320'],
  ['1.581138830084', true, 'NORMAL', 11, '1.58113883'],
  ['0.9999999999999', false, 'NORMAL', 12, '0.9999999999'],
  ['0', false, 'NORMAL', 9, '0'],
  ['12345678.5', false, 'NORMAL', 9, '12345678'],
  ['1234567890', false, 'NORMAL', 12, '1234567890'],
  ['1234567890', false, 'NORMAL', 9, '1.23456E9'],
  ['-123456789.5', false, 'NORMAL', 9, '-1.2345E8'],
  ['12345678901.23', false, 'NORMAL', 12, '1.2345678E10'],
  ['0.00001234567890123', false, 'NORMAL', 12, '0.0000123456'],
  ['0.00000001234567', false, 'NORMAL', 9, '1.2345E-8'],
  ['0.0000000001234567', false, 'NORMAL', 12, '1.234567E-10'],
  ['-1.234567E-99', false, 'NORMAL', 9, '-1.23E-99'],
  ['5E99', false, 'NORMAL', 9, '5E99'],
  ['1234567.891234', true, 'NORMAL', 11, '1234567.891'],
  ['-18.66637320977', false, 'NORMAL 2', 12, '-18.67'],
  ['0.001', false, 'NORMAL 2', 9, '0.00'],
  ['1234567890', false, 'NORMAL 2', 9, '1.23E9'],
  ['0.00000000123', false, 'NORMAL 9', 9, '1.2300E-9'],
  ['19.89137166378', true, 'SCI', 11, '1.9891371E1'],
  ['-123456.789', false, 'ENG', 9, '-123.45E3'],
])('%s (S or σ: %s) in %s and %i places is %s', (number, isDeviation, format, places, expected) => {
  const [name = '', decimals] = format.split(' ');
  const notation: Notation = name === 'SCI' ? 'Scientific' : name === 'ENG' ? 'Engineering' : 'Normal';
  const text = StatFormat.of(
    new StatValue('n', parseDecimal(number), isDeviation),
    new NumberFormat(notation, decimals === undefined ? null : Number(decimals)), places);
  expect(text.replaceAll('⁻', '-').replaceAll('ᴇ', 'E')).toBe(expected);
  expect(text.length).toBeLessThanOrEqual(places);
});

/**
 * Measures of the setup screen, with the rows of the display counted below its status line: the rows, the labels, the
 * set items inverted, CALC, and ↑ (p. 35 to 38). Own choice: a line under the chosen item. `sets` are the first inverted
 * column of each row, `line` the first column of the line in the last row, or -1.
 */
test.each<[keys: string, title: string, sets: readonly number[], isOnCalc: boolean, line: number]>([
  ['2nd data 2 ▼ ▼', '1-VAR STATS', [72, 63], true, -1],
  ['2nd data 3 ▼ ▼ ▼', '2-VAR STATS', [72, 96, 63], true, -1],
  ['2nd data 2 ▼ ▶ ▶ enter', '1-VAR STATS', [72, 120], true, -1],
  ['2nd data 2 ▼ ▶ ▶ ▶', '1-VAR STATS', [72, 63], false, 144],
])('the setup screen after %s (%s) has its places', (keys, title, sets, isOnCalc, line) => {
  const expected = newDots();
  drawText(expected, title, 0, 0);
  invert(expected, 0, 0, 88, 12);
  drawText(expected, '↑', 184, 0);
  const hasTwo = title.startsWith('2');
  sets.forEach((set, i) => {
    const top = 13 * (i + 1);
    const isFrequency = i === sets.length - 1;
    if (hasTwo && !isFrequency) {
      drawText(expected, i === 0 ? 'x' : 'y', 10, top);
    }

    drawText(expected, isFrequency ? 'FREQ:' : 'DATA:', 20, top);
    if (isFrequency) {
      drawText(expected, 'ONE', 64, top);
    }

    for (let list = 0; list < 3; list++) {
      drawText(expected, `L${list + 1}`, (isFrequency ? 96 : 72) + (24 * list), top);
    }

    invert(expected, set, top, set === 63 ? 25 : 16, 12);
  });

  drawText(expected, 'CALC', 160, 52);
  if (isOnCalc) {
    invert(expected, 160, 52, 32, 12);
  }

  if (line >= 0) {
    expected[(13 * sets.length) + 11]!.fill(true, line, line + 16);
  }

  const screen = expectDots(expected, keys);
  expect(screen.cursor).toBeNull();
  expect(screen.listMarks).toBe(false);
});

test('own choice Setup screen: the chosen item shows its line also where it is set', () => {
  const { dots } = press(new Ti30xCalculator(), '2nd data 2').screen;
  expect(dots[13 + 10]!.slice(72, 88)).not.toContain(true);
  expect(dots[13 + 11]!.slice(72, 88)).not.toContain(false);
});

/** So 11.333333333 ends at the right edge (p. 37). */
test('x with a bar takes one place in StatVars and in an entry (p. 35)', () => {
  const calculator = press(
    new Ti30xCalculator(), 'data 12 ▼ 13 ▼ 10 ▼ 11 ▼ ▶ 1 ▼ .5 ▼ 1 ▼ .5 enter 2nd data 2 ▼ ▶ ▶ enter enter');
  const expected = new Picture(screenWidth, screenHeight);
  DotFont.large.drawText(expected, `2:${DotFont.meanInOnePlace}=11.333333333`, 0, lineHeight * 2);
  expect(drawDots(calculator.screen.dots, 32, 48)).toBe(drawDots(expected.dots, 32, 48));

  press(calculator, '2');
  expect(calculator.screen.cursor!.left).toBe(12);
});

test('INV-3: each calculator keeps its own statistics', () => {
  const first = check('G p. 35', 'data 7 enter 2nd data 2 ▼ ▼ enter 1 enter [n|1]');
  check('G p. 62', '2nd data 1 <Error; Calculate; 1-Var,2-Var Stat; or a regression.>');
  checkOn(first, 'G p. 36', '2nd data 1 1 enter [n|1]');
});
