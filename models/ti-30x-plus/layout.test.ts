import { expect, test } from 'vitest';
import { DotFont } from './dot-font';
import { Texts } from './items';
import { drawDots, newDots } from './page-dots';
import { type Dots, lineHeight, screenHeight, screenWidth, type Ti30xScreen } from './screen';
import { check, press as pressOn } from './shared-cases';
import { Ti30xCalculator } from './ti30x-calculator';

// REQ-02, REQ-03, REQ-08, REQ-11, and REQ-14 on the dots of the screen (section Display; the measures are own choices).

/** The screen after these keys on a new calculator. */
const press = (keys: string): Ti30xScreen => pressOn(new Ti30xCalculator(), keys).screen;

/** The screen after the steps of a case, which are checked. */
const checked = (name: string, steps: string): Ti30xScreen => check(name, steps).screen;

const range = (start: number, count: number): number[] => Array.from({ length: count }, (_, index) => start + index);

/** A dot in these rows and columns is dark. */
const hasDots = (screen: Ti30xScreen, rows: readonly number[], columns: readonly number[]): boolean =>
  rows.some((row) => columns.some((column) => screen.dots[row]![column]!));

/** The left column, the top row, and the height and the width of the cursor. */
function cursorPlace(screen: Ti30xScreen): number[] {
  const { left, top, pattern } = screen.cursor!;
  return [left, top, pattern.length, pattern[0]!.length];
}

const cursorCorner = (screen: Ti30xScreen): number[] => cursorPlace(screen).slice(0, 2);

/** The dots of one place of the normal font in a text line: the character, or its inverse. */
const showsGlyph = (screen: Ti30xScreen, character: string, place: number, line: number, isInverted = false): boolean =>
  showsGlyphAt(screen, DotFont.large, character, place * DotFont.large.width, line * lineHeight, isInverted);

/** The same for a character of one of the fonts whose place has this upper left corner. */
const showsGlyphAt = (
  screen: Ti30xScreen, font: DotFont, character: string, left: number, top: number, isInverted = false): boolean =>
  range(0, DotFont.glyphRows).every((row) => range(0, DotFont.glyphColumns).every((column) => {
    const dot = screen.dots[top + font.glyphTop + (row * font.scale)]![left + font.glyphLeft + (column * font.scale)];
    return dot === (DotFont.isSet(character, column, row) !== isInverted);
  }));

/** The characters of the normal font from a place of a line on. */
function expectGlyphs(screen: Ti30xScreen, places: string, line: number, isInverted = false, start = 0): void {
  for (const [place, character] of [...places].entries()) {
    expect(showsGlyph(screen, character, start + place, line, isInverted), `${character} of ${places}`).toBe(true);
  }
}

/** The characters of the normal font from the left end of a line, with the cursor behind them. */
function expectPlaces(screen: Ti30xScreen, places: string, line: number): void {
  expectGlyphs(screen, places, line);
  expect(screen.cursor!.left).toBe(places.length * DotFont.large.width);
}

/** The strokes of a parenthesis of this height: its ends in the first and last two rows, the long stroke between. */
function expectParenthesis(screen: Ti30xScreen, left: number, isOpen: boolean, top: number, height: number): void {
  for (let y = 0; y < height; y++) {
    const step = Math.min(Math.floor(Math.min(y, height - 1 - y) / 2), 2);
    const stroke = left + 1 + (2 * (isOpen ? 3 - step : 1 + step));
    for (let x = left + 1; x < left + 11; x++) {
      expect(screen.dots[top + y]![x], `row ${y}, column ${x - left} of the parenthesis at ${left}`)
        .toBe(x === stroke || x === stroke + 1);
    }
  }
}

function longestRun(dots: Dots, row: number, from = 0): number {
  let longest = 0;
  let run = 0;
  for (const dot of dots[row]!.slice(from)) {
    run = dot ? run + 1 : 0;
    longest = Math.max(longest, run);
  }

  return longest;
}

/** The rows with more than 6 dots in a run; the digits have at most 5 in a row, the bars more. */
const barsOf = (screen: Ti30xScreen, from = 0): { row: number; length: number }[] => range(0, screenHeight)
  .map((row) => ({ row, length: longestRun(screen.dots, row, from) }))
  .filter((bar) => bar.length > 6);

const countDark = (screen: Ti30xScreen): number => screen.dots.flat().filter((dot) => dot).length;

