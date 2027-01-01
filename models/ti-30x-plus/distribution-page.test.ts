import { describe, expect, test } from 'vitest';
import { type DistributionKind, DistributionSetup } from './distribution-setup';
import { DotFont } from './dot-font';
import { Evaluator } from './evaluator';
import { EntrySymbol, Row } from './items';
import {
  drawNarrow, drawStore, expectDots, invert, newDots, underline,
} from './page-dots';
import { RandomSequence } from './random-sequence';
import { Rational } from './rational';
import type { Dots } from './screen';
import { check } from './shared-cases';
import { parseDecimal } from './test-values';
import type { Ti30xResult } from './ti30x-result';
import { Value } from './value';

/**
 * REQ-17: the pages of DISTR in dots, and what the shared file cannot check (sections Distributions, Measures of the
 * distributions, and Own choices of story 19 of ti30x-behaviour.md). The rows here are 8 below those of the display, which
 * has the status line.
 */

const open = '2nd data ▶ ';

describe('the rows of the table Values with several values of x: here all 13 digits of each element', () => {
  test.each<[kind: DistributionKind, range: number, expected: string]>([
    ['BinomialPdf', 1, '4.230370987868E-5 0.004854350708579 0.07099487911296'],
    ['BinomialCdf', 1, '4.734497069203E-5 0.006465875352035 0.1275212461472'],
    ['BinomialPdf', 2, '0.0625 0.25 0.375 0.25 0.0625'],
    ['BinomialCdf', 2, '0.0625 0.3125 0.6875 0.9375 1'],
  ])('%s, item %i', (kind, range, expected) => {
    // ALL has 4 trials with 0.5, LIST 20 trials with 0.6.
    const setup = new DistributionSetup(kind);
    for (let i = 0; i < range; i++) {
      setup.moveRight();
    }

    setup.moveDown();
    setup.field!.text = rowOf(range === 2 ? '4' : '2 0');
    setup.moveDown();
    setup.field!.text = rowOf(range === 2 ? '. 5' : '. 6');
    const source = [3, 6, 9].map((x) => evaluate(rowOf(`${x}`)));

    const values = setup.calculate([source, [], []], evaluate);

    expect(values.map((value) => `${value.answer.number}`)).toEqual(expected.split(' ').map((text) => `${parseDecimal(text)}`));
    expect(values.every((value) => value.answer.isDecimal)).toBe(true);
    expect(setup.targetList).toBe(1);
  });
});

test('Measures: the first page, with LIST inverted at the columns 79 to 110', () => {
  const expected = newDots();
  drawTitle(expected, 'Binomialpdf', 84);
  drawNarrow(expected, 'x:', 0, 13);
  drawNarrow(expected, 'SINGLE', 23, 13);
  drawNarrow(expected, 'LIST', 79, 13);
  drawNarrow(expected, 'ALL', 119, 13);
  invert(expected, 79, 13, 32, 12);
  drawNarrow(expected, '↓', 184, 52);
  expectDots(expected, `${open}4 ▶`);
});

test('Measures: the fields begin at the column 0, and the text follows the equals sign', () => {
  const expected = newDots();
  drawTitle(expected, 'Binomialpdf LIST', 124);
  drawNarrow(expected, 'TRIALS=n=20', 0, 13);

  // As in the edit line, a point in a field takes a whole place, with its dots in the middle.
  drawNarrow(expected, 'p(SUCCESS)=0', 0, 26);
  drawNarrow(expected, '.', 97, 26);
  drawNarrow(expected, '6', 104, 26);
  drawNarrow(expected, '↓', 184, 52);
  const screen = expectDots(expected, `${open}4 ▶ enter 20 ▼ 0.6`);
  expect(screen.cursor).toMatchObject({ left: 112, top: 26 });
});

test('Measures: xLIST at the column 17, SAVE TO at 1, the lists at 70, 94, and 118, and CALC at 160 to 191', () => {
  const expected = newDots();
  drawTitle(expected, 'Binomialpdf LIST', 124);
  drawNarrow(expected, 'xLIST:', 17, 13);
  drawLists(expected, 13, 0);
  drawNarrow(expected, 'SAVE TO:', 1, 26);
  drawLists(expected, 26, 1);
  drawNarrow(expected, 'CALC', 160, 52);
  invert(expected, 160, 52, 32, 12);
  expectDots(expected, `${open}4 ▶ enter 20 ▼ 0.6 enter ▼ ▼`);
});

test('Own choices Pages and Moving: with ALL, SAVE TO stands alone; a line shows the chosen place', () => {
  const expected = newDots();
  drawTitle(expected, 'Binomialcdf ALL', 116);
  drawNarrow(expected, 'SAVE TO:', 1, 13);
  drawLists(expected, 13, 1);
  underline(expected, 118, 24, 16);
  drawNarrow(expected, 'CALC', 160, 52);
  expectDots(expected, `${open}5 ▶ ▶ ▼ ▼ ▼ ▶`);
});

