import { describe, expect, test } from 'vitest';
import * as CellFormat from './cell-format';
import { DataEditor } from './data-editor';
import { DotFont } from './dot-font';
import { Entry } from './entry';
import { type Notation, NumberFormat } from './number-format';
import { drawDots, drawGlyph, invert, newDots } from './page-dots';
import { Rational } from './rational';
import { type Dots, screenHeight } from './screen';
import { check, checkOn, press } from './shared-cases';
import { parse } from './test-values';
import { Ti30xCalculator } from './ti30x-calculator';
import { Ti30xResult } from './ti30x-result';
import { Value } from './value';

/**
 * REQ-16: the lists and the cells of the data editor, where the shared file is too short, and its screen in dots
 * (sections Data editor, Measures of the data editor, and Own choices of story 3 of ti30x-behaviour.md).
 */

/** The first columns of the three lists: beside the lines at 63 and 128 (Measures). */
const columns = [0, 64, 129];

test('G p. 45 and own choice After taking over: a list holds 50 elements, and enter on L1(50) stays there', () => {
  const calculator = press(
    new Ti30xCalculator(), `data ${Array.from({ length: 50 }, (_, place) => `${place + 1} enter `).join('')}`);
  const end = '<47||; 48||; 49||; ›50||; L1(50)=50>';
  checkOn(calculator, 'G p. 45', end);
  checkOn(calculator, 'Own choice: Moving', `▼ ${end} enter enter ${end} 2nd ▲ [L1(1)=1] 2nd ▼ ${end}`);
  checkOn(calculator, 'Own choice: After taking over', '7 enter <47||; 48||; 49||; ›7||; L1(50)=7>');
  checkOn(calculator, 'Own choice: delete', 'delete <47||; 48||; 49||; ›-------||; L1(50)=>');
});

test('the class without keys: the highlighted cell stays inside the lists and in view', () => {
  const data = new DataEditor(() => []);
  for (let i = 0; i < 6; i++) {
    data.put(whole(i));
    data.moveDown();
  }

  expect([data.list, data.place, data.top]).toEqual([0, 6, 3]);
  expect(data.value).toBeNull();
  data.moveDown();
  data.moveLeft();
  expect([data.list, data.place, data.top]).toEqual([0, 6, 3]);

  data.moveUp();
  expect([data.place, data.top]).toEqual([5, 3]);
  data.moveRight();
  expect([data.list, data.place, data.top]).toEqual([1, 0, 0]);
  data.moveRight();
  data.moveRight();
  expect(data.list).toBe(2);

  data.moveToFirstCell();
  data.moveToEnd();
  data.clear(0);
  expect([data.list, data.place, data.top]).toEqual([0, 0, 0]);
  expect(data.lists).toEqual([[], [], []]);
});

test('clearing another list leaves the highlighted cell; Clear ALL goes to L1(1) (p. 35, 40)', () => {
  const data = new DataEditor(() => []);
  data.put(whole(1));
  data.moveRight();
  data.put(whole(2));
  data.moveDown();
  data.put(whole(3));

  data.clear(0);
  expect([data.list, data.place]).toEqual([1, 1]);
  data.delete();
  data.delete();
  expect(data.lists[1]).toHaveLength(1);
  data.clearAll();
  expect([data.list, data.place]).toEqual([0, 0]);
  expect(data.lists).toEqual([[], [], []]);
});

test('INV-3: each calculator keeps its own lists', () => {
  const first = check('G p. 45', 'data 7 enter ▲ [L1(1)=7]');
  check('G p. 45: the lists are empty at the start', 'data [L1(1)=]');
  checkOn(first, 'G p. 46', '2nd quit data [L1(1)=7]');
});