test('REQ-01: the empty line has the filled cursor at its start', () => {
  const { screen } = new Ti30xCalculator();

  expect(screen.lines).toEqual(['']);
  expect(screen.dots.length).toBe(screenHeight);
  expect(screen.dots.every((row) => row.length === screenWidth)).toBe(true);
  expect(countDark(screen)).toBe(0);
  expect(cursorPlace(screen)).toEqual([0, 0, 16, 12]);
  expect(screen.cursor!.pattern.flat().every((dot) => dot)).toBe(true);
  expect([screen.angle, screen.notation, screen.fix]).toEqual(['Degree', 'Normal', false]);
  expect(screen.second || screen.moreAbove || screen.moreBelow || screen.cursorFull).toBe(false);
});

// Its three bars stand above each other and get longer outwards.
test('REQ-03: a fraction in a root in a fraction has three bars', () => {
  const screen = press('n/d 2nd √ n/d 1 ▼ 4 ▶ ▶ ▼ 3 ▶');
  expect(screen.lines.at(-1)).toBe('{√{{1/4}}/3}');

  const bars = barsOf(screen);
  expect(bars.length).toBe(3);
  const [root, inner, outer] = [bars[0]!, bars[1]!, bars[2]!];
  expect(root.row < inner.row && inner.row < outer.row).toBe(true);
  expect(outer.length > root.length && root.length > inner.length).toBe(true);

  // The entry is higher than a line of the normal font.
  expect(outer.row - root.row).toBeGreaterThan(8);
});

// 3%*5000, + 2.3%*7300, × 280; the oldest line moved out at the top, 317.9 stands at the right of a line of its own.
test('REQ-02: a full screen shows four lines', () => {
  const screen = checked('G p. 17, 18', '3 2nd % × 5000 enter + 2.3 2nd % × 7300 enter × 280 enter [ans*280|89012]');

  expect(screen.lines).toEqual(['ans+2.3%*7300', '|317.9', 'ans*280|89012', '']);
  expect(screen.moreAbove).toBe(true);
  const resultRows = range(lineHeight, lineHeight);
  expect(hasDots(screen, resultRows, range(0, 120))).toBe(false);
  expect(hasDots(screen, resultRows, range(screenWidth - 60, 60))).toBe(true);
});

test('REQ-02, p. 8: a higher entry moves the oldest content out by a part of a line', () => {
  const screen = checked('G p. 8', '1 enter 2 enter 3 enter n/d 1 ▼ 2 [{1/2}]');

  expect(screen.moreAbove).toBe(true);
  expect(screen.lines).toEqual(['1|1', '2|2', '3|3', '{1/2}']);
});

test('section Display: the cursor is a block, an underline, and a block with ▸ at the end of a field', () => {
  const calculator = new Ti30xCalculator();
  pressOn(calculator, '12 ◀');
  expect(calculator.screen.cursor!.pattern.flat().every((dot) => dot)).toBe(true);

  pressOn(calculator, '2nd insert');
  expect(calculator.screen.cursor!.pattern.length).toBe(2);

  pressOn(calculator, '2nd ▶ n/d 1');
  const fieldEnd = calculator.screen.cursor!;
  expect(fieldEnd.pattern.flat()).toContain(false);
  expect(fieldEnd.pattern.length).toBe(8);
});

test('the history shows the marked entry or result inverted', () => {
  const calculator = new Ti30xCalculator();
  pressOn(calculator, '7 enter');
  const before = countDark(calculator.screen);
  pressOn(calculator, '▲');

  expect(calculator.screen.cursor).toBeNull();
  expect(countDark(calculator.screen)).toBeGreaterThan(before);
});

test('D9 and D2: the error is centred with Error inverted, and the menu RESET stands at the left', () => {
  const error = checked('D9', '1 ÷ 0 enter <Error; Division; by 0; >');
  expect(hasDots(error, [0, 1], [screenWidth / 2])).toBe(true);
  expect(hasDots(error, range(0, 16), [0, screenWidth - 1])).toBe(false);
  expect(error.cursor).toBeNull();

  const menu = checked('D2', '2nd reset <RESET; 1:No; 2:Yes; >');
  expect(range(0, 16).every((row) => menu.dots[row]![0])).toBe(true);
  expect(menu.dots[0]![screenWidth / 2]).toBe(false);
});

