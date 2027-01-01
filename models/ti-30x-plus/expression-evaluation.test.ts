import { expect, test } from 'vitest';
import { Entry } from './entry';
import { drawDots, drawLarge, drawNarrow, expectDots, invert, newDots } from './page-dots';
import { statusHeight } from './screen';
import { check, press } from './shared-cases';
import { Ti30xCalculator } from './ti30x-calculator';

/**
 * REQ-33: where 2nd [expr-eval] does nothing, the limit of a value, and the dots of the page and of a question (sections
 * Measures of the expression evaluation and Own choices of story 23 of ti30x-behaviour.md). The rows here are 8 below those
 * of the display, which has the status line.
 */

const open = '2nd expr-eval';

test.each([
  'data',
  'data 5',
  'table 1 x',
  'table 1 x enter enter',
  'table 1 x enter enter ▼ ▼ ▼ enter',
  '2nd data 1',
  'math',
  '2nd recall',
  'table',
  '2nd set op × 2',
  '2nd expr-eval 5',
  '2nd expr-eval x enter',
])('Own choice Where the key works: in the data editor, on the pages, in the table, and in menus, it does nothing: %s', (keys) => {
  const calculator = press(new Ti30xCalculator(), keys);
  const before = calculator.screen;
  press(calculator, open);

  expect(calculator.screen.lines).toEqual(before.lines);
  expect(drawDots(calculator.screen.dots)).toBe(drawDots(before.dots));
});

test('Own choice Question: a value has the room of an entry, 300 symbols; one more key makes the cursor chequered', () => {
  check('Own choice: Question', `${open} clear x enter clear ${'1'.repeat(Entry.largestSize)} {DEG} 1 {DEG FULL}`);
});

test('p. 54: Expr= takes five places, the hint the third line with its 16 places, ↓ the columns 185 to 190 down to row 70; '
  + 'a question takes two places, with ↑ at the top of the first line', () => {
  let expected = newDots();
  drawLarge(expected, 'Expr=', 0, 0);
  drawLarge(expected, 'Enter Expression', 0, 32);
  drawNarrow(expected, '↓', 184, 54);
  const screen = expectDots(expected, open);
  expect(screen.cursor).toMatchObject({ left: 60, top: 0 });
  expect(screen.dots[70 - statusHeight]![187]).toBe(true);

  expected = newDots();
  drawLarge(expected, 'Expr=2x+z', 0, 0);
  drawNarrow(expected, '↓', 184, 54);
  expect(expectDots(expected, `${open} 2 x + x x x`).cursor!.left).toBe(108);

  expected = newDots();
  drawLarge(expected, 'x=0', 0, 0);
  drawNarrow(expected, '↑', 184, -1);
  drawNarrow(expected, '↓', 184, 54);
  expect(expectDots(expected, `${open} 2 x enter`).cursor!.left).toBe(36);

  // Own choice Page: as on the page op=, ▸ ends a wide text.
  expected = newDots();
  drawLarge(expected, 'Expr=123456789▸', 0, 0);
  drawNarrow(expected, '↓', 184, 54);
  expectDots(expected, `${open} 123456789012345 2nd ◀`);
});

test('Own choice Same as enter: the result stands in the history, and ▲ marks it as that of an entry', () => {
  const expected = newDots();
  drawLarge(expected, '2+3', 0, 0);
  drawLarge(expected, '5', 180, 0);
  invert(expected, 180, 0, 12, 16);
  expect(expectDots(expected, `${open} 2 + 3 enter ▲`).cursor).toBeNull();
});
