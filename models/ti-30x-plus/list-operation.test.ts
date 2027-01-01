import { describe, expect, test } from 'vitest';
import { DataEditor } from './data-editor';
import { DotFont } from './dot-font';
import { Evaluator } from './evaluator';
import { EntrySymbol, Row } from './items';
import { ListFormula } from './list-formula';
import { ListOperation } from './list-operation';
import { drawNarrow, drawStore, expectDots, invert, newDots, underline } from './page-dots';
import { RandomSequence } from './random-sequence';
import { Rational } from './rational';
import type { Dots } from './screen';
import { check, checkOn, press } from './shared-cases';
import { expectError } from './test-values';
import { Ti30xException } from './ti30x-error';
import { Ti30xResult } from './ti30x-result';
import { Value } from './value';

/**
 * REQ-16: the menu OPS, where the shared file is too short, and its pages in dots (sections OPS, Measures of OPS, and Own
 * choices of story 20 of ti30x-behaviour.md). The rows here are 8 below those of the display, which has the status line.
 */

test('own choice Sorting: by the values, stable in both directions, and exact forms stay', () => {
  const list = [
    resultOf(Value.exact(Rational.create(3n, 2n))), resultOf(Value.ofPi(Rational.one)),
    resultOf(Value.decimal(Rational.create(3n, 2n))), resultOf(Value.exact(Rational.fromInteger(-7))),
  ];
  const sorted = (isDescending: boolean) =>
    ListOperation.sort(list, isDescending).map((element) => list.indexOf(element));

  expect(sorted(false)).toEqual([3, 0, 2, 1]);
  expect(sorted(true)).toEqual([1, 0, 2, 3]);
  expect(ListOperation.sort([], true)).toEqual([]);
});

test('own choice Sum: exact where + allows it; an empty list gives List Dimension (G p. 64)', () => {
  const quarter = resultOf(Value.exact(Rational.create(1n, 4n)));
  const sum = ListOperation.sum([quarter, quarter, quarter]);

  expect(sum.isExact).toBe(true);
  expect(`${sum.answer.number}`).toBe('3/4');
  expect(ListOperation.sum([quarter, resultOf(Value.decimal(Rational.create(1n, 3n)))]).isExact).toBe(false);
  expectError('ListDimension', () => ListOperation.sum([]));
});

describe('own choices Values of a sequence and The build added: the number of elements comes from a division, for each kind '
  + 'of value; G p. 64: 1 to 50 elements', () => {
  test.each([
    ['1', '5 0', '1', 50],
    ['1', '5 1', '1', 0],
    ['2', '1', '1', 0],
    ['1', '2', '⁻ 1', 0],
    ['1', '1', '⁻ 1', 1],
    ['0', '1', '0 . 1', 11],
    ['0', '1', '1 ÷ 3', 4],
    ['0', 'π', 'π ⁄ 7', 8],
    ['√( 2 )', '4 √( 2 )', '√( 2 )', 4],
    ['√( 2 )', 'π', '1', 2],
    ['⁻ 9 E 9 9', '9 E 9 9', '1 E ⁻ 9 9', 0],
  ])('%s to %s by %s: %i', (start, end, step, count) => {
    let evaluated = 0;
    const fields = [rowOf('x'), rowOf(start), rowOf(end), rowOf(step)];
    const fill = () => ListOperation.sequence(fields, (field, x) => {
      evaluated += x === null ? 0 : 1;
      return evaluate(field, x);
    });

    if (count === 0) {
      expectError('ListDimension', fill);
    } else {
      expect(fill()).toHaveLength(count);
    }

    // List Dimension comes before any term.
    expect(evaluated).toBe(count);
  });
});

test('own choice Values of a sequence: START, END, and STEP SIZE are evaluated once, EXPR for each element', () => {
  const calculator = check(
    'Own choice: Values of a sequence: rand',
    'data data ◀ 3 enter ▼ 2nd random 1 ▼ 1 ▼ 2 ▼ 1 ▼ enter ▼ {DEG L1 L2 L3}');
  const second = calculator.screen.lines.at(-1)!;
  press(calculator, '▲');
  expect(calculator.screen.lines.at(-1)!.split('=')[1]).not.toBe(second.split('=')[1]);
  checkOn(calculator, 'Own choice: Values of a sequence', '▼ ▼ [L1(3)=]');
});