// The result of 2√2◂▸ stands in the next line, because fewer than two places would stay free, while those of 2π◂▸
// (p. 20) and √37◂▸ (p. 8) stay beside it.
test('REQ-02, D18, p. 8: ◂▸ takes one place of the normal font', () => {
  const root = checked('D18', '2nd √ 8 enter ◂▸≈ [2√{2}◂▸|2.828427125]');
  expect(root.lines).toEqual(['√{8}|2√{2}', '2√{2}◂▸', '|2.828427125', '']);

  // 2 (12 dots), the root of 2 (20 dots), and ◂▸ (12 dots): nothing to the right of 44 in the line of the entry.
  const line = range(lineHeight, lineHeight);
  expect(hasDots(root, line, range(32, 12))).toBe(true);
  expect(hasDots(root, line, range(44, screenWidth - 44))).toBe(false);

  const pi = checked('G p. 20', '2 × π enter ◂▸≈ [2π◂▸|6.283185307]');
  expect(pi.lines).toEqual(['2*π|2π', '2π◂▸|6.283185307', '']);
  expect(showsGlyph(pi, DotFont.toggleInOnePlace, 2, 1)).toBe(true);
  expect(showsGlyph(pi, '6', 5, 1)).toBe(true);

  const other = checked('G p. 8', '2nd √ 37 enter ◂▸≈ [√{37}◂▸|6.08276253]');
  expect(other.lines).toEqual(['√{37}|√{37}', '√{37}◂▸|6.08276253', '']);
});

// 7 and 8 places for the result beside an entry of 7 places.
test.each([
  ['1000000 enter', '1000000|1000000'],
  ['1000000. enter', '1000000.; |1000000'],
])('REQ-02, section Room for a result: %s needs two free places', (keys, lines) => {
  expect(press(keys).lines.slice(0, -1).join('; ')).toBe(lines);
});

test('REQ-08, p. 16: ▸f◂▸d takes four places, with ◂▸ in one', () => {
  expectPlaces(press('5 2nd f◂▸d'), `5▸f${DotFont.toggleInOnePlace}d`, 0);
});

// ! takes one place, nCr and nPr five with their blanks, rand four, and randint( eight.
test.each([
  ['4 prb', '4!'],
  ['52 prb prb 5', '52 nCr 5'],
  ['8 prb prb prb 3', '8 nPr 3'],
  ['5 sto→ 2nd random 1', '5→rand'],
  ['2nd random 2 3 2nd , 5 )', 'randint(3,5)'],
])('REQ-08, p. 42, 43: %s takes whole places', (keys, places) => expectPlaces(press(keys), places, 0));

test('own choice, Drawing: in the small font, the blanks of nCr stay', () => {
  const screen = press('2 xⁿ 5 prb prb 2');
  for (const [place, character] of [...'5 nCr 2'].entries()) {
    expect(showsGlyphAt(screen, DotFont.small, character, 12 + (6 * place), 0), character).toBe(true);
  }
});

test('the cursor covers nCr whole, as it covers every symbol', () => {
  const [left, , , width] = cursorPlace(press('5 prb prb ◀'));
  expect([left, width]).toEqual([12, 60]);
});

test('REQ-08, p. 43: the menu RANDOM has its title and the number of the chosen item inverted', () => {
  const screen = press('2nd random ▼');
  expectGlyphs(screen, 'RANDOM', 0, true);
  expectGlyphs(screen, '1:rand', 1);
  expectGlyphs(screen, '2:', 2, true);
  expect(showsGlyph(screen, 'r', 2, 2)).toBe(true);
  expect(showsGlyph(screen, '(', 9, 2)).toBe(true);

  // The fourth line is empty.
  expect(hasDots(screen, range(48, screenHeight - 48), range(0, screenWidth))).toBe(false);
  expect(screen.cursor).toBeNull();
});

test('D20: √2 over 2 as a result has a root bar above a longer fraction bar, at the right of its line', () => {
  const screen = checked('D20', 'n/d 1 ▼ 2nd √ 2 enter [{1/√{2}}|{√{2}/2}]');

  // In the right 30 columns, only the result stands.
  const bars = barsOf(screen, screenWidth - 30);
  expect(bars.length).toBe(2);
  const [root, fraction] = [bars[0]!, bars[1]!];
  expect(root.row < fraction.row && root.length < fraction.length).toBe(true);

  // The line is higher than one of the normal font.
  expect(fraction.row).toBeGreaterThan(lineHeight / 2);
});

// The title and the number of the chosen item are inverted; 2√2 stands in one line with the root sign of the font, and
// ↓ in place of the colon of the last item.
test('REQ-14, D28, p. 12: RECALL VAR shows a root in one line', () => {
  const screen = checked('D28', '2nd √ 8 ▶ sto→ x enter 2nd recall <RECALL VAR; 1:x=2√2; 2:y=0; 3↓z=0>');

  expect(range(0, lineHeight).every((row) => screen.dots[row]![0])).toBe(true);
  expect(screen.dots[0]![screenWidth - 30]).toBe(false);
  expect(showsGlyph(screen, '1', 0, 1, true)).toBe(true);
  expect(showsGlyph(screen, '√', 5, 1)).toBe(true);
  expect(showsGlyph(screen, '2', 6, 1)).toBe(true);
  expect(showsGlyph(screen, '2', 0, 2)).toBe(true);
  expect(showsGlyph(screen, '↓', 1, 3)).toBe(true);
  expect(screen.cursor).toBeNull();
});

