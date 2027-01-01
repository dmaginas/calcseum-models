import { expect, test } from 'vitest';
import { Evaluator } from './evaluator';
import { FunctionTable } from './function-table';
import { Functions } from './functions';
import { EntrySymbol, Row } from './items';
import { RandomSequence } from './random-sequence';
import { Rational } from './rational';
import { Regression } from './regression';
import { check, press, readNewestPair } from './shared-cases';
import { Statistics } from './statistics';
import { expectError, parse, parseDecimal } from './test-values';
import { Ti30xCalculator } from './ti30x-calculator';
import { Ti30xResult } from './ti30x-result';
import { Value } from './value';

/**
 * REQ-15, REQ-18: f( and g( in an entry, the checks of their texts, the equations that RegEQ→ stores, and the rows of a
 * table, where they are no case of the shared file (sections Function table and Own choices of story 4 of
 * ti30x-behaviour.md).
 */

const whole = (number: number): Value => Value.exact(Rational.fromInteger(number));
const resultOf = (value: Value): Ti30xResult => Ti30xResult.choose(value, true, false);
const numbers = (text: string): Rational[] => text.split(' ').map(parseDecimal);

/** Symbols with blanks between them; the digits of a number stand together. */
const rowOf = (symbols: string): Row => new Row(...symbols.split(' ').filter((part) => part !== '')
  .flatMap((part) => (/^[0-9]/.test(part) ? [...part] : [part])).map((text) => new EntrySymbol(text)));

/** Evaluates an entry with the texts of the functions; y is 3, all other variables are 7. */
function evaluate(f: string, g: string, entry: string): Ti30xResult {
  const functions = new Functions();
  functions.setAt(0, rowOf(f));
  functions.setAt(1, rowOf(g));
  return Evaluator.evaluate(
    rowOf(entry), whole(0), (name) => whole(name === 'y' ? 3 : 7), 'Degree', new RandomSequence(0n), false, false, null,
    null, null, functions).result;
}

/** Own choice Order of the errors: Syntax, an empty function, a circle, also behind another function. */
test.each([
  ['1 +', '', 'f( 1 )', 'Syntax'],
  ['g( x ) +', '', 'f( 1 )', 'Syntax'],
  ['g( x )', 'x +', 'f( 1 )', 'Syntax'],
  ['g( x )', 'x → y', 'f( 1 )', 'Syntax'],
  ['i ∠', '', 'f( 1 )', 'Syntax'],
  ['g( x )', '', 'f( 1 )', 'InvalidFunction'],
  ['f( x ) + g( x )', '', 'f( 1 )', 'InvalidFunction'],
  ['g( x )', 'g( x )', 'f( 1 )', 'MemoryLimit'],
  ['g( x )', '1 + f( x )', 'g( 1 )', 'MemoryLimit'],
  // Nothing is evaluated before the circle is found, not even 1÷0.
  ['f( x )', '', '1 ÷ 0 + f( 1 )', 'MemoryLimit'],
  ['x', '', 'f( )', 'Syntax'],
  ['x', '', 'f( 1 , 2 )', 'Argument'],
  ['1 ÷ x', '', 'f( 0 )', 'DivisionByZero'],
] as const)('with f(x)=%s and g(x)=%s, %s gives %s', (f, g, entry, error) => {
  expectError(error, () => evaluate(f, g, entry));
});

/** A function that the entry does not use may be wrong; own choice Value of f( and g(. */
test.each([
  ['x + 1', 'x +', 'f( 1 )', '2'],
  ['x ² + 1', '', '2 f( 3 ) ²', '200'],
  ['x', '', '⁻ f( 3 ) ²', '⁻9'],
  ['y x', '', 'f( 2 y )', '18'],
  ['x ÷ 3', '2 x', 'g( f( 6 ) )', '4'],
  ['sum( x , x , 1 , 3 ) + x', '', 'f( 10 )', '16'],
  ['x', '', 'f( 2', '2'],
  // Own choices of story 5: a complex value goes through f, as through an entry.
  ['x ²', '', 'f( i )', '⁻1'],
  ['x + i', '', 'f( 1 )', '1+i'],
])('with f(x)=%s and g(x)=%s, %s is %s', (f, g, entry, expected) => {
  expect(evaluate(f, g, entry).shown.toText()).toBe(expected);
});

