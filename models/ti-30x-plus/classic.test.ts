import { expect, test } from 'vitest';
import content from './cases/ti-30x-plus.json';
import * as ClassicForm from './classic-form';
import { DotFont } from './dot-font';
import { Evaluator } from './evaluator';
import {
  AbsoluteTemplate, EntrySymbol, ExponentialTemplate, FractionTemplate, type Item, LogarithmTemplate, MixedTemplate,
  PowerTemplate, ReciprocalTemplate, RootTemplate, Row, SeriesTemplate, Template, Texts,
} from './items';
import type { AngleUnit } from './number-format';
import { RandomSequence } from './random-sequence';
import { Rational } from './rational';
import { lineHeight, type Ti30xScreen } from './screen';
import { check, press, readCases, readNewestPair } from './shared-cases';
import { Ti30xCalculator } from './ti30x-calculator';
import { Ti30xException } from './ti30x-error';
import { Value } from './value';

/** REQ-04, REQ-05, REQ-09, REQ-11: Classic, where it is not a case of the shared file. */

const chooseClassic = 'mode ▼ ▼ ▼ ▼ ▼ ▶ enter';

/** Sets CLASSIC, from the home screen. */
const setClassic = `${chooseClassic} clear`;

/** The checks between the keys of a shared case. */
const checks = /\[[^\]]*\]|<(?:[^>]|>(?=0))*>|\{[^}]*\}/g;

/** The newest result; one that is broken into two lines (Own choice of story 5: Wide result) is joined. */
function readResult(screen: Ti30xScreen): string {
  const [before, last] = screen.lines.slice(0, -1).slice(-2);
  return before !== undefined && last !== undefined && last.lastIndexOf('|') === 0 && before.lastIndexOf('|') === 0
    ? before.slice(1) + last.slice(1)
    : readNewestPair(screen).split('|').at(-1)!;
}

/**
 * Own choice "From MathPrint into one line": each entry that a case of the shared file evaluates in MATHPRINT is
 * evaluated once more after CLASSIC was set. The result, or the error, is the one of MathPrint in one line.
 */
test('the entries of the shared cases keep their value in one line', () => {
  let compared = 0;
  const problems: string[] = [];
  for (const { steps } of readCases(content).filter((row) => !row.steps.includes(chooseClassic))) {
    for (const enter of steps.matchAll(/(?<=^|\s)enter(?=\s|$)/g)) {
      const typed = steps.slice(0, enter.index);
      const keys = typed.replace(checks, ' ');
      const inClassic = press(new Ti30xCalculator(), keys);
      const { screen } = inClassic;
      if (screen.cursor === null || screen.second || screen.listMarks
        || / ↑ ?↓?$|^x\||^op=|^Expr=/.test(screen.lines[0]!)) {
        // enter works in a menu, in the history, after 2nd, or in the data editor, a field of OPS or DISTR, the screens of
        // the function table, and the page of the stored operation, which evaluate no entry, and the page and the
        // questions of the expression evaluation, whose CLASSIC is a case of the shared file.
        continue;
      }

      press(inClassic, setClassic);
      expect(inClassic.screen.lines.at(-1)).not.toContain('{');
      press(inClassic, 'enter');

      const inMathPrint = press(new Ti30xCalculator(), `${keys} enter`);
      compared++;
      if (inMathPrint.screen.lines[0] === 'Error') {
        if (inMathPrint.screen.lines.join('\n') !== inClassic.screen.lines.join('\n')) {
          problems.push(`${typed} enter: another error`);
        }

        continue;
      }

      // The result of MathPrint, pasted in CLASSIC, is the text that the result of Classic must have.
      press(inMathPrint, `${setClassic} ▲ enter`);
      const expected = inMathPrint.screen.lines.at(-1)!.replaceAll('⁻', '-');
      const actual = readResult(inClassic.screen);
      if (expected !== actual) {
        problems.push(`${typed} enter: ${actual} in Classic, ${expected} in MathPrint`);
      }
    }
  }

  expect(problems).toEqual([]);
  expect(compared).toBeGreaterThan(200);
}, 300_000);