test('own choice: RECALL VAR marks items above with ↑ and below with ↓', () => {
  const screen = checked('Own choice: ↑ marks the items above', '2nd recall ▼ ▼ ▼ <RECALL VAR; 2↑y=0; 3:z=0; 4↓t=0>');

  expect(showsGlyph(screen, '↑', 1, 1)).toBe(true);
  expect(showsGlyph(screen, ':', 1, 2)).toBe(true);
  expect(showsGlyph(screen, '4', 0, 3, true)).toBe(true);
  expect(showsGlyph(screen, '↓', 1, 3, true)).toBe(true);
  expect(showsGlyph(screen, 't', 2, 3)).toBe(true);
});

test('own choice: a value too wide for its line of RECALL VAR is cut off with ▸, and its exponent stays', () => {
  const screen = checked(
    'Own choice: a wide value is cut off with ▸; digits: own calculation',
    '(−) 2 ÷ 3 EE (−) 20 sto→ x enter 2nd recall <RECALL VAR; 1:x=-6.666666667E19; 2:y=0; 3↓z=0>');

  expect(showsGlyph(screen, '⁻', 4, 1)).toBe(true);
  expect(showsGlyph(screen, '6', 11, 1)).toBe(true);
  expect(showsGlyph(screen, '▸', 12, 1)).toBe(true);
  expect(showsGlyph(screen, 'ᴇ', 13, 1)).toBe(true);
  expect(showsGlyph(screen, '9', 15, 1)).toBe(true);
});

test('own choice: a wide value of RECALL VAR without an exponent is cut off with ▸ at the right', () => {
  const screen = checked(
    'Own choice: a wide value is cut off with ▸',
    'n/d 10 2nd √ 997 ▶ + 11 2nd √ 991 ▶ ▼ 7 ▶ sto→ x enter 2nd recall '
    + '<RECALL VAR; 1:x=(10√997+11√991)/7; 2:y=0; 3↓z=0>');

  expect(showsGlyph(screen, '√', 14, 1)).toBe(true);
  expect(showsGlyph(screen, '▸', 15, 1)).toBe(true);
});

test('REQ-14: → of sto→ is drawn as a character of the normal font, after the number', () => {
  const screen = checked('G p. 12', '15 sto→ x [15→x]');

  expect(showsGlyph(screen, '→', 2, 0)).toBe(true);
  expect(showsGlyph(screen, 'x', 3, 0)).toBe(true);
});

// Also while the closing one is missing: then the last one ends at the end of the row.
test('REQ-03, p. 24: the parentheses of sin(π/6) are as high as the fraction, 19 rows', () => {
  // sin takes three places, the parenthesis one, the fraction 8 columns, and the closing parenthesis one place.
  const closed = checked('G p. 24', 'sin π n/d 6 ▶ ) + 1 [sin({π/6})+1]');
  expectParenthesis(closed, 36, true, 0, 19);
  expectParenthesis(closed, 56, false, 0, 19);

  const open = checked('Own choice: Drawing', 'sin π n/d 6 ▶ [sin({π/6}]');
  expectParenthesis(open, 36, true, 0, 19);
});

test('REQ-03: only the parentheses around the fraction grow, and each one that encloses it', () => {
  // ( 2 ) ( ( n/d 1 2 ) × ( 3 ) ): places of 12 columns, with 8 for the fraction.
  const screen = checked('Own choice: Drawing', '( 2 ) ( ( n/d 1 ▼ 2 ▶ ) × ( 3 ) ) [(2)(({1/2})*(3))]');
  expectParenthesis(screen, 36, true, 0, 19);
  expectParenthesis(screen, 48, true, 0, 19);
  expectParenthesis(screen, 68, false, 0, 19);
  expectParenthesis(screen, 128, false, 0, 19);

  // The others are characters, in the 16 rows around the middle line, which is one row lower here.
  const countRows = (column: number) => range(0, lineHeight + 3).filter((row) => screen.dots[row]![column]).length;
  expect(countRows(0 + 3)).toBe(6);
  expect(countRows(92 + 3)).toBe(6);
});