/**
 * Own choices of story 14: the sums in functions count together, also outside of a loop; one inside of a loop takes the
 * place of its term.
 */
test.each([
  ['sum( x , x , 1 , 10000 )', 'f( x )', 'g( 1 )', false],
  ['sum( x , x , 1 , 10000 )', 'f( x ) + f( x )', 'g( 1 )', true],
  ['sum( x , x , 1 , 5000 )', 'f( x ) + f( x )', 'g( 1 )', false],
  ['sum( x , x , 1 , 5000 )', 'f( x ) + f( x ) + sum( x , x , 1 , 1 )', 'g( 1 )', true],
  ['sum( x , x , 1 , 100 )', '', 'sum( f( x ) , x , 1 , 100 )', false],
  ['sum( x , x , 1 , 101 )', '', 'sum( f( x ) , x , 1 , 100 )', true],
])('with f(x)=%s and g(x)=%s, %s gives Break: %s', (f, g, entry, breaks) => {
  if (breaks) {
    expectError('Break', () => evaluate(f, g, entry));
  } else {
    evaluate(f, g, entry);
  }
}, 60_000);

/**
 * Own choices Nesting and Checks in an entry: 50 parentheses and functions may be open, those of the entry and of the
 * functions counted together; more are an error and no stack overflow.
 */
test.each([
  [16, 16, 16, false],
  [17, 16, 16, true],
  [16, 17, 16, true],
  [16, 16, 17, true],
  [49, 49, 49, true],
])('%i open in the entry, %i in f, and %i in g are too many: %s', (inEntry, inF, inG, isTooLong) => {
  // f( and g( are open too.
  const deep = (count: number) => 'cos( '.repeat(count);
  const evaluateDeep = () => evaluate(`${deep(inF)}g( x )`, `${deep(inG)}x`, `${deep(inEntry)}f( 1 )`);
  if (isTooLong) {
    expectError('ExpressionTooLong', evaluateDeep);
  } else {
    evaluateDeep();
  }
});

/** The limit is found fast, also if every symbol of the longest entry and of f(x) calls a function. */
test('many calls are checked once', () => {
  expectError('ExpressionTooLong', () =>
    evaluate('g( x ) '.repeat(100), `${'cos( '.repeat(50)}x`, 'f( x ) '.repeat(100)));
});

/**
 * REQ-15, own choice RegEQ→: with keys, each equation goes into g(x), in the form of the set mode, and g( gives the 10
 * digits of y′(. The coefficients are those of `regression.test.ts`; the lines and the exact fits are an own
 * calculation.
 */