/**
 * The same for 5000 entries of a fixed random sequence, which also mix templates with symbols of Classic, functions,
 * unit signs, factorials, nCr, nPr, and random numbers from the same start, in each angle unit: each that MathPrint can
 * evaluate has the same result in one line.
 */
test('random entries keep their value in one line', () => {
  const random = new SeededRandom(12);
  const units = ['Degree', 'Radian', 'Gradian'] as const;
  const problems: string[] = [];
  let compared = 0;
  for (let i = 0; i < 5_000; i++) {
    const entry = createRow(random, 3);
    const unit = units[random.next(3)]!;
    const line = ClassicForm.of(entry);
    expect(line.items.some((item) => item instanceof Template)).toBe(false);
    const expected = evaluate(entry, unit);
    if (expected !== null) {
      compared++;
      const actual = evaluate(line, unit);
      if (expected !== actual) {
        problems.push(`${entry.toText()} is ${expected} in ${unit}, but ${line.toText()} is ${actual}`);
      }
    }
  }

  expect(problems).toEqual([]);
  expect(compared).toBeGreaterThan(1_000);
}, 300_000);

/** Own choice "From MathPrint into one line": which parts get parentheses. */
test.each([
  ['n/d 1 ▼ 2', '1⁄2'],
  ['(−) n/d 1 ▼ 2 ▶ × n/d 3 ▼ 4', '⁻1⁄2*3⁄4'],
  ['n/d 1 ▼ 2 ▶ 2nd √ 3', '(1⁄2)√(3)'],
  ['n/d 1 ▼ 2 ▶ 3', '(1⁄2)3'],
  ['n/d 1 + 2 ▼ 2 π', '(1+2)⁄(2π)'],
  ['n/d 2nd √ 2 ▶ ▼ (−) 2 x²', '√(2)⁄⁻2²'],
  ['n/d ( 1 + 2 ▼ 3', '(1+2)⁄3'],
  ['n/d n/d 1 ▼ 2 ▶ ▼ 3', '(1⁄2)⁄3'],
  ['4 2nd U 1 ▼ 2 ▶ x²', '(4␣1⁄2)²'],
  ['2nd U (−) 4 ▶ 1 ▼ 2', '(⁻4)␣1⁄2'],
  ['3 2nd ⁿ√ 8 ▶ + 1', '3ˣ√8+1'],
  ['2 × 2nd ⁿ√ 1 + 2 ▶ 4 + 4 ▶ x²', '2*((1+2)ˣ√(4+4))²'],
  ['2nd √ 9 + 16 ▶ 3', '√(9+16)3'],
  ['10 xⁿ (−) 2', '10^⁻2'],
  ['2 xⁿ 3 ▶ xⁿ 2', '2^3^2'],
  ['2 xⁿ 3 xⁿ 2', '2^(3^2)'],
  ['2 xⁿ 3 ▶ 5', '(2^3)5'],
  ['2 xⁿ 3 ▶ x² xⁿ 2 ▶ 2nd %', '((2^3)²^2)%'],
  ['5 2nd 1/x', '1⁄5'],
  ['2 xⁿ 3 ▶ math ▶ ▶ 1', '(2^3)°'],
  ['n/d 1 ▼ 2 ▶ math ▶ ▶ 4', '(1⁄2)ʳ'],
  ['n/d 1 ▼ 2 ▶ math ▶ ▶ 6', '1⁄2▸DMS'],
  ['math ◀ 1 n/d 1 ▼ 2 ▶ 2nd , n/d 3 ▼ 4 ▶ )', 'P▸Rx(1⁄2,3⁄4)'],
  ['math ◀ 1 2 2nd , (−) n/d 3 ▼ 4 ▶ )', 'P▸Rx(2,⁻3⁄4)'],
  ['2 xⁿ 1 math ▶ ▶ 1 30 math ▶ ▶ 2 ▶ + 1', '2^1°30′+1'],
  ['n/d sin 30 ▼ 2', 'sin(30)⁄2'],
  ['n/d 2 sin 30 ) ▼ cos 60 )', '(2sin(30))⁄cos(60)'],
  ['n/d 1 ▼ 2 ▶ e□ 3', '(1⁄2)e^(3)'],
  ['e□ 3 ▶ n/d 2', 'e^(3)⁄2'],
  ['2 xⁿ 3 ▶ e□ e□ 5 ▶ xⁿ 2', '2^3⏨^(5)^2'],
  ['2 xⁿ e□ 3', '2^e^(3)'],
  ['e□ ( 1 + 2', 'e^((1+2))'],
  ['ln ln ln 2 + 1 ▶ ln 5', 'logBASE(ln(5),2+1)'],
  ['ln n/d 1 ▼ 2 ▶ )', 'ln(1⁄2)'],
  ['n/d 1 ▼ 2 ▶ math ▶ 1 5', '(1⁄2)abs(5)'],
  ['math ▶ 1 n/d 1 ▼ 2', 'abs(1⁄2)'],
  ['math ▶ 1 ( 1 + 2 ▶ xⁿ 2 ▶ 3', '(abs((1+2))^2)3'],
  ['math 5 1 ▶ n/d 8 ▼ 2 ▶ ▶ x xⁿ 2', 'sum(x^2,x,1,8⁄2)'],
  ['math 6 1 ▶ 5 ▶ math ▶ 6 x 2nd , 3', 'prod(min(x,3),x,1,5)'],
  ['n/d math 5 1 ▶ 2 ▶ x ▶ ▶ ▶ ▼ 3', 'sum(x,x,1,2)⁄3'],
  ['math 5', 'sum(,x,,)'],
  ['4 2nd U 1 ▼ 2 ▶ math 1', '4␣1⁄2▸n/d◂▸Un/d'],
  ['2 xⁿ 3 ▶ prb', '(2^3)!'],
  ['2 xⁿ 3 prb ▶ ▶ prb prb 5', '2^3! nCr 5'],
  ['n/d 6 ▼ 2 ▶ prb', '(6⁄2)!'],
  ['4 2nd U 1 ▼ 2 ▶ prb', '(4␣1⁄2)!'],
  ['3 2nd ⁿ√ 8 ▶ prb', '(3ˣ√8)!'],
  ['5 2nd 1/x prb', '(1⁄5)!'],
  ['2nd √ 9 ▶ prb', '√(9)!'],
  ['n/d 6 ▼ 2 ▶ prb prb n/d 4 ▼ 2', '6⁄2 nCr 4⁄2'],
  ['3 2nd ⁿ√ 8 ▶ prb prb prb (−) n/d 4 ▼ 2', '3ˣ√8 nPr ⁻4⁄2'],
  ['n/d 4 prb ▼ 5 prb prb 2', '4!⁄(5 nCr 2)'],
  ['n/d 2nd random 1 ▼ 2nd random 2 1 2nd , 6', 'rand⁄randint(1,6)'],
  ['n/d 6 ▼ 2 ▶ 2nd base n ◀ 1 n/d 4 ▼ 2', '6⁄2 and 4⁄2'],
  ['2 xⁿ 3 ▶ 2nd base n ◀ 7 3 2nd ⁿ√ 8', '2^3 nand 3ˣ√8'],
  ['n/d 2nd F 2nd F 2nd base n ▶ 1 ▼ 2nd A 2', 'FFʰ⁄A2'],
  ['n/d 1 2nd base n ◀ 2 2 ▼ 3', '(1 or 2)⁄3'],
  ['2 xⁿ 3 ▶ 2nd A', '(2^3)A'],
  ['2 xⁿ 3 ▶ 2nd base n ▶ 1', '(2^3)ʰ'],
  ['n/d 6 ▼ 2 ▶ 2nd base n 1', '6⁄2▸Hex'],
  ['n/d', '⁄'],
  ['1 + n/d 2', '1+2⁄'],
  ['2nd √', '√()'],
  ['2 xⁿ', '2^'],
])('%s is written as %s', (keys, line) => {
  const calculator = press(new Ti30xCalculator(), `${keys} ${setClassic}`);
  expect(calculator.screen.lines.at(-1)).toBe(line);
});

