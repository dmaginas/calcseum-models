import { describe, expect, test } from 'vitest';
import { DataEditor } from './data-editor';
import { DotFont } from './dot-font';
import { Evaluator } from './evaluator';
import { EntrySymbol, Row, Texts } from './items';
import { ListFormula } from './list-formula';
import { drawDots, drawGlyph, invert, newDots } from './page-dots';
import { Picture } from './picture';
import { RandomSequence } from './random-sequence';
import { Rational } from './rational';
import { type Dots, screenHeight, screenWidth } from './screen';
import { check, checkOn, press } from './shared-cases';
import { expectError } from './test-values';
import { Ti30xCalculator } from './ti30x-calculator';
import { Ti30xResult } from './ti30x-result';
import { Value } from './value';

/**
 * REQ-16: the formulas of the lists, where the shared file is too short, and their screens in dots (sections List formulas,
 * Measures of the list formulas, and Own choices of story 18 of ti30x-behaviour.md).
 */

/** The columns of the display that each list has inside its lines (Measures of the data editor). */
const columns = [0, 64, 129];

test('G p. 45: 50 elements, the last of which can be highlighted', () => {
  const calculator = press(
    new Ti30xCalculator(), `data ${Array.from({ length: 50 }, (_, place) => `${place + 1} enter `).join('')}`);
  checkOn(
    calculator, 'G p. 45',
    '▶ sto→ data 1 x² enter <1|›1|-------; 2|4|; 3|9|; 4|16|; [L2(1)=]1> 2nd ▼ '
      + '<47|2209|; 48|2304|; 49|2401|; 50|›2500|; [L2(50)=]2500>');
});

test('own choice Calculated again: each row takes its own random number', () => {
  const calculator = check(
    'Own choice: Calculated again: rand',
    'data 1 ▼ 1 enter ▶ sto→ 2nd random 1 × data 1 [🔒L2=rand*L1] enter {DEG L1 L2 L3}');
  const first = calculator.screen.lines.at(-1)!;
  press(calculator, '▼');
  expect(calculator.screen.lines.at(-1)!.split('=')[1]).not.toBe(first.split('=')[1]);
});

test('own choice Long calculations: 10 elements of 1000 terms are 10000, which the limit of story 14 allows', () => {
  check(
    'Own choice: Long calculations',
    `data ${'1 ▼ '.repeat(10)}▶ sto→ math 5 x data 1 2nd , x 2nd , 1 2nd , 1000 ) enter `
      + '<1|›500500|-------; 1|500500|; 1|500500|; 1|500500|; [L2(1)=]500500>');
});

test('INV-3: each calculator keeps its own formulas', () => {
  const first = check(
    'G p. 47', 'data 1 enter ▶ sto→ data 1 enter <1|›1|-------; -------|-------|; ||; ||; [L2(1)=]1>');
  check('G p. 47: no formula at the start', 'data 1 enter ▶ sto→ [🔒L2=]');
  checkOn(first, 'G p. 47', 'sto→ [🔒L2=L1]');
});

test('own choice: a name of a list exists only in a formula, so in any other entry it gives Syntax', () => {
  const one = Value.exact(Rational.one);
  expectError('Syntax', () => Evaluator.evaluate(rowOf('L1'), one, () => one, 'Degree', new RandomSequence(0n)));
});

