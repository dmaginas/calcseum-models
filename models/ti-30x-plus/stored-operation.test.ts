import { expect, test } from 'vitest';
import * as ClassicForm from './classic-form';
import { Evaluator } from './evaluator';
import {
  EntrySymbol, FractionTemplate, isText, type Item, MixedTemplate, PowerTemplate, ReciprocalTemplate, RootTemplate, Row,
  Texts,
} from './items';
import type { AngleUnit } from './number-format';
import { drawLarge, drawNarrow, expectDots, invert, newDots } from './page-dots';
import { RandomSequence } from './random-sequence';
import { Rational } from './rational';
import { statusHeight } from './screen';
import { check, checkOn, press, readNewestPair } from './shared-cases';
import * as StoredOperation from './stored-operation';
import { Ti30xCalculator } from './ti30x-calculator';
import { Ti30xException } from './ti30x-error';
import { Ti30xNumber } from './ti30x-number';
import { Ti30xResult } from './ti30x-result';
import { Value } from './value';

/**
 * REQ-19: the last result before the operation, the limits, and the dots of the screens (sections Measures of the
 * stored operation and Own choices of story 21 of ti30x-behaviour.md). The rows here are 8 below those of the display,
 * which has the status line.
 */

const store = '2nd set op';

const symbol = (text: string) => new EntrySymbol(text);

/** A row of items; each character of a text is a symbol. */
const rowOf = (...parts: readonly (string | Item)[]): Row =>
  new Row(...parts.flatMap((part) => (typeof part === 'string' ? [...part].map(symbol) : [part.clone()])));

const root = (radicand: string) => new RootTemplate(null, rowOf(radicand));
const fraction = (numerator: string, denominator: string) => new FractionTemplate(rowOf(numerator), rowOf(denominator));

/** Entries whose results have all the forms that a line can show. */
const entries: readonly Row[] = [
  rowOf('11'),
  rowOf('⁻5'),
  rowOf('1+', root('2')),
  rowOf(root('8')),
  rowOf('⁻', root('2')),
  rowOf('5π'),
  rowOf('⁻5π÷3+', fraction('0', '1')),
  rowOf(fraction('3', '4')),
  rowOf('⁻', fraction('3', '4')),
  rowOf('(1+', root('2'), ')×', fraction('1', '2')),
  rowOf(fraction('9', '2'), symbol(Texts.convertToMixed)),
  rowOf('⁻', fraction('9', '2'), symbol(Texts.convertToMixed)),
  rowOf('12', symbol(Texts.convertToFactors)),
  rowOf('8', symbol(Texts.convertToFactors)),
  rowOf('1.5', symbol(Texts.convertToDms)),
  rowOf('⁻1.5', symbol(Texts.convertToDms)),
];

/** Operations that start with each kind of item. */
const operations: readonly Row[] = [
  rowOf('+1'), rowOf('−1'), rowOf('×2'), rowOf('÷2'), rowOf('²'), rowOf('%'), rowOf('!'), rowOf('°'), rowOf('ʳ'),
  rowOf(new PowerTemplate(rowOf('2'))), rowOf(new PowerTemplate(rowOf('2')), '²'), rowOf(symbol(Texts.reciprocal)),
  rowOf(symbol(Texts.combinations), '2'), rowOf(symbol(Texts.or), '2'), rowOf(symbol(Texts.nand), '2'), rowOf('2'),
  rowOf('.5'), rowOf('E3'), rowOf('(3)'), rowOf('π'), rowOf('⁻3'), rowOf('x'),
  rowOf(root('2')), rowOf(fraction('1', '2')), rowOf(new MixedTemplate(rowOf('3'), rowOf('1'), rowOf('2'))),
  rowOf(new RootTemplate(rowOf('3'), rowOf('8'))), rowOf(new ReciprocalTemplate(rowOf('4'))),
  rowOf(symbol('sin('), '30'),
  rowOf('^2'), rowOf('⁄2'), rowOf(symbol(Texts.root), '8'), rowOf('␣1⁄2'), rowOf(symbol(Texts.toggle)),
  rowOf(symbol(Texts.convert)),
];