test('own choice Lists that follow: a new list is one change, and a protected list stays', () => {
  let calculated = 0;
  const data: DataEditor = new DataEditor((formula) => {
    calculated++;
    return [...data.lists[formula.lists[0]!]!];
  });
  data.moveRight();
  data.setFormula(new ListFormula(rowOf('L1')));
  calculated = 0;

  const one = resultOf(Value.exact(Rational.one));
  data.replace(0, () => [one, one, one]);
  expect(calculated).toBe(1);
  expect(data.lists[1]).toHaveLength(3);
  expect([data.list, data.place]).toEqual([0, 0]);

  expectError('Formula', () => data.replace(1, () => {
    throw new Error('The check comes first.');
  }));
  expectError('Domain', () => data.replace(0, () => {
    throw new Ti30xException('Domain');
  }));
  expect(data.lists[0]).toHaveLength(3);
  expect(calculated).toBe(1);
});

test('INV-3: each calculator has its own page', () => {
  check('Own choice: Setup screens of OPS', 'data data ◀ 4 ▶ enter <SUM LIST ↑; SUM LIST: L1 [L2] L3; ›CALC>');
  check('Own choice: Setup screens of OPS', 'data data ◀ 4 <SUM LIST ↑; SUM LIST: ›[L1] L2 L3; CALC>');
});

test('own choice Setup screens of OPS: 2nd [reset] 2 from a field drops the page too', () => {
  check('Own choice: Reset', 'data data ◀ 3 enter 5 2nd 0 2 clear data <›-------|-------|-------; ||; ||; ||; L1(1)=>');
});

test('Measures: page 1 of SEQUENCE FILL', () => {
  const expected = newDots();
  drawNarrow(expected, 'SEQUENCE FILL', 0, 0);
  invert(expected, 0, 0, 101, 12);
  drawNarrow(expected, '↑', 184, 0);
  drawNarrow(expected, 'FILL LIST:', 5, 13);
  drawLists(expected, 82, 2);
  drawNarrow(expected, '1≤dim(list)≤50', 0, 52);
  underline(expected, 0, 63, 112);
  drawNarrow(expected, '↓', 184, 52);
  expectDots(expected, 'data data ◀ 3 ▶ ▶ enter');
});

test('Measures: page 2 of SEQUENCE FILL, with SEQUENCE FILL inverted at the columns 90 to 191', () => {
  const expected = newDots();
  drawFields(expected, 'πx', '1', '4', '1');
  drawNarrow(expected, 'SEQUENCE FILL', 91, 52);
  invert(expected, 90, 52, 102, 12);
  const screen = expectDots(expected, 'data data ◀ 3 enter ▼ π x enter 1 enter 4 enter 1 enter');
  expect(screen.cursor).toBeNull();
  expect(screen.listMarks).toBe(false);
});

test('own choice Fields of a sequence: the cursor at the start of an untouched text, and behind a typed one', () => {
  let expected = newDots();
  drawFields(expected, '', '1', '1', '1');
  drawNarrow(expected, 'SEQUENCE FILL', 91, 52);
  expect(expectDots(expected, 'data data ◀ 3 enter ▼ ▼ ▼').cursor).toMatchObject({ left: 72, top: 26 });

  expected = newDots();
  drawFields(expected, '', '1', '123', '1');
  drawNarrow(expected, 'SEQUENCE FILL', 91, 52);
  expect(expectDots(expected, 'data data ◀ 3 enter ▼ ▼ ▼ 123').cursor).toMatchObject({ left: 96, top: 26 });
});

test('own choice Fields of a sequence: a long text scrolls while it is chosen, and is cut off with ▸ otherwise', () => {
  let expected = newDots();
  drawFields(expected, '5678901234567', '1', '1', '1');
  drawNarrow(expected, 'SEQUENCE FILL', 91, 52);
  const screen = expectDots(expected, 'data data ◀ 3 enter ▼ 12345678901234567');
  expect(screen.cursor).toMatchObject({ left: 176, top: 0 });

  expected = newDots();
  drawFields(expected, '1234567890123▸', '1', '1', '1');
  drawNarrow(expected, 'SEQUENCE FILL', 91, 52);
  expectDots(expected, 'data data ◀ 3 enter ▼ 12345678901234567 ▼');
});