test.each([
  [0, '1 2 3 4 5', '2 5 9 15 22', '5*x-4.4', '5*x-4.4'],
  [1, '1 2 3 4 5', '2 5 9 15 22', '3.8*x', '3.8*x'],
  [2, '1 2', '3 2', '2/x+1', '2/x+1'],
  [3, '1 2 3 4 5', '2 5 9 15 22', '0.7142857142857*x²+0.7142857142857*x+0.6', '0.7142857142857*x²+0.7142857142857*x+0.6'],
  [4, '0 1 2 3', '1 2 9 28', '1*x^{3}+0*x²+0*x+1', '1*x^3+0*x²+0*x+1'],
  [5, '1 2 3 4 5', '2 5 9 15 22', '⁻0.54740957914+11.64222329568*ln(x)', '⁻0.54740957914+11.64222329568*ln(x)'],
  [6, '1 2 3 4 5', '2 5 9 15 22', '1.894415293099*x^{1.483940132776}', '1.894415293099*x^1.483940132776'],
  [7, '0 1 2 3 4', '10 14 23 35 48', '9.875259892315*1.499830732542^{x}', '9.875259892315*1.499830732542^x'],
  [8, '0 1 2 3 4', '10 14 23 35 48', '9.875259892315*e^{0.405352256769*x}', '9.875259892315*e^(0.405352256769*x)'],
])('the regression %i of %s and %s stores %s', (item, x, y, text, classicText) => {
  const regression = Regression.all()[item]!;
  const estimate = Ti30xResult.formatDecimal(Statistics.estimate(
    Statistics.ofRegression(regression, numbers(x), numbers(y)), Statistics.estimateY, parse('6')).number);
  for (const isClassic of [false, true]) {
    const calculator = new Ti30xCalculator();
    press(calculator, isClassic ? 'mode ▼ ▼ ▼ ▼ ▼ ▶ enter clear' : '');
    press(calculator, `data ${x.replaceAll(' ', ' ▼ ')} ▼ ▶ ${y.replaceAll(' ', ' ▼ ')} enter`);
    press(calculator, `2nd data ${'▼ '.repeat(3 + item)} enter ▼ ▼ ▼ ▶ ▶ enter enter clear table 1 ▼`);
    expect(calculator.screen.lines).toEqual([`g(x)=${isClassic ? classicText : text} ↑↓`]);

    press(calculator, '2nd quit table 3 6 ) enter');
    expect(readNewestPair(calculator.screen)).toBe(`g(6)|${estimate}`);
  }
});

/** Own choice RegEQ→: signs, 0, and a coefficient with an exponent. */
test.each([
  [0, '-2 -5', '⁻2*x-5'],
  [0, '0 0', '0*x+0'],
  [2, '-1 -3', '⁻1/x-3'],
  [3, '1 -2 -3', '1*x²-2*x-3'],
  [4, '-1 -2 3 -4', '⁻1*x^{3}-2*x²+3*x-4'],
  [5, '2 -3', '2-3*ln(x)'],
  [6, '2 -3', '2*x^{⁻3}'],
  [8, '2 -3', '2*e^{⁻3*x}'],
  [1, '1.5E-12', '1.5E⁻12*x'],
  [0, '1 -1.5E15', '1*x-1.5E15'],
])('the equation %i with the coefficients %s is %s', (item, coefficients, expected) => {
  expect(Regression.all()[item]!.write(numbers(coefficients)).toText()).toBe(expected);
});

/**
 * Own choice Columns: a row that was calculated keeps its values and their forms, also after it has left the screen, so
 * that a random number stays. Each row is calculated only once.
 */
test('rows keep their values while the table is open', () => {
  let calls = 0;
  const table = new FunctionTable([1], () => resultOf(whole(++calls)), { start: whole(0), step: whole(1) });
  expect(calls).toBe(3);
  for (let i = 0; i < 5; i++) {
    table.moveDown();
  }

  expect([table.row, table.top]).toEqual([5, 3]);
  expect(calls).toBe(6);
  for (let i = 0; i < 5; i++) {
    table.moveUp();
  }

  table.moveRight();
  expect([table.row, table.top, table.column, calls]).toEqual([0, 0, 1, 6]);
  expect(table.value!.text).toBe('1');
});

/** Own choice Table with x = ?: three rows and no more; an empty one has no value to change. */
test('typed rows stay within the three', () => {
  const table = new FunctionTable([0, 1], (index, x) => (index === 0 ? resultOf(x) : null));
  table.moveUp();
  table.toggle();
  expect([table.row, table.value]).toEqual([0, null]);
  table.put(resultOf(whole(4)));
  table.moveRight();
  table.moveRight();
  table.moveRight();
  expect([table.column, table.value, table.canType]).toEqual([2, null, false]);
  for (let i = 0; i < 4; i++) {
    table.moveDown();
  }

  expect([table.row, table.top]).toEqual([2, 0]);
  expect(table.isEmpty(0)).toBe(false);
  expect(table.isEmpty(1)).toBe(true);
});