describe('own choice Errors of a formula: Syntax comes before all other errors, so the check finds it behind a step that '
  + 'cannot be calculated, and nothing else', () => {
  test.each([
    ['L1 +', false],
    ['1 ÷ 0 +', false],
    ['tanh⁻¹( 1 ) )', false],
    ['lcm( 1.5 , )', false],
    ['sum( 1 ÷ 0 + , x , 1 , 3 )', false],
    ['sum( 1 , 2 , 1 , 3 )', false],
    ['sum( 1 + , x , 3 )', false],
    ['L1 → L2', false],
    ['L1 → x → y', false],
    ['1 . 2 . 3', false],
    ['1 E', false],
    ['1 ␣ 2', false],
    ['L1 ∠', false],
    // Own choices of story 18 (order of the errors) and of story 5 (Input must be Real): i counts as a value in the check.
    ['i ! +', false],
    ['1 ÷ ( L1 − L1 )', true],
    ['⁻ 3 !', true],
    ['( ⁻ 3 ) !', true],
    ['⁻ 5 ⁄ 0', true],
    ['⁻ 1 ␣ 1 ⁄ 0', true],
    ['⁻ 2 ^ ⁻ 9 9 9', true],
    ['⁻ 2 ˣ√ ⁻ 4', true],
    ['√( ⁻ 4 )', true],
    ['⁻ 3 nCr 5', true],
    ['tanh⁻¹( 1 ) + logBASE( 1 , 1 )', true],
    ['lcm( 1.5 )', true],
    ['sum( 1 , x , 3 )', true],
    ['sum( 1 ÷ 0 , x , 5 , 3 )', true],
    ['1 E 9 9 9', true],
    ['rand + randint( 5 , 1', true],
    ['1 ° 3 0 ′ + 2 ʳ → rand', true],
    ['ans + x + π + e ▸DMS', true],

    // Own choices of story 5: i is no syntax error; its value is refused when the formula is calculated.
    ['i', true],
    ['L1 i', true],
    ['i !', true],
  ])('%s: %s', (formula, isRight) => {
    if (isRight) {
      Evaluator.checkSyntax(rowOf(formula));
    } else {
      expectError('Syntax', () => Evaluator.checkSyntax(rowOf(formula)));
    }
  });
});

test('the names in a formula, each once, also inside of a function', () => {
  const entry = rowOf('L3 × sum( x L1 , x , 1 , 3 ) + L3');
  const formula = new ListFormula(entry);
  entry.add(new EntrySymbol('L2'));

  expect(formula.lists).toEqual([0, 2]);
  expect(formula.entry.toText()).toBe('L3*sum(xL1,x,1,3)+L3');
});

test('the class without keys: a change calculates each list that depends on it once, after those that it needs, and no '
  + 'other one', () => {
  let calculated: string[] = [];
  const data: DataEditor = new DataEditor((formula) => {
    calculated.push(formula.entry.toText());
    return [...data.lists[formula.lists[0]!]!];
  });

  // L2 = L3, L1 = L3 + L2: L1 needs both, though it stands before them.
  data.moveRight();
  data.setFormula(new ListFormula(rowOf('L3')));
  data.moveLeft();
  data.setFormula(new ListFormula(rowOf('L3 + L2')));
  calculated = [];

  data.moveRight();
  data.moveRight();
  data.put(whole(7));
  expect(calculated).toEqual(['L3', 'L3+L2']);
  expect(data.lists.map((list) => list.length)).toEqual([1, 1, 1]);

  // A list with a formula is protected; Clear ALL clears L3 alone, and the others follow it.
  calculated = [];
  data.moveLeft();
  data.delete();
  data.clear(0);
  expect(calculated).toEqual([]);
  data.clearAll();
  expect(calculated).toEqual(['L3', 'L3+L2']);
  expect(data.lists).toEqual([[], [], []]);

  // L3 would lead back to itself over L2.
  calculated = [];
  data.moveRight();
  data.moveRight();
  expectError('Formula', () => data.setFormula(new ListFormula(rowOf('L2'))));
  expect(data.formula).toBeNull();

  // Without its formula, L2 stays as it is, and L1 still follows.
  data.clearFormula(1);
  data.put(whole(1));
  expect(calculated).toEqual(['L3+L2']);
  expect(data.lists[1]).toEqual([]);
});