describe('own choice Shown value of a cell, the first three rows p. 41: seven characters and the point, rounded once from '
  + 'the 13 digits; the format is NORMAL, SCI, or ENG with the decimals of FIX', () => {
  test.each([
    ['0.00485420000001', 'NORMAL', '0.004854'],
    ['0.0709950000001', 'NORMAL', '0.070995'],
    ['0.0000423037', 'NORMAL', '4.230E-5'],
    ['0', 'NORMAL', '0'],
    ['0.0005', 'NORMAL', '0.0005'],
    ['0.00012345', 'NORMAL', '1.235E-4'],
    ['0.0012345678', 'NORMAL', '0.001235'],
    ['0.00099996', 'NORMAL', '1.000E-3'],
    ['0.99999996', 'NORMAL', '1'],
    ['1234567', 'NORMAL', '1234567'],
    ['-1234567', 'NORMAL', '-1.235E6'],
    ['123456.78', 'NORMAL', '123456.8'],
    ['999999.96', 'NORMAL', '1000000'],
    ['9999999.6', 'NORMAL', '1.0000E7'],
    ['1234567890123', 'NORMAL', '1.235E12'],
    ['1E99', 'NORMAL', '1E99'],
    ['-1.23456E-99', 'NORMAL', '-1.2E-99'],
    ['1.4999999', 'NORMAL', '1.5'],
    ['0.44444449', 'NORMAL', '0.444444'],
    ['123456.78', 'NORMAL 2', '123456.8'],
    ['99999.996', 'NORMAL 2', '100000.0'],
    ['12345678', 'NORMAL 2', '1.23E7'],
    ['5', 'NORMAL 9', '5.000000'],
    ['0', 'NORMAL 9', '0.000000'],
    ['0.00005', 'NORMAL 9', '5.000E-5'],
    ['2.00003', 'SCI', '2.0000E0'],
    ['-0.0000123456', 'SCI', '-1.23E-5'],
    ['9.99999E9', 'SCI', '1.000E10'],
    ['0', 'SCI 9', '0.0000E0'],
    ['0.000123456', 'ENG', '123.5E-6'],
    ['0.99996', 'ENG', '1.0000E0'],
    ['-6.6666E-10', 'ENG', '-6.7E-10'],
    ['0.66666', 'ENG 2', '666.7E-3'],
  ])('%s, %s: %s', (value, format, shown) => {
    const [name, decimals] = format.split(' ');
    const notation: Notation = name === 'SCI' ? 'Scientific' : name === 'ENG' ? 'Engineering' : 'Normal';
    const result = Ti30xResult.choose(
      parse(value.includes('.') ? value : `${value}E0`.replaceAll('E99E0', 'E99')), true, false);
    const cell = CellFormat.of(result, new NumberFormat(notation, decimals === undefined ? null : Number(decimals)));

    expect(cell.replaceAll('⁻', '-').replaceAll('ᴇ', 'E')).toBe(shown);
    expect(cell.replaceAll('.', '').length).toBeLessThanOrEqual(CellFormat.characters);
    expect([...cell].every((character) => DotFont.canDraw(character))).toBe(true);
  });
});

describe('own choice Shown value of a cell: an exact value is cut off after six characters, whatever mode is set', () => {
  test.each([
    ['1/2', '1⁄2'],
    ['-2√2', '⁻2√2'],
    ['-123/100', '⁻123⁄1▸'],
    ['999/100', '999⁄100'],
    ['5π/6', '5π⁄6'],
  ])('%s: %s', (value, shown) => {
    const result = Ti30xResult.choose(parse(value), true, false);
    expect(CellFormat.of(result, new NumberFormat('Scientific', 2))).toBe(shown);
  });
});