/** Own choice: a paste that makes the entry longer than 300 symbols is refused; its form in one line counts. */
test('a paste in one line can be too long', () => {
  // The root is one symbol in MathPrint and two in one line, √( and ).
  const calculator = new Ti30xCalculator();
  press(calculator, `2nd √ 4 enter ${setClassic} ${'1'.repeat(296)} +`);
  press(calculator, '▲ ▲ enter');
  expect(calculator.screen.lines.at(-1)!.endsWith('1+√(4)')).toBe(true);

  press(calculator, '◀ ◀ ◀ ▲ ▲ enter');
  expect(calculator.screen.lines).toEqual(['Error', 'Expression', 'is too long', '']);
});

/**
 * Own choice "Drawing": in CLASSIC a line has 16 rows, also with x², and each symbol takes whole places; in MATHPRINT
 * x² makes its line higher.
 */
test('a line of Classic has 16 rows', () => {
  const classic = check('Own choice: Drawing', `${setClassic} 3 x² + 1 n/d 8 enter [3²+1⁄8|73⁄8]`).screen;
  expect(classic.cursor!.top).toBe(lineHeight);
  expectText(classic, '3²+1⁄8', 0);

  const mathPrint = check('G p. 9', '3 x² enter [3²|9]').screen;
  expect(mathPrint.cursor!.top).toBeGreaterThan(lineHeight);

  // The line keeps its height after MATHPRINT is set, and the cursor stands below it.
  const kept = check(
    'Own choice: Change of the mode', `${setClassic} 3 x² enter mode ▼ ▼ ▼ ▼ ▼ enter clear <3²|9; >`).screen;
  expect(kept.cursor!.top).toBe(lineHeight);

  const symbols = check(
    'Own choice: Drawing', `${setClassic} 2nd √ 4 2nd U 2 xⁿ 3 2nd ⁿ√ 5 2nd 1/x [√(4␣2^3ˣ√5⁻¹]`).screen;
  expectText(symbols, '√(4␣2^3ˣ√5⁻¹', 0);
  expect([symbols.cursor!.left, symbols.cursor!.top]).toEqual([12 * 12, 0]);

  // On a symbol of two places, the cursor covers both.
  const covering = check('Own choice: Keys', `${setClassic} 5 2nd 1/x ◀ [5⁻¹]`).screen.cursor!;
  expect([covering.left, covering.pattern[0]!.length]).toEqual([12, 24]);
});