describe('Measures: the inverted column of L2 has the columns 65 to 125 and the rows 8 to 55 of the display; the lock stands '
  + 'at the columns 1 to 9 of the edit line, and L2= begins at 12; the columns of L1 and L3 are an own choice', () => {
  test.each([
    ['data 8 ▼ (−) 1 ▼ 4 ▼ ▶ data ▶ 1', '8|-------|-------;⁻1||;4||;-------||', 1, 65],
    ['data 8 ▼ ▲ data ▶ 1', '8|-------|-------;-------||;||;||', 0, 1],
    ['data 8 ▼ ▲ ▶ ▶ data ▶ 1', '8|-------|-------;-------||;||;||', 2, 130],
  ])('%s', (keys, cells, list, left) => {
    const { screen } = press(new Ti30xCalculator(), keys);

    const expected = newDots();
    drawLists(expected, cells);
    invert(expected, left, 0, 61, 48);
    expect(drawDots(screen.dots, 0, 52)).toBe(drawDots(expected, 0, 52));

    const used = Array.from({ length: screenWidth }, (_, x) => x)
      .filter((x) => screen.dots.slice(52, 64).some((row) => row[x]));
    expect(used.filter((x) => x < 12)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(used.find((x) => x > 9)).toBe(12);
    const line = newDots();
    drawText(line, `L${list + 1}=`, 11, 52);
    const behindLock = (dots: Dots) => drawDots(dots.map((row) => row.slice(11)), 52, screenHeight);
    expect(behindLock(screen.dots)).toBe(behindLock(line));

    // The cursor stands behind the name.
    const cursor = screen.cursor!;
    expect([cursor.left, cursor.top, cursor.pattern.length, cursor.pattern[0]!.length]).toEqual([35, 52, 12, 8]);
    expect(screen.listMarks).toBe(true);
  });
});

test('Measures: the inverted name has the columns 0 to 43 and the rows 60 to 71; that of an opened cell is plain', () => {
  const calculator = press(new Ti30xCalculator(), 'data 5 enter ▶ sto→ data 1 enter');

  let expected = newDots();
  drawText(expected, 'L2', 0, 52);
  drawText(expected, '(', 15, 52);
  drawText(expected, '1', 22, 52);
  drawText(expected, ')', 29, 52);
  drawText(expected, '=', 36, 52);
  invert(expected, 0, 52, 44, 12);
  drawText(expected, '5', 44, 52);
  expect(drawDots(calculator.screen.dots, 52, 64)).toBe(drawDots(expected, 52, 64));

  press(calculator, 'enter');
  expected = newDots();
  drawText(expected, 'L2(1)=5', 0, 52);
  expect(drawDots(calculator.screen.dots, 52, 64)).toBe(drawDots(expected, 52, 64));
});

test('Measures: NAMES is a menu in the large characters, its title inverted', () => {
  const { screen } = press(new Ti30xCalculator(), 'data sto→ data ▼');

  const expected = new Picture(screenWidth, screenHeight);
  for (const [i, line] of ['NAMES', '1:L1', '2:L2', '3:L3'].entries()) {
    DotFont.large.drawText(expected, line, 0, 16 * i);
  }

  expected.invert(0, 0, 60, 16);
  expected.invert(0, 32, 24, 16);
  expect(drawDots(screen.dots)).toBe(drawDots(expected.dots));
  expect(screen.listMarks).toBe(false);
});

test('a long formula scrolls with its lock, as the edit line of a cell does (own choice Edit line)', () => {
  const { screen } = press(new Ti30xCalculator(), 'data sto→ 123456789012345678901234567890');
  expect(screen.cursor!.left).toBe(184);
  const expected = newDots();
  drawText(expected, '89012345678901234567890', 0, 52);
  expect(drawDots(screen.dots, 52, 64)).toBe(drawDots(expected, 52, 64));
});

/** The symbols of the text, which stand between blanks. */
function rowOf(text: string): Row {
  return new Row(...text.split(' ')
    .flatMap((part) => (part === '1.5' ? ['1', '.', '5'] : part === 'nCr' ? [Texts.combinations] : [part]))
    .map((part) => new EntrySymbol(part)));
}

function whole(value: number): Ti30xResult {
  return Ti30xResult.choose(Value.exact(Rational.fromInteger(value)), true, false);
}

/** The cells without a highlight, and the lines around them. */
function drawLists(dots: Dots, cells: string): void {
  for (const [y, texts] of cells.split(';').entries()) {
    for (const [x, text] of texts.split('|').entries()) {
      drawText(dots, text, columns[x]!, 12 * y);
    }
  }

  for (let y = 0; y < 50; y++) {
    dots[y]![63] = true;
    dots[y]![128] = true;
  }

  dots[50]!.fill(true);
}

/** Characters of 5 × 7 dots in places of 8 × 12, one column and two rows inside them. */
function drawText(dots: Dots, text: string, left: number, top: number): void {
  for (const [i, character] of [...text].entries()) {
    drawGlyph(dots, character, left + (8 * i) + 1, top + 2);
  }
}