test('REQ-03: sin(90) and (3²) keep their characters, and ⁻¹ of a function takes one place (p. 27)', () => {
  // sin(90) keeps its line of 16 rows.
  const sine = checked('Own choice: Exact values', 'sin 90 ) enter [sin(90)|1]');
  expect(sine.cursor!.top).toBe(lineHeight);

  const entry = checked('G p. 27', 'tan tan 1 math ▶ ▶ 1 30 math ▶ ▶ 2 5 math ▶ ▶ 3 ) [tan⁻¹(1°30′5″)]');
  const places = `tan${DotFont.inverseInOnePlace}(1°30′5″)`;
  expectGlyphs(entry, places, 0);
  expect(cursorCorner(entry)).toEqual([places.length * 12, 0]);

  // x² is no template; the middle line stands 3 rows lower, and the stroke of the character has 6 rows.
  const square = checked('Own choice: Drawing', '( 3 x² ) [(3²)]');
  expect(range(0, 19).filter((row) => square.dots[row]![3]).length).toBe(6);
});

// Nothing of them is below the middle of the line but the tail of g.
test('p. 23: r and g stand raised behind the angle', () => {
  const screen = checked('G p. 23', '1 math ▶ ▶ 4 1 math ▶ ▶ 5 [1ʳ1ᵍ]');

  expect(showsGlyph(screen, 'ʳ', 1, 0)).toBe(true);
  expect(showsGlyph(screen, 'ᵍ', 3, 0)).toBe(true);
  expect(hasDots(screen, range(11, 5), range(12, 12))).toBe(false);
});

test('own choice, Functions as symbols: the cursor covers a whole function, also with a grown parenthesis', () => {
  const small = checked('Own choice: Functions as symbols', 'sin 30 2nd ◀ [sin(30]');
  expect(cursorPlace(small)).toEqual([0, 0, 16, 48]);

  const grown = checked('Own choice: Functions as symbols', 'sin π n/d 6 2nd ◀ [sin({π/6}]');
  expect(cursorPlace(grown)).toEqual([0, 0, 19, 48]);
});

test('REQ-08, p. 23: the four tabs of math fill the first line, the open one inverted, and ◂▸ takes one place', () => {
  const dms = checked('G p. 23', 'math ▶ ▶ <MATH NUM [DMS] R◂▸P; 1:°; 2:′; 3↓″>');
  expectGlyphs(dms, 'MATH NUM ', 0);
  expectGlyphs(dms, 'DMS', 0, true, 9);
  expectGlyphs(dms, ` R${DotFont.toggleInOnePlace}P`, 0, false, 12);
  expect(showsGlyph(dms, '1', 0, 1, true)).toBe(true);
  expect(showsGlyph(dms, '↓', 1, 3)).toBe(true);
  expect(showsGlyph(dms, '″', 2, 3)).toBe(true);
  expect(dms.cursor).toBeNull();

  const polar = checked('G p. 26', 'math ◀ <MATH NUM DMS [R◂▸P]; 1:P▸Rx(; 2:P▸Ry(; 3↓R▸Pr(>');
  expect(showsGlyph(polar, DotFont.toggleInOnePlace, 14, 0, true)).toBe(true);
  expect(showsGlyph(polar, '▸', 3, 1)).toBe(true);
});

test('REQ-08, p. 29: the parentheses of log(10⁵) are as high as the power, 19 rows', () => {
  const screen = checked('G p. 29', 'ln ln e□ e□ 5 ▶ ) [log(⏨^{5})]');

  // log takes three places, the parenthesis and the 10 one each, and the exponent one of the small font.
  expectParenthesis(screen, 36, true, 0, 19);
  expectParenthesis(screen, 66, false, 0, 19);
  expect(showsGlyphAt(screen, DotFont.large, '⏨', 48, 3)).toBe(true);
  expect(showsGlyphAt(screen, DotFont.small, '5', 60, 0)).toBe(true);
  expect(cursorCorner(screen)).toEqual([78, 3]);

  // Nothing of the 10 stands in the upper part of its line.
  expect(hasDots(screen, range(0, 7), range(48, 12))).toBe(false);
});

test('own choice, Drawing: the base of logBASE is small and fills the lower half of a line of 16 rows', () => {
  const screen = checked('Own choice: Drawing', 'ln ln ln 2 ▶ 8 ▶ [log_{2}(8)]');
  expect(showsGlyph(screen, 'g', 2, 0)).toBe(true);
  expect(showsGlyphAt(screen, DotFont.small, '2', 36, 8)).toBe(true);
  expect(hasDots(screen, range(0, 8), range(36, 6))).toBe(false);
  expect(showsGlyphAt(screen, DotFont.large, '(', 42, 0)).toBe(true);
  expect(showsGlyphAt(screen, DotFont.large, '8', 54, 0)).toBe(true);
  expect(showsGlyphAt(screen, DotFont.large, ')', 66, 0)).toBe(true);
  expect(cursorCorner(screen)).toEqual([78, 0]);

  expect(press('ln ln ln 2 ▶ 8 ▶ enter').cursor!.top).toBe(lineHeight);

  // The cursor starts in the empty base, a dotted box of the small font.
  expect(cursorPlace(press('ln ln ln'))).toEqual([36, 8, 8, 6]);
});