describe('Measures: SUM LIST, and own choice Sorting: the sorts have its places', () => {
  test.each([
    ['4', 'SUM LIST', 'SUM LIST:', 8, 'CALC'],
    ['1', 'SORT SM-LG', 'SORT LIST:', 0, 'SORT'],
    ['2', 'SORT LG-SM', 'SORT LIST:', 0, 'SORT'],
  ])('%s: %s', (item, title, label, left, action) => {
    const expected = newDots();
    drawNarrow(expected, title, 0, 0);
    invert(expected, 0, 0, (8 * title.length) - 3, 12);
    drawNarrow(expected, '↑', 184, 0);
    drawNarrow(expected, label, left, 13);
    drawLists(expected, 77, 1);
    drawNarrow(expected, action, 160, 52);
    invert(expected, 160, 52, 32, 12);
    expectDots(expected, `data data ◀ ${item} ▶ enter`);
  });
});

test('Measures: after CALC, as p. 41 shows it, with … at the columns 184 to 188', () => {
  const expected = newDots();
  drawTotal(expected, '0.0758915335');
  drawNarrow(expected, '…', 183, 13);
  invert(expected, 120, 26, 8, 12);
  drawNarrow(expected, 'DONE', 160, 52);
  invert(expected, 159, 52, 33, 12);
  expectDots(
    expected,
    'data 4.230370987868 EE (−) 5 ▼ .004854350708579 ▼ .07099487911296 enter data ◀ 4 enter enter ▶ ▶ ▶ ▶ enter');
  expect([...expected[21]!.keys()].filter((x) => x >= 180 && expected[21]![x])).toEqual([184, 186, 188]);
});

test('own choice Setup screens of OPS: a line under an item shows the chosen place', () => {
  const expected = newDots();
  drawTotal(expected, '7');
  invert(expected, 52, 26, 16, 12);
  underline(expected, 76, 37, 8);
  drawNarrow(expected, 'DONE', 160, 52);
  expectDots(expected, 'data 7 enter data ◀ 4 enter enter ▶');
});

test.each(['≤', '…', '↑', '↓', '▸'])('each character of the pages is drawn, ≤ of our own font for p. 64: %s', (character) => {
  const glyph = Array.from({ length: DotFont.glyphRows }, (_, row) =>
    Array.from({ length: DotFont.glyphColumns }, (__, column) => DotFont.isSet(character, column, row)));
  expect(glyph.flat()).toContain(true);
});

function drawFields(dots: Dots, ...texts: readonly string[]): void {
  const names: [name: string, left: number][] = [['EXPR IN x', 0], ['START x', 14], ['END x', 30], ['STEP SIZE', 0]];
  for (const [i, [name, left]] of names.entries()) {
    drawNarrow(dots, name, left, 13 * i);
    drawNarrow(dots, ':', 67, 13 * i);
    drawNarrow(dots, texts[i]!, 72, 13 * i);
  }

  drawNarrow(dots, '↑', 184, 0);
}

function drawTotal(dots: Dots, sum: string): void {
  drawNarrow(dots, 'SUM LIST', 0, 0);
  invert(dots, 0, 0, 61, 12);
  drawNarrow(dots, '↑', 184, 0);
  drawNarrow(dots, 'SUM OF LIST=', 0, 13);
  drawNarrow(dots, sum, 91, 13);
  drawStore(dots);
}

/** L1, L2, and L3 in steps of 24 dots, one of them inverted over 16. */
function drawLists(dots: Dots, left: number, set: number): void {
  for (let list = 0; list < 3; list++) {
    drawNarrow(dots, `L${list + 1}`, left + (24 * list), 13);
  }

  invert(dots, left + (24 * set), 13, 16, 12);
}

function rowOf(text: string): Row {
  return new Row(...text.split(' ').map((part) => new EntrySymbol(part)));
}

function resultOf(value: Value): Ti30xResult {
  return Ti30xResult.choose(value, true, false);
}

function evaluate(field: Row, x: Value | null): Ti30xResult {
  const zero = Value.exact(Rational.zero);
  return Evaluator.evaluate(field, zero, () => x ?? zero, 'Degree', new RandomSequence(0n)).result;
}
