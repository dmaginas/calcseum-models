import { expect, test } from 'vitest';
import { drawLarge, drawNarrow, expectDots, invert, newDots, underline } from './page-dots';
import { type Dots, screenHeight, statusHeight } from './screen';
import { press } from './shared-cases';
import { Ti30xCalculator } from './ti30x-calculator';

/**
 * REQ-18: the pages of the functions, TABLE SETUP, and the table in dots (section Measures of the function table and Own
 * choices of story 4 of ti30x-behaviour.md). The rows here are 8 below those of the display, which has the status line.
 */

const parabola = 'table 1 x ( 36 − x )';

test('the name takes the first five of the 16 places; ↑ begins in row 9 of the display, ↓ ends in row 70', () => {
  const expected = newDots();
  drawLarge(expected, 'f(x)=x(36-x)', 0, 0);
  drawArrows(expected);
  const screen = expectDots(expected, parabola);
  expect(screen.cursor).toMatchObject({ left: 144, top: 0 });
  expect(screen.dots[9 - statusHeight]![187]).toBe(true);
  expect(screen.dots[70 - statusHeight]![187]).toBe(true);
});

test('p. 40: nine characters of a long text, then ▸ at the column 168; the place under ↑ stays empty', () => {
  const expected = newDots();
  drawLarge(expected, 'f(x)=9.8752598▸', 0, 0);
  drawArrows(expected);
  const screen = expectDots(expected, 'table 1 9.875259892315 × 1.5 2nd quit table 1');
  expect(screen.cursor).toMatchObject({ left: 60, top: 0 });
});

test('Own choice Pages of the functions: the line moves with the cursor, which stays before ▸', () => {
  const expectLine = (text: string, keys: string, cursor: number) => {
    const expected = newDots();
    drawLarge(expected, text, 0, 0);
    drawArrows(expected);
    expect(expectDots(expected, keys).cursor!.left).toBe(cursor);
  };

  // 11 digits: at the end, the cursor takes the last of the 15 places and no ▸ follows.
  expectLine('x)=12345678901', 'table 1 12345678901', 168);

  // Two places back, the text ends at the right, without a free place for the cursor.
  expectLine('(x)=12345678901', 'table 1 12345678901 ◀ ◀', 156);

  // From the start, the cursor goes up to the place before ▸, and then the line moves.
  const longText = 'table 1 123456789012345 2nd ◀ ▶ ▶ ▶ ▶ ▶ ▶ ▶ ▶';
  expectLine('f(x)=123456789▸', longText, 156);
  expectLine('(x)=1234567890▸', `${longText} ▶`, 156);
});

test('Own choice Pages of the functions: a text that is higher than the screen moves up to the cursor', () => {
  const calculator = press(new Ti30xCalculator(), 'table 1 n/d 1 ▼ n/d 1 ▼ n/d 1 ▼ n/d 1 ▼ 5');
  const cursor = calculator.screen.cursor!;
  const bottom = cursor.top + cursor.pattern.length;
  expect(bottom).toBeGreaterThanOrEqual(1);
  expect(bottom).toBeLessThanOrEqual(screenHeight);
  expect(cursor.top).toBeGreaterThanOrEqual(0);
});

test('the title inverted at the columns 0 to 88, Auto at 0 to 34 and x = ? at 65 to 98, the rows at 21, 34, and 47 of the '
  + 'display, CALC at 160 to 191', () => {
  const keys = 'table 1 x enter enter 15 ▼ 3 ▼ ▼';
  let expected = newSetup('15', '3');
  invert(expected, 0, 39, 35, 12);
  invert(expected, 160, 52, 32, 12);
  expectDots(expected, keys);

  expected = newSetup('15', '3');
  invert(expected, 65, 39, 34, 12);
  invert(expected, 160, 52, 32, 12);
  expectDots(expected, `${keys} ▲ ▶ enter`);

  // Own choice TABLE SETUP: a line shows the chosen place.
  expected = newSetup('15', '3');
  invert(expected, 0, 39, 35, 12);
  underline(expected, 65, 50, 34);
  expectDots(expected, `${keys} ▲ ▶`);
});

test('the lines, the heads at 25, 80, and 141, the rows at 20, 32, and 44 of the display, and x inverted at 0 to 59', () => {
  const keys = `${parabola} enter x − 4 enter 15 ▼ 3 ▼ ▼ enter`;
  let expected = newTable();
  drawNarrow(expected, 'x=15', 0, 52);
  invert(expected, 0, 12, 60, 12);
  const screen = expectDots(expected, keys);
  expect(screen.listMarks).toBe(false);
  expect(screen.cursor).toBeNull();

  // Own choice Columns: a value is inverted as one of the data editor.
  expected = newTable();
  drawNarrow(expected, 'f(x)=324', 0, 52);
  invert(expected, 64, 24, 62, 12);
  expectDots(expected, `${keys} ▼ ▶`);
});

function newTable(): Dots {
  const dots = newDots();
  drawNarrow(dots, 'x', 25, 0);
  drawNarrow(dots, 'f(x)', 80, 0);
  drawNarrow(dots, 'g(x)', 141, 0);
  for (const [row, [x, f, g]] of [['15', '315', '11'], ['18', '324', '14'], ['21', '315', '17']].entries()) {
    drawNarrow(dots, x!, 0, 12 + (row * 12));
    drawNarrow(dots, f!, 64, 12 + (row * 12));
    drawNarrow(dots, g!, 129, 12 + (row * 12));
  }

  invert(dots, 63, 0, 1, 50);
  invert(dots, 128, 0, 1, 50);
  invert(dots, 0, 50, 192, 1);
  return dots;
}

function newSetup(start: string, step: string): Dots {
  const dots = newDots();

  // A blank in the title takes a whole place.
  drawNarrow(dots, 'TABLE', 0, 0);
  drawNarrow(dots, 'SETUP', 48, 0);
  invert(dots, 0, 0, 89, 12);
  drawNarrow(dots, '↑', 184, 0);
  drawNarrow(dots, `Start=${start}`, 0, 13);
  drawNarrow(dots, `Step=${step}`, 0, 26);
  drawNarrow(dots, 'Auto', 1, 39);
  drawNarrow(dots, 'x = ?', 65, 39);
  drawNarrow(dots, 'CALC', 160, 52);
  return dots;
}

function drawArrows(dots: Dots): void {
  drawNarrow(dots, '↑', 184, -1);
  drawNarrow(dots, '↓', 184, 54);
}