test('own choice, Drawing: a higher base grows downwards, and the parentheses only with the value', () => {
  // The fraction in the base has 19 rows and starts at the middle line, so the line has 8 + 19 rows.
  const high = press('ln ln ln n/d 1 ▼ 2 ▶ ▶ 8 ▶ enter');
  expect(high.cursor!.top).toBe(27);
  expect(showsGlyphAt(high, DotFont.large, '(', 44, 0)).toBe(true);

  const value = checked('Own choice: Drawing', 'ln ln ln 2 ▶ n/d 1 ▼ 2 ▶ ▶ [log_{2}({1/2})]');
  expectParenthesis(value, 42, true, 0, 19);
  expectParenthesis(value, 62, false, 0, 19);
});

/** log₂(8) in the small font at the top of the screen: its line has 8 rows, and the base starts in its middle. */
function expectSmallLogarithm(screen: Ti30xScreen, left: number): void {
  for (const [place, character] of [...'log2(8)'].entries()) {
    const isShown = showsGlyphAt(
      screen, DotFont.small, character, left + (place * DotFont.small.width), place === 3 ? 4 : 0);
    expect(isShown, character).toBe(true);
  }

  expect(hasDots(screen, range(0, 4), range(left + 18, 6))).toBe(false);
}

// The base starts at the middle line of the small line and reaches 4 rows below it; the exponent rises by them, so that
// it still ends 3 rows above the middle of the e.
test('own choice, Drawing in a small field: a logarithm in an exponent is not cut', () => {
  const screen = press('e□ ln ln ln 2 ▶ 8 ▶ ▶');
  expectSmallLogarithm(screen, 12);
  expect(showsGlyphAt(screen, DotFont.large, 'e', 0, 7)).toBe(true);
  expect(hasDots(screen, range(12, 11), range(12, 42))).toBe(false);
  expect(cursorCorner(screen)).toEqual([54, 7]);
});

// The base ends one row above the fraction bar, and the denominator stands below it.
test('own choice, Drawing in a small field: a logarithm in a numerator is not cut', () => {
  const screen = press('n/d ln ln ln 2 ▶ 8 ▶ ▶ 5 enter');
  expectSmallLogarithm(screen, 1);
  expect(hasDots(screen, [12, 14], range(0, 44))).toBe(false);
  expect(range(0, 44).every((column) => screen.dots[13]![column])).toBe(true);
  expect(showsGlyphAt(screen, DotFont.small, '5', 19, 15)).toBe(true);
});

test('own choice, Classic: logBASE( takes eight places, e^( and ⏨^( three each, in a line of 16 rows', () => {
  const screen = checked(
    'Own choice: Classic', 'mode ▼ ▼ ▼ ▼ ▼ ▶ enter clear ln ln ln e□ 5 e□ e□ [logBASE(e^(5⏨^(]');
  const places = 'logBASE(e^(5⏨^(';
  expectGlyphs(screen, places, 0);
  expect(cursorCorner(screen)).toEqual([places.length * 12, 0]);
});

// The sign stands in one place of the normal font, the upper bound centred above it and x= with the lower one below it,
// all in 32 rows; then the expression in the parentheses of the template.
test.each([
  ['math 5 1 ▶ 4 ▶ x × 2', 'Σ'],
  ['math 6 1 ▶ 4 ▶ x × 2', 'Π'],
])('REQ-08, p. 21: %s has %s with its bounds', (keys, sign) => {
  const screen = press(`${keys} ▶`);
  expect(showsGlyphAt(screen, DotFont.small, '4', 6, 0)).toBe(true);
  expect(showsGlyphAt(screen, DotFont.large, sign, 3, 8)).toBe(true);
  for (const [character, left] of [['x', 0], ['=', 6], ['1', 12]] as const) {
    expect(showsGlyphAt(screen, DotFont.small, character, left, 24), character).toBe(true);
  }

  for (const [character, left] of [['(', 18], ['x', 30], ['*', 42], ['2', 54], [')', 66]] as const) {
    expect(showsGlyphAt(screen, DotFont.large, character, left, 8), character).toBe(true);
  }

  expect(cursorCorner(screen)).toEqual([78, 8]);
});