function evaluate(entry: Row, answer: Value, unit: AngleUnit): Ti30xResult | null {
  try {
    const three = Value.exact(Rational.fromInteger(3));
    return Evaluator.evaluate(entry, answer, () => three, unit, new RandomSequence(0n)).result;
  } catch (error) {
    if (error instanceof Ti30xException) {
      return null;
    }

    throw error;
  }
}

/** 7 digits, because ▸DMS rounds what the line shows. */
function digitsOf(row: Row, answer: Value, unit: AngleUnit): string {
  const result = evaluate(row, answer, unit);
  return result === null
    ? 'Error'
    : Ti30xResult.formatDecimal(Ti30xNumber.roundTo(result.value.number, 7).toRational());
}

/**
 * Own choice Applying to the last result: the line with the shown result has the value of the calculation with `ans`,
 * in both modes, also with a result of the other one, and its parentheses are only where they are needed.
 */
test('the shown result keeps the value', () => {
  const problems: string[] = [];

  // Lines with parentheses, and those that give another value without them in at least one unit: ° changes nothing in
  // DEGREE and ʳ nothing in RADIAN.
  const enclosedLines = new Set<string>();
  const needed = new Set<string>();
  for (const unit of ['Degree', 'Radian'] as const) {
    for (const entry of entries) {
      const result = evaluate(entry, Value.exact(Rational.zero), unit)!;
      for (const shown of [result.shown, ClassicForm.of(result.shown)]) {
        for (const operation of operations) {
          const withAnswer = StoredOperation.append(rowOf(symbol(Texts.answer)), operation);
          const expected = digitsOf(withAnswer, result.answer, unit);
          const enclosed = StoredOperation.enclose(shown, operation.at(0));
          const line = StoredOperation.append(enclosed, operation);
          for (const row of [line, ClassicForm.of(line)]) {
            const actual = digitsOf(row, result.answer, unit);
            if (actual !== expected) {
              problems.push(`${row.toText()} gives ${actual}, not ${expected} in ${unit}`);
            }
          }

          // 1+√2␣1⁄2 is right only because all of its signs are +.
          if (enclosed.count > shown.count && !isText(operation.at(0), Texts.mixedSpace)) {
            enclosedLines.add(line.toText());
            if (expected === 'Error'
              || digitsOf(StoredOperation.append(shown, operation), result.answer, unit) !== expected) {
              needed.add(line.toText());
            }
          }
        }
      }
    }
  }

  problems.push(...[...enclosedLines].filter((line) => !needed.has(line))
    .map((line) => `${line} needs no parentheses`));
  expect(needed.size).toBeGreaterThan(0);
  expect(problems).toEqual([]);
}, 60_000);

/** Own choice Errors: 299 symbols and five more are too long, and clear shows the entry as it was. */
test('a line that is too long keeps the entry', () => {
  const calculator = new Ti30xCalculator();
  const digits = '0'.repeat(299);
  checkOn(
    calculator, '299 symbols',
    `${store} × 2 + 3 enter ${digits} 2nd op <Error; Expression; is too long; > clear [${digits}]`);
  checkOn(calculator, 'Room for one', `${store} clear x² enter 2nd op [${digits}²|n=1 0]`);
});

/** Own choice Errors: the shown digits count too, 1234567890+1+…, and after the error the line is empty again. */
test('a shown result that is too long keeps the empty line', () => {
  check(
    'Own choice: Errors',
    `1234567890 enter ${store} ${'+ 1 '.repeat(149)} enter 2nd op <Error; Expression; is too long; > clear `
      + '<1234567890; |1234567890; >');
});

/** Own choice Counter and History: the oldest of 37 lines goes, and the counter goes on. */
test('the counter goes on when the history is full', () => {
  const calculator = new Ti30xCalculator();
  press(calculator, `${store} + 1 enter 0 ${'2nd op '.repeat(Ti30xCalculator.historyLength + 1)}`);
  expect(readNewestPair(calculator.screen)).toBe('37+1|n=38 38');

  // The first line, 0+1, is gone.
  press(calculator, '▲ '.repeat(2 * Ti30xCalculator.historyLength));
  expect(calculator.screen.lines[0]).toBe('1+1|n=2 2');
});