/**
 * Own choice Checks in an entry: more than 50 open parentheses, f( of the cell counted too, are an error at CALC and
 * not in each cell, also with `x = ?`.
 */
test.each([
  [49, '', 0, false],
  [50, '', 0, true],
  [30, 'table 3', 30, true],
])('%i open in f with %s and %i in g are too many at CALC: %s', (inF, call, inG, isTooLong) => {
  for (const isAsking of [false, true]) {
    const calculator = new Ti30xCalculator();
    press(
      calculator,
      `table 1 ${'( '.repeat(inF)} ${call} x enter ${'( '.repeat(inG)} ${inG > 0 ? 'x' : ''} enter ▼ ▼ `
        + `${isAsking ? '▶' : ''} enter enter`);
    expect(calculator.screen.lines[1]).toBe(isTooLong ? 'Expression' : isAsking ? '›||' : '›0|0|');
    if (isTooLong) {
      press(calculator, 'clear');
      expect(calculator.screen.lines.at(-1)).toBe('›CALC');
    }
  }
});

/**
 * Own choice Long calculations: the terms of all cells of one key press count together, and Break is shown as a
 * message. Then the table and the typed line are as before; only another error stays in its cell. f(x) and g(x) have as
 * many terms as x says, and Argument for an x below 1.
 */
test.each([
  // CALC: the rows together, and both columns together.
  ['enter enter 3000 ▼ 300 ▼ ▼ enter <x|f(x)|; ›3000|3000|; 3300|3300|; 3600|3600|; x=3000>'],
  ['enter enter 3000 ▼ 500 ▼ ▼ enter <Error; ; Break; > clear <TABLE SETUP ↑; Start=3000; Step=500; [Auto] x = ?; ›CALC>'],
  ['enter math 5 1 ▶ x ▶ ▶ 1 enter 1600 ▼ 10 ▼ ▼ enter <x|f(x)|g(x); ›1600|1600|1600; 1610|1610|1610; 1620|1620|1620; x=1600>'],
  ['enter math 5 1 ▶ x ▶ ▶ 1 enter 1700 ▼ 10 ▼ ▼ enter <Error; ; Break; >'],
  // ▼ and ▲, twice, because no row is kept.
  ['enter enter (−) 3000 ▼ 4500 ▼ ▼ enter ▼ ▼ ▼ <Error; ; Break; > clear <x|f(x)|; -3000|Error|; 1500|1500|; ›6000|6000|; x=6000> ▼ <Error; ; Break; > clear ▲ <x|f(x)|; -3000|Error|; ›1500|1500|; 6000|6000|; x=1500>'],
  ['enter enter (−) 3000 ▼ (−) 14000 ▼ ▼ enter ▲ <Error; ; Break; > clear <x|f(x)|; ›-3000|Error|; -17000|Error|; -31000|Error|; x=-3000> ▲ <Error; ; Break; >'],
  // A typed x.
  ['enter enter ▼ ▼ ▶ enter enter 5 enter ▲ 10001 enter <Error; ; Break; > clear <x|f(x)|; ›5|5|; ||; ||; x=10001> clear 0 enter <x|f(x)|; 0|Error|; ›||; ||; x=>'],
])('Break changes nothing in the table: %s', (steps) => {
  check('Break', `table 1 math 5 1 ▶ x ▶ ▶ 1 ${steps}`);
}, 60_000);

/** Own choice List formulas: a changed function calculates no list, as a changed variable does not. */
test('a changed function calculates no list', () => {
  check(
    'L2 = f(L1)',
    'table 1 x x² 2nd quit data 3 enter ▶ sto→ table 2 data 1 ) enter ▲ <3|›9|-------; -------|-------|; ||; ||; [L2(1)=]9>'
      + ' table 1 clear 2 x 2nd quit data <›3|9|-------; -------|-------|; ||; ||; L1(1)=3> 4 enter '
      + '<4|8|-------; ›-------|-------|; ||; ||; L1(2)=>');
});