/** p. 15. */
test('the thick slash of n/d looks different from the thin one of ÷', () => {
  const thick = check('G p. 15', `${setClassic} 1 n/d 8 [1⁄8]`).screen;
  const thin = check('G p. 15', `${setClassic} 1 ÷ 8 [1/8]`).screen;
  const countDots = (screen: Ti30xScreen) => screen.dots.flat().filter((isSet) => isSet).length;

  expectText(thick, '1⁄8', 0);
  expectText(thin, '1/8', 0);
  expect(countDots(thick)).toBeGreaterThan(countDots(thin));
});

/** The characters of the normal font from the left end of a line of 16 rows. */
function expectText(screen: Ti30xScreen, text: string, line: number): void {
  const font = DotFont.large;
  const wrong = new Set<string>();
  for (const [place, character] of [...text].entries()) {
    for (let row = 0; row < DotFont.glyphRows; row++) {
      for (let column = 0; column < DotFont.glyphColumns; column++) {
        const dot = screen.dots[(line * font.height) + font.glyphTop + (row * font.scale)]![
          (place * font.width) + font.glyphLeft + (column * font.scale)];
        if (DotFont.isSet(character, column, row) !== dot) {
          wrong.add(character);
        }
      }
    }
  }

  expect([...wrong]).toEqual([]);
}