describe('Measures: the lines, the rows, the dashes over 56 dots, the highlighted value over 62, and the edit line, all in '
  + 'characters of 8 × 12 dots with the point in 4 columns', () => {
  test.each([
    ['data', '-------|-------|-------;||;||;||', 0, 0, 56, 'L1(1)='],
    ['data 45 ▼ 55 ▼ ▶ 30 ▼ 25 ▼', '45|30|-------;55|25|;-------|-------|;||', 1, 2, 56, 'L2(3)='],
    ['data .0048542 ▼ 7 ▼ ▶ ▶ 1.5 ▼ ▲', '0.004854|-------|1.5;7||-------;-------||;||', 2, 0, 62, 'L3(1)=1.5'],
    ['data 1 n/d 4 ▼ 2 ▼ ▲ ▲', '1⁄4|-------|-------;2||;-------||;||', 0, 0, 62, 'L1(1)=1⁄4'],
    ['data ▶ 1 ÷ 3000 ▼ ▲', '-------|3.333ᴇ⁻4|-------;|-------|;||;||', 1, 0, 62, 'L2(1)=0.000333333'],
  ])('%s', (keys, cells, list, row, width, editLine) => {
    const calculator = press(new Ti30xCalculator(), keys);

    const expected = newDots();
    for (const [y, texts] of cells.split(';').entries()) {
      for (const [x, text] of texts.split('|').entries()) {
        drawText(expected, text, columns[x]!, 12 * y, 4);
      }
    }

    invert(expected, columns[list]!, 12 * row, width, 12);

    // From row 8 to row 57 and in row 58 of the display, whose status line has 8 rows.
    for (let y = 0; y < 50; y++) {
      expected[y]![63] = true;
      expected[y]![128] = true;
    }

    expected[50]!.fill(true);
    drawText(expected, editLine, 0, 52, 8);
    expect(drawDots(calculator.screen.dots)).toBe(drawDots(expected));
    expect(calculator.screen.cursor).toBeNull();
    expect(calculator.screen.listMarks).toBe(true);
  });
});

function expectEditLine(calculator: Ti30xCalculator, text: string): void {
  const expected = newDots();
  drawText(expected, text, 0, 52, 8);
  expect(drawDots(calculator.screen.dots, 52, screenHeight)).toBe(drawDots(expected, 52, screenHeight));
}

test('the edit line has a cursor while a cell is changed, and scrolls after its 24 places (own choice Edit line)', () => {
  const calculator = press(new Ti30xCalculator(), 'data 12345678901234567');
  const cursor = calculator.screen.cursor!;
  expect([cursor.left, cursor.top, cursor.pattern.length, cursor.pattern[0]!.length]).toEqual([184, 52, 12, 8]);
  expectEditLine(calculator, 'L1(1)=12345678901234567');

  press(calculator, '8');
  expect(calculator.screen.cursor!.left).toBe(184);
  expectEditLine(calculator, '1(1)=123456789012345678');

  press(calculator, '◀ 2nd insert');
  const underline = calculator.screen.cursor!;
  expect([underline.top, underline.pattern.length]).toEqual([63, 1]);
});

test('own choice Edit line: a value that is longer than the 24 places is cut off with ▸', () => {
  // L1(10)=(11+99√(997))⁄1000 has 25 places.
  const calculator = press(
    new Ti30xCalculator(), `data ${'1 ▼ '.repeat(9)}( 11 + 99 2nd √ 997 ) ) n/d 1000 ▼ ▲`);
  const line = calculator.screen.lines.at(-1)!;
  expect(line.length, line).toBeGreaterThan(24);
  expectEditLine(calculator, `${line.slice(0, 23)}▸`);
});

test('a refused key makes the cursor of the edit line chequered, as on the home screen (D14)', () => {
  const calculator = press(new Ti30xCalculator(), `data ${'1'.repeat(Entry.largestSize)}`);
  expect(calculator.screen.cursorFull).toBe(false);
  press(calculator, '1');
  expect(calculator.screen.cursorFull).toBe(true);
});

function whole(value: number): Ti30xResult {
  return Ti30xResult.choose(Value.exact(Rational.fromInteger(value)), true, false);
}

/** Characters of 5 × 7 dots, one column and two rows inside their places. */
function drawText(dots: Dots, text: string, left: number, top: number, pointWidth: number): void {
  for (const character of text) {
    const isNarrow = character === '.' && pointWidth < 8;
    drawGlyph(dots, character, left + (isNarrow ? 0 : 1), top + 2);
    left += isNarrow ? pointWidth : 8;
  }
}