/** p. 44: the name takes three places, the hint the lines 3 and 4 from the first place on, ↓ the columns 185 to 190. */
test('the page stands as measured', () => {
  let expected = newDots();
  drawLarge(expected, 'op=', 0, 0);
  drawLarge(expected, 'Enter operation.', 0, 32);
  drawLarge(expected, 'Set op:[enter]', 0, 48);
  drawNarrow(expected, '↓', 184, 54);
  const screen = expectDots(expected, store);
  expect([screen.cursor!.left, screen.cursor!.top]).toEqual([36, 0]);
  expect(screen.dots[70 - statusHeight]![187]).toBe(true);

  expected = newDots();
  drawLarge(expected, 'op=*2+3', 0, 0);
  drawNarrow(expected, '↓', 184, 54);
  expect(expectDots(expected, `${store} × 2 + 3`).cursor!.left).toBe(84);

  // Own choice Page: as on the pages of the functions, ▸ ends a wide text.
  expected = newDots();
  drawLarge(expected, 'op=+1234567890▸', 0, 0);
  drawNarrow(expected, '↓', 184, 54);
  expectDots(expected, `${store} + 123456789012345 2nd ◀`);
});

/** p. 44: three centred lines, the two last ones at the rows 32 and 48 of the display. */
test('the message stands as measured', () => {
  const expected = newDots();
  drawLarge(expected, 'Operation set!', 12, 0);
  drawLarge(expected, '[2nd][op] pastes', 0, 24);
  drawLarge(expected, 'to Home Screen.', 6, 40);
  expect(expectDots(expected, `${store} × 2 enter`).cursor).toBeNull();
});

/** p. 44, 45: n=1 takes the columns 132 to 155 before two digits, and ends in their row; four lines fill the screen. */
test('the counter stands as measured', () => {
  const keys = `${store} × 2 + 3 enter 4 2nd op`;
  let expected = newDots();
  drawLarge(expected, '4*2+3', 0, 0);
  drawNarrow(expected, 'n=1', 132, 6);
  drawLarge(expected, '11', 168, 0);
  expect(expectDots(expected, keys).cursor).toBeNull();

  // Own choice History: the mark covers the result alone, and the empty line is there again.
  invert(expected, 168, 0, 24, 16);
  expectDots(expected, `${keys} ▲`);

  expected = newDots();
  const lines = [
    ['140+35', 'n=5', '175'], ['175+35', 'n=6', '210'], ['210+35', 'n=7', '245'], ['245+35', 'n=8', '280'],
  ] as const;
  for (const [index, [entry, counter, result]] of lines.entries()) {
    drawLarge(expected, entry, 0, 16 * index);
    drawNarrow(expected, counter, 120, (16 * index) + 6);
    drawLarge(expected, result, 156, 16 * index);
  }

  const screen = expectDots(expected, `${store} + 35 enter 0 ${'2nd op '.repeat(8)}`);
  expect(screen.moreAbove).toBe(true);
  expect(screen.moreBelow).toBe(false);
});

/** Own choice Room: counter, free place, and result need two free places behind the entry, and at most a whole line. */
test.each([
  ['+ 0', '1234567', '<1234567+0; |n=1 1234567>'],
  ['+ 0', '12345', '<12345+0; |n=1 12345>'],
  ['+ 0', '1234', '<1234+0|n=1 1234>'],
  ['÷ 7 EE 30', '(−) 1', '<⁻1/7E30; |-1.428571429E-31>'],
  ['÷ 7', '1', '<1/7; |n=1 0.142857143>'],
])('the operation %s after %s shows %s', (operation, entry, screen) => {
  check('Own choice: Room', `${store} ${operation} enter ${entry} 2nd op ${screen}`);
});