test('Own choice Pages: three fields, and no ↓ on a last page; the untouched field has its cursor at the start', () => {
  const expected = newDots();
  drawTitle(expected, 'Normalpdf', 70);
  drawNarrow(expected, 'x=', 0, 13);
  drawNarrow(expected, 'mu=0', 0, 26);
  drawNarrow(expected, 'sigma=1', 0, 39);
  drawNarrow(expected, 'CALC', 160, 52);
  const screen = expectDots(expected, `${open}1`);
  expect(screen.cursor).toMatchObject({ left: 16, top: 13 });
  expect(screen.listMarks).toBe(false);
});

test('Own choice Fields: a long text is cut off with ▸ before the column 184, and scrolls while it is chosen', () => {
  let expected = newDots();
  drawTitle(expected, 'Binomialpdf SINGLE', 140);
  drawNarrow(expected, 'TRIALS=n=', 0, 13);
  drawNarrow(expected, 'p(SUCCESS)=23456789012', 0, 26);
  drawNarrow(expected, '↓', 184, 52);
  const screen = expectDots(expected, `${open}4 ▼ ▼ 123456789012`);
  expect(screen.cursor).toMatchObject({ left: 176, top: 26 });

  expected = newDots();
  drawTitle(expected, 'Binomialpdf SINGLE', 140);
  drawNarrow(expected, 'TRIALS=n=', 0, 13);
  drawNarrow(expected, 'p(SUCCESS)=12345678901▸', 0, 26);
  drawNarrow(expected, '↓', 184, 52);
  expectDots(expected, `${open}4 ▼ ▼ 1234567890123 ▲`);
});

describe('Own choice One value: as SUM LIST after CALC, with all 13 digits', () => {
  test.each([
    ['1 1 ▼ ▼ ▼', 'Normalpdf', 70, '0.2419707245191', 48],
    ['4 ▼ 20 ▼ .6 ▼ 3 ▼', 'Binomialpdf SINGLE', 140, '4.230370987868ᴇ⁻5', 48],
    ['2 ▼ ▼ 10 ▼ ▼', 'Normalcdf', 70, '7.619853024161ᴇ⁻24', 48],
    ['3 .1 ▼ ▼ 1 EE (−) 20 ▼', 'invNormal', 69, '⁻1.281551565545ᴇ⁻20', 44],
  ])('%s: %s', (keys, title, width, value, left) => {
    const expected = newDots();
    drawTitle(expected, title, width);
    drawNarrow(expected, 'VALUE=', 0, 13);
    drawNarrow(expected, value, left, 13);
    drawStore(expected);
    invert(expected, 52, 26, 16, 12);

    // The line under the chosen item, with a free row above it.
    expected[36]!.fill(false, 52, 68);
    expected[37]!.fill(true, 52, 68);

    drawNarrow(expected, 'DONE', 160, 52);
    expectDots(expected, `${open}${keys} enter`);
  });
});

test('INV-3: each calculator has its own pages, and a reset from a field drops them', () => {
  check('Own choice: Opening', `${open}6 ▶ enter 5 <Poissonpdf LIST ↑; ›mu=5 ↓>`);
  check('Own choice: Opening', `${open}6 <Poissonpdf ↑; x: ›[SINGLE] LIST ↓> enter <Poissonpdf SINGLE ↑; ›mu=1 ↓>`);
  check('Own choice: Fields', `1 + ${open}1 5 2nd 0 2 clear <>`);
});

test('the messages of p. 62 to 65 need > of our own font', () => {
  expect(DotFont.canDraw('>')).toBe(true);
});

/** In a title, i has 7 dots, l 6, and every other character 8, also a blank. */
function drawTitle(dots: Dots, title: string, width: number): void {
  let left = 0;
  for (const character of title) {
    drawNarrow(dots, character, left, 0);
    left += character === 'i' ? 7 : character === 'l' ? 6 : 8;
  }

  expect(left).toBe(width);
  invert(dots, 0, 0, width, 12);
  drawNarrow(dots, '↑', 184, 0);
}

function drawLists(dots: Dots, top: number, set: number): void {
  for (let list = 0; list < 3; list++) {
    drawNarrow(dots, `L${list + 1}`, 70 + (24 * list), top);
  }

  invert(dots, 70 + (24 * set), top, 16, 12);
}

function rowOf(text: string): Row {
  return new Row(...text.split(' ').map((part) => new EntrySymbol(part)));
}

function evaluate(field: Row): Ti30xResult {
  const zero = Value.exact(Rational.zero);
  return Evaluator.evaluate(field, zero, () => zero, 'Degree', new RandomSequence(0n)).result;
}