/** The result in one line, the error, or null for a syntax error. */
function evaluate(entry: Row, unit: AngleUnit): string | null {
  try {
    const { result } = Evaluator.evaluate(
      entry, Value.exact(Rational.create(2n, 3n)), (name) => Value.exact(Rational.fromInteger(name === 'x' ? 0 : -3)),
      unit, new RandomSequence(5n));
    return ClassicForm.of(result.shown).toText();
  } catch (error) {
    if (error instanceof Ti30xException) {
      return error.error === 'Syntax' ? null : error.error;
    }

    throw error;
  }
}

/** The sequence of `new Random(seed)` of .NET, so that the entries are those of the C# tests. */
class SeededRandom {
  static readonly #largest = 2_147_483_647;
  readonly #seeds: number[] = Array.from({ length: 56 }, () => 0);
  #first = 0;
  #second = 21;

  constructor(seed: number) {
    const seeds = this.#seeds;
    let next = 161_803_398 - seed;
    let number = 1;
    seeds[55] = next;
    for (let i = 1; i < 55; i++) {
      const place = (21 * i) % 55;
      seeds[place] = number;
      number = wrap(next - number);
      next = seeds[place];
    }

    for (let round = 0; round < 4; round++) {
      for (let i = 1; i < 56; i++) {
        seeds[i] = wrap(seeds[i]! - seeds[1 + ((i + 30) % 55)]!);
      }
    }
  }

