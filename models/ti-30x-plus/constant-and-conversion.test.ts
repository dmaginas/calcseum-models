import { expect, test } from 'vitest';
import * as Constants from './constants';
import { Entry } from './entry';
import { drawLarge, drawNarrow, expectDots, invert, newDots } from './page-dots';
import type { Dots } from './screen';
import { check, press } from './shared-cases';
import { Ti30xCalculator } from './ti30x-calculator';
import * as UnitConversions from './unit-conversions';

/**
 * REQ-22: the number of constants and conversions, a full entry, and the dots of the screens (sections Measures of the
 * constants and conversions and Own choices of story 22 of ti30x-behaviour.md). The rows here are 8 below those of the
 * display, which has the status line.
 */

/** p. 55 to 57. */
test('there are 20 constants and 40 conversions, each with a text of its own', () => {
  expect(new Set(Constants.all().map((constant) => constant.sign)).size).toBe(20);
  const texts = Constants.all().flatMap(({ name, unit }) => [name, unit]);
  expect(texts.filter((text) => text.length < 1 || text.length > 12)).toEqual([]);
  const conversions = UnitConversions.pages().flatMap((page) => page.pairs)
    .flatMap((pair) => [pair.forward.text, pair.back.text]);
  expect(new Set(conversions).size).toBe(40);
});

/**
 * p. 63: a constant that makes the entry too long gives an error; a conversion is refused as every other key (own
 * choice).
 */
test('a full entry takes no constant', () => {
  const digits = '0'.repeat(Entry.largestSize);
  check(
    'G p. 63',
    `${digits} 2nd constants 1 <Error; Expression; is too long; > clear [${digits}] 2nd convert 1 enter {DEG FULL} `
      + `[${digits}] 2nd ◀ 2nd constants 1 [c${digits.slice(1)}]`);
});

/** p. 55: the small signs begin at the column 24 and end in the row of the others, the names and units at 48. */
test.each([
  {
    keys: '',
    tab: 0,
    items: [['1:', 'c', 'Speed Light'], ['2:', 'g', 'GravityAccel'], ['3↓', 'h', 'Planck Const']],
    chosen: 0,
  },
  { keys: '▶', tab: 1, items: [['1:', 'c', 'm/s'], ['2:', 'g', 'm/s²'], ['3↓', 'h', 'J s']], chosen: 0 },

  // Three signs fill the two places up to the name.
  {
    keys: '▼ '.repeat(17),
    tab: 0,
    items: [[' ↑', 'u', 'Atomic Mass'], [' :', 'atm', 'Atmosphere'], [' ↓', 'ε0', 'Permittivity']],
    chosen: 2,
  },
] as const)('the menu of the constants stands as measured after $keys', ({ keys, tab, items, chosen }) => {
  const expected = newDots();
  drawLarge(expected, 'NAMES UNITS', 0, 0);
  invert(expected, tab * 72, 0, 60, 16);
  for (const [index, [number, sign, label]] of items.entries()) {
    const top = 16 * (index + 1);
    drawLarge(expected, number, 0, top);
    drawNarrow(expected, sign, 24, top + 6);
    drawLarge(expected, label, 48, top);
  }

  invert(expected, 0, 16 * (chosen + 1), 24, 16);
  expect(expectDots(expected, `2nd constants ${keys}`).cursor).toBeNull();
});

/**
 * p. 58: the title in the rows 8 to 19 of the display, the conversions from 20 and 32 on, at the columns 9 and 119,
 * K▸°C at 128.
 */
test.each([
  ['', 1, 12, 56],
  ['▶', 111, 12, 56],
  ['▼', 1, 24, 48],
  ['▼ ▶', 120, 24, 48],
] as const)('the page of the temperatures stands as measured after %s', (keys, left, top, width) => {
  const expected = pageOf('Temperature', [['°F▸°C', '°C▸°F'], ['°C▸K', '']]);
  drawNarrow(expected, 'K▸°C', 128, 24);
  invert(expected, left, top, width, 12);
  expectDots(expected, `2nd convert 2 ${keys}`);
});

/** Own choice Pages of the conversions: four of nine rows with ↓, into whose place no highlight goes. */
test('a long page shows four rows', () => {
  const page = '2nd convert 1';
  let expected = pageOf(
    'English-Metric', [['in▸cm', 'cm▸in'], ['ft▸m', 'm▸ft'], ['yd▸m', 'm▸yd'], ['mile▸km', 'km▸mile']]);
  drawNarrow(expected, '↓', 184, 48);
  invert(expected, 1, 12, 56, 12);
  expectDots(expected, page);

  expected = pageOf('English-Metric', [['yd▸m', 'm▸yd'], ['mile▸km', 'km▸mile'], ['acre▸m²', 'm²▸acre'], ['', '']]);
  places(expected, 'gal US▸L', 9, 48);
  places(expected, 'L▸gal US', 119, 48);
  drawNarrow(expected, '↓', 184, 48);
  invert(expected, 111, 48, 73, 12);
  expectDots(expected, `${page} ▶ ▼ ▼ ▼ ▼ ▼`);
});

/**
 * p. 58, 59: a conversion takes a place for each character and a free one before it. Own choice Constant in an entry:
 * its sign has the small characters of the menu, and the variable c those of the entry.
 */
test('the entry shows constants and conversions', () => {
  let expected = newDots();
  drawLarge(expected, '2', 0, 0);
  drawNarrow(expected, 'atm', 12, 6);
  drawLarge(expected, ' in▸cm', 36, 0);
  const keys = `2 2nd constants ${'▼ '.repeat(16)} enter 2nd convert 1 enter`;
  const { cursor } = expectDots(expected, keys);
  expect([cursor!.left, cursor!.pattern[0]!.length]).toEqual([108, 12]);

  // The cursor covers each of them whole, and as an underline it is as wide as a place at most.
  const cursorAfter = (pressed: string) => {
    const after = press(new Ti30xCalculator(), pressed).screen.cursor!;
    return [after.left, after.pattern[0]!.length];
  };
  expect(cursorAfter(`${keys} ◀`)).toEqual([36, 72]);
  expect(cursorAfter(`${keys} ◀ ◀`)).toEqual([12, 24]);
  expect(cursorAfter('2nd constants 1 ◀')).toEqual([0, 8]);
  expect(cursorAfter('2nd constants 1 ◀ 2nd insert')).toEqual([0, 8]);

  expected = newDots();
  drawNarrow(expected, 'c', 0, 6);
  drawLarge(expected, 'c', 8, 0);
  expectDots(expected, '2nd constants 1 x x x x x x x');
});

/** The title with ↑ and the rows of a page, without the highlight of the chosen conversion. */
function pageOf(title: string, rows: readonly (readonly [forward: string, back: string])[]): Dots {
  const expected = newDots();
  places(expected, title, 0, 0);
  invert(expected, 0, 0, title.length * 8, 12);
  drawNarrow(expected, '↑', 184, 0);
  for (const [index, [forward, back]] of rows.entries()) {
    drawNarrow(expected, forward, 9, 12 * (index + 1));
    drawNarrow(expected, back, 119, 12 * (index + 1));
  }

  return expected;
}

/** Characters of the data editor, a blank as wide as each other one. */
function places(picture: Dots, text: string, left: number, top: number): void {
  for (const [index, character] of [...text].entries()) {
    drawNarrow(picture, character, left + (8 * index), top);
  }
}