test('REQ-08, p. 21: the cursor starts in the empty lower bound, and the parentheses grow with a fraction', () => {
  expect(cursorPlace(press('math 5'))).toEqual([12, 24, 8, 6]);

  const fraction = checked('G p. 21', 'math 6 1 ▶ 5 ▶ 1 n/d x ▶ ▶ ▶ [Π_{1}^{5}({1/x})]');
  expectParenthesis(fraction, 18, true, 7, 19);
  expectParenthesis(fraction, 38, false, 7, 19);
});

test.each([
  ['math ▶ 1 5', 24, 16],
  ['math ▶ 1 2nd √ 5 ▶', 32, 18],
  ['math ▶ 1 n/d 1 ▼ 2 ▶', 20, 19],
])('REQ-08, own choice Drawing: the bars of %s take one place each, as high as the value', (keys, right, height) => {
  const screen = press(`${keys} ▶`);
  for (const left of [0, right]) {
    for (let row = 0; row < screenHeight; row++) {
      for (let column = left + 1; column < left + 11; column++) {
        expect(screen.dots[row]![column], `row ${row}, column ${column}`)
          .toBe(row < height && (column - left === 5 || column - left === 6));
      }
    }
  }

  expect(screen.cursor!.left).toBe(right + 12);
});

test('REQ-08, own choice Drawing: ▸n/d◂▸Un/d takes nine places, with ◂▸ in one', () => {
  const screen = press('5 math 1');
  expectGlyphs(screen, `5▸n/d${DotFont.toggleInOnePlace}Un/d`, 0);
  expect(screen.cursor!.left).toBe(10 * 12);
});

test('REQ-09, own choice Wide results: factors wider than the line are cut off with ▸ in the last place', () => {
  expectGlyphs(press('6469693230 math 4 enter'), '2*3*5*7*11*13*1▸', 1);

  // Marked in the history, the whole line is inverted.
  const marked = press('6469693230 math 4 enter ▲');
  expect(showsGlyph(marked, '2', 0, 1, true)).toBe(true);
  expect(showsGlyph(marked, '▸', 15, 1, true)).toBe(true);
});

// i, ∠, and θ take one place each, ▸r∠θ and ▸a+bi one place per character.
test.each([
  ['3 + 4 π π π', '3+4i'],
  ['5 2nd complex 1 2', '5∠2'],
  ['3 + 4 π π π 2nd complex 4', '3+4i▸r∠θ'],
  ['5 2nd complex 5', '5▸a+bi'],
])('REQ-21, Measures of the complex numbers: %s', (keys, places) => expectPlaces(press(keys), places, 0));

// An operator has a free place on each side, every character of a function, a conversion, and a sign takes one place,
// and A to F are letters of their own.
test.each([
  ['1111 2nd base n ◀ 1 1010', '1111 and 1010'],
  ['11111 2nd base n ◀ 4 101', '11111 xnor 101'],
  ['2nd base n ◀ 6 1', "2's(1"],
  ['2nd base n ◀ 5 1 )', 'not(1)'],
  ['127 2nd base n 1', '127▸Hex'],
  ['1 2nd base n ▶ 1 + 1 2nd base n ▶ 2', '1ʰ+1ᵇ'],
  ['1 2nd base n ▶ 3 + 1 2nd base n ▶ 4', '1ᵈ+1ᵒ'],
  ['2nd A 2nd B 2nd C 2nd D 2nd E 2nd F', '\uE020\uE021\uE022\uE023\uE024\uE025'],
])('REQ-20, Measures of the number bases: %s', (keys, places) => expectPlaces(press(keys), places, 0));

test('REQ-20, Measures of the number bases: A to F are bold, and the signs are drawn as h, b, d, and o', () => {
  const dotsOf = (character: string) => range(0, DotFont.glyphRows).flatMap((row) =>
    range(0, DotFont.glyphColumns).map((column) => DotFont.isSet(character, column, row)));
  const countDots = (character: string) => dotsOf(character).filter((dot) => dot).length;
  for (const [i, letter] of [...'ABCDEF'].entries()) {
    const digit = String.fromCharCode(Texts.firstHexDigit.charCodeAt(0) + i);
    expect(countDots(digit), letter).toBeGreaterThan(countDots(letter));
  }

  for (const [sign, letter] of [['ʰ', 'h'], ['ᵇ', 'b'], ['ᵈ', 'd'], ['ᵒ', 'o']] as const) {
    expect(dotsOf(sign), letter).toEqual(dotsOf(letter));
  }
});