  /** A whole number of 0 or more below the limit. */
  next(limit: number): number {
    this.#first = (this.#first % 55) + 1;
    this.#second = (this.#second % 55) + 1;
    let number = this.#seeds[this.#first]! - this.#seeds[this.#second]!;
    number = wrap(number === SeededRandom.#largest ? number - 1 : number);
    this.#seeds[this.#first] = number;
    return Math.trunc(number * (1 / SeededRandom.#largest) * limit);
  }
}

function wrap(number: number): number {
  return number < 0 ? number + 2_147_483_647 : number;
}

const functions: readonly string[] = [
  'sin(', 'sin⁻¹(', 'sinh(', 'sinh⁻¹(', 'cos(', 'cos⁻¹(', 'tan(', 'tan⁻¹(', 'tanh(', Texts.polarToX, Texts.polarToY,
  Texts.rectangularToR, Texts.rectangularToTheta, Texts.naturalLogarithm, Texts.commonLogarithm, Texts.logarithmToBase,
  Texts.powerOfE, Texts.powerOfTen, Texts.leastCommonMultiple, Texts.greatestCommonDivisor, Texts.absolute, Texts.round,
  Texts.wholePart, Texts.fractionalPart, Texts.floor, Texts.minimum, Texts.maximum, Texts.modulo,
];

/** Nothing between two operands is an implied multiplication, or joins two numbers. */
const operators: readonly string[] = [
  Texts.add, Texts.subtract, Texts.multiply, Texts.divide, '', '', Texts.power, Texts.root, Texts.fractionSlash,
  Texts.mixedSpace, Texts.combinations, Texts.permutations,
];

const signs: readonly string[] = [
  Texts.square, Texts.square, Texts.percent, Texts.reciprocal, Texts.degree, Texts.degree, Texts.minute, Texts.second,
  Texts.radian, Texts.gradian, Texts.factorial, Texts.factorial,
];

/** A sum of products with small numbers; the depth limits templates and parentheses. */
function createRow(random: SeededRandom, depth: number): Row {
  const row = new Row();
  const add = (text: string) => {
    if (text !== '') {
      row.add(new EntrySymbol(text));
    }
  };
  const operands = 1 + random.next(3);
  for (let i = 0; i < operands; i++) {
    if (i > 0) {
      add(operators[random.next(operators.length)]!);
    }

    add(random.next(5) === 0 ? Texts.negative : '');
    addOperand(row, random, depth);
    for (let after = random.next(6); after < 2; after++) {
      if (depth > 0 && random.next(2) === 0) {
        row.add(new PowerTemplate(createRow(random, depth - 1)));
      } else {
        add(signs[random.next(signs.length)]!);
      }
    }
  }

  return row;
}

function addOperand(row: Row, random: SeededRandom, depth: number): void {
  const symbol = (text: string) => new EntrySymbol(text);
  const isFirst = () => random.next(2) === 0;
  const field = () => createRow(random, depth - 1);

  // Mostly a digit: most other bounds are no whole numbers.
  const bound = () => (random.next(8) === 0 ? field() : new Row(symbol(`${random.next(10)}`)));
  const addAll = (items: readonly Item[]) => {
    for (const item of items) {
      row.add(item.clone());
    }
  };
  const addArguments = (parts: readonly Row[]) => {
    for (const [index, part] of parts.entries()) {
      addAll(index > 0 ? [symbol(Texts.comma), ...part.items] : part.items);
    }
  };

  switch (random.next(depth > 0 ? 25 : 6)) {
    case 4:
      row.add(symbol(isFirst() ? 'x' : 'y'));
      break;
    case 5:
      row.add(symbol(isFirst() ? Texts.pi : Texts.answer));
      break;
    case 6:
    case 7:
      row.add(symbol(isFirst() ? Texts.open : Texts.squareRoot));
      addAll(field().items);
      if (random.next(5) > 0) {
        row.add(symbol(Texts.close));
      }

      break;
    case 8:
    case 9:
      row.add(new FractionTemplate(field(), field()));
      break;
    case 10:
      row.add(new MixedTemplate(field(), field(), field()));
      break;
    case 11:
      row.add(new RootTemplate(null, field()));
      break;
    case 12:
      row.add(new RootTemplate(field(), field()));
      break;
    case 13:
      row.add(new ReciprocalTemplate(field()));
      break;
    case 14:
    case 15: {
      // Now and then with a wrong number of arguments, and without the closing parenthesis.
      const name = symbol(functions[random.next(functions.length)]!);
      const count = name.function!.arguments + (random.next(20) === 0 ? 1 : 0);
      row.add(name);
      addArguments(Array.from({ length: count }, field));
      if (random.next(5) > 0) {
        row.add(symbol(Texts.close));
      }

      break;
    }

    case 16:
    case 17:
      row.add(new ExponentialTemplate(isFirst(), field()));
      break;
    case 18:
      row.add(new LogarithmTemplate(field(), field()));
      break;
    case 19:
      row.add(new AbsoluteTemplate(field()));
      break;
    case 20:
    case 21:
      row.add(new SeriesTemplate(isFirst(), bound(), bound(), field()));
      break;
    case 22: {
      // sum( or prod( of Classic, now and then without its last argument.
      row.add(symbol(isFirst() ? Texts.sum : Texts.product));
      const parts = [field(), new Row(symbol(isFirst() ? 'x' : 'y')), bound(), bound()];
      addArguments(parts.slice(0, random.next(20) === 0 ? 3 : 4));
      row.add(symbol(Texts.close));
      break;
    }

    case 23:
      row.add(symbol(Texts.random));
      break;
    case 24: {
      // Mostly from a digit to a larger number, now and then with one bound only.
      const bounds = [
        bound(), random.next(8) === 0 ? field() : new Row(symbol('1'), symbol(`${random.next(10)}`)),
      ];
      row.add(symbol(Texts.randomInteger));
      addArguments(bounds.slice(0, random.next(20) === 0 ? 1 : 2));
      row.add(symbol(Texts.close));
      break;
    }

    default:
      row.add(symbol(`${random.next(10)}`));
  }
}