test('REQ-20, p. 52, 53: the menu of the number bases, and a value of HEX in RECALL VAR with its bold digits', () => {
  const menu = press('2nd base n');
  expectGlyphs(menu, 'CONVR', 0, true);
  expect(showsGlyph(menu, 'C', 11 + 4, 0)).toBe(true);
  expect(showsGlyph(menu, '1', 0, 1, true)).toBe(true);
  expect(showsGlyph(menu, '▸', 2, 1)).toBe(true);
  expect(menu.cursor).toBeNull();

  const recall = press('10 sto→ x enter mode ▼ ▼ ▼ ▼ ▶ enter clear 2nd recall');
  expect(showsGlyph(recall, Texts.firstHexDigit, 4, 1)).toBe(true);
  expect(showsGlyph(recall, 'h', 5, 1)).toBe(true);
});

test('REQ-21, own choice Wide result: a wide complex result breaks before the sign of its imaginary part', () => {
  const screen = checked(
    'Own choice: Wide result',
    '1.234567891 + 9.876543219 π π π enter <1.234567891+9.876543219i; |1.234567891; |+9.876543219i; >');
  const places = screenWidth / DotFont.large.width;

  // Both lines stand at the right.
  for (const [index, text] of ['1.234567891', '+9.876543219i'].entries()) {
    expectGlyphs(screen, text, index + 1, false, places - text.length);
  }
});

test('REQ-21, p. 60: the menu COMPLEX has three items, the chosen number inverted, ↓ beside the third', () => {
  const screen = checked('G p. 60', '2nd complex <COMPLEX; ›1:∠; 2:polar angle; 3↓magnitude>');
  expectGlyphs(screen, 'COMPLEX', 0, true);
  expect(showsGlyph(screen, '1', 0, 1, true)).toBe(true);
  expect(showsGlyph(screen, '∠', 2, 1)).toBe(true);
  expect(showsGlyph(screen, '↓', 1, 3)).toBe(true);
  expect(screen.cursor).toBeNull();
});

const isGlyphDot = (character: string, column: number, row: number): boolean =>
  column >= 0 && column < DotFont.glyphColumns && row >= 0 && row < DotFont.glyphRows
  && DotFont.isSet(character, column, row);

const firstModePage = 'DEGREE RADIAN GRADIAN;NORMAL SCI ENG;FLOAT 0 1 2 3 4 5 6 7 8 9;REAL a+bi r∠θ';

// Places of 8 × 12 dots and 6 dots between two items: each character, the inverted items, the line under the chosen
// one, and the arrow at the right.
test.each([
  ['', 0, 0, firstModePage, '0 0 0 0', '↓', 52],
  ['▶ enter ▼ ▶ ▶ enter ▼ ▶ ▶ ▶ enter ▶', 2, 4, firstModePage, '1 2 3 0', '↓', 52],
  ['▼ ▼ ▶ ▶ ▶ ▶ ▶ ▶ ▶ ▶ ▶ ▶ enter', 2, 10, firstModePage, '0 0 10 0', '↓', 52],
  ['▼ ▼ ▼ ▼ ▼ ▶', 1, 1, 'DEC HEX BIN OCT;MATHPRINT CLASSIC', '0 0', '↑', 0],
])('REQ-11, p. 4: the MODE menu after "%s"', (keys, chosenRow, chosenItem, page, setItems, arrow, arrowTop) => {
  const screen = press(`mode ${keys}`);
  expect(screen.cursor).toBeNull();

  const expected = newDots();
  const set = setItems.split(' ').map(Number);
  for (const [row, text] of page.split(';').entries()) {
    let left = 0;
    for (const [item, label] of text.split(' ').entries()) {
      const width = 8 * label.length;
      expect(left + width, `${label} reaches the arrow`).toBeLessThanOrEqual(screenWidth - 8);
      for (let x = 0; x < width; x++) {
        for (let y = 0; y < 9; y++) {
          expected[(12 * row) + y]![left + x] =
            isGlyphDot(label[Math.floor(x / 8)]!, (x % 8) - 1, y - 1) !== (item === set[row]);
        }

        expected[(12 * row) + 10]![left + x] = row === chosenRow && item === chosenItem;
      }

      left += width + 6;
    }
  }

  for (let y = 0; y < 12; y++) {
    for (let x = 0; x < 8; x++) {
      expected[arrowTop + y]![screenWidth - 8 + x] = isGlyphDot(arrow, x - 1, y - 1);
    }
  }

  expect(drawDots(screen.dots)).toBe(drawDots(expected));
});
