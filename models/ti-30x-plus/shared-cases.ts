import { readSigns } from './display-text';
import type { Ti30xKey } from './key';
import type { Ti30xScreen } from './screen';
import { Ti30xCalculator } from './ti30x-calculator';

export { readSigns };

/** Helpers for the tests that read the shared cases in the folder `cases`, as `Keys.cs` of the C# tests. */

export interface SharedCase {
  /** Names the requirement of the story that built it, for example `REQ-12 Fractions`. */
  readonly group: string;

  /**
   * `G p. 16` is a page of the guidebook, `D13` a reading of the device, `G Entry` a section of ti30x-behaviour.md that names
   * several pages, `NIST SP 811` the standard with the factors of the conversions, and `Own choice: …` a choice of the
   * build; digits that no other source shows are an own calculation.
   */
  readonly source: string;

  /** Keys with checks, see `check`. */
  readonly steps: string;
}

const fields = ['group', 'source', 'steps'] as const;

/** Reads the cases of a file. A case without a group, source, or steps, or with another field, is an error (INV-2). */
export function readCases(content: unknown): SharedCase[] {
  if (!Array.isArray(content)) {
    throw new TypeError('The cases are no list');
  }

  return content.map((row: Record<string, unknown>) => {
    if (Object.keys(row).length !== fields.length || fields.some((field) => typeof row[field] !== 'string')) {
      throw new TypeError(`${JSON.stringify(row)} is no case with a group, a source, and steps`);
    }

    return row as unknown as SharedCase;
  });
}

const names = new Map<string, Ti30xKey>([
  ['2nd', 'Second'], ['mode', 'Mode'], ['quit', 'Mode'], ['delete', 'Delete'], ['insert', 'Delete'], ['◀', 'Left'],
  ['▶', 'Right'], ['▲', 'Up'], ['▼', 'Down'], ['ln', 'Logarithm'], ['math', 'Math'], ['data', 'Data'],
  ['e□', 'PowerOfE'], ['EE', 'Exponent'], ['prb', 'Probability'], ['random', 'Probability'], ['table', 'Table'],
  ['clear', 'Clear'], ['π', 'Pi'], ['complex', 'Pi'], ['sin', 'Sine'], ['cos', 'Cosine'], ['tan', 'Tangent'],
  ['÷', 'Divide'], ['%', 'Divide'], ['xⁿ', 'Power'], ['ⁿ√', 'Power'], ['n/d', 'Fraction'], ['1/x', 'Fraction'],
  ['(', 'OpenParenthesis'], [')', 'CloseParenthesis'], ['op', 'CloseParenthesis'], ['×', 'Multiply'],
  ['constants', 'OpenParenthesis'], ['convert', 'Digit8'], ['set op', 'Multiply'], ['expr-eval', 'Table'],
  ['x²', 'Square'], ['√', 'Square'], ['U', 'Digit7'], ['−', 'Subtract'], ['x', 'Variable'], ['+', 'Add'],
  ['sto→', 'Store'], ['recall', 'Store'], ['clrvar', 'Variable'], ['◂▸≈', 'Toggle'], ['f◂▸d', 'Toggle'], ['on', 'On'],
  ['off', 'On'], ['reset', 'Digit0'], ['.', 'DecimalPoint'], ['(−)', 'Negative'], ['answer', 'Negative'],
  [',', 'DecimalPoint'], ['enter', 'Enter'], ['base n', 'Digit9'], ['A', 'Digit1'], ['B', 'Digit2'], ['C', 'Digit3'],
  ['D', 'Digit4'], ['E', 'Digit5'], ['F', 'Digit6'],
]);

const wait = 'wait';
const reopen = 'reopen';
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * A check in brackets, angle brackets, or braces; the `>` of the messages `Enter sigma>0` and `Enter mu>0` does not end
 * it. Or a key, or one of the two words; the longest name counts.
 */
const step = new RegExp(
  String.raw`\[[^\]]*\]|<(?:[^>]|>(?=0))*>|\{[^}]*\}|`
    + [...names.keys(), wait, reopen].sort((a, b) => b.length - a.length).map(escape).join('|') + '|[0-9]',
  'gu');

/** Presses the keys on a new calculator, checks the screens, and returns the calculator. */
export const check = (name: string, steps: string): Ti30xCalculator => checkOn(new Ti30xCalculator(), name, steps);

/**
 * Presses keys that are written as in ti30x-behaviour.md; `−` is the subtraction and `(−)` the negative sign. A
 * second label names its key, so 2nd is written before it: `2nd √`, `2nd U` for U n/d. Spaces between the keys do not
 * count; `2nd clrvar` is 2nd [clear var], `prb` the key ! nCr nPr, and `2nd data` 2nd [stat-reg/distr]. Two words are
 * no keys: `wait` lets the three minutes pass, and `reopen` closes the calculator and opens it again from its kept
 * state. Checks in the steps:
 * - `[entry|result]`: the newest pair of the history; a result in a line of its own counts too. A line of 2nd [op]
 *   has its counter before the result, `[4*2+3|n=1 11]`.
 * - `[entry]`: the entry line, or the edit line of the data editor, as `[L1(1)=45]`.
 * - `<line; line>`: all visible lines, see `lines` of the screen; in the MODE menu, a set item stands in `[ ]`, `›`
 *   before the chosen one, and the arrow to the other page at the end of its row; in the menu math, the open tab
 *   stands in `[ ]`. In the data editor, the four rows of the lists have `|` between the columns and `›` before the
 *   highlighted cell, and the edit line follows: `<45|30|-------; 55|25|; -------|›-------|; ||; L2(3)=>`; the name
 *   of a cell of a list with a formula stands in `[ ]`, and while a formula is typed, `›` stands before each cell of
 *   its column: `<8|›|-------; -1|›|; 4|›|; -------|›|; 🔒L2=9/5*L1+32>`; in its menu, in NAMES, and in that of the
 *   statistics, `›` stands before the chosen item. StatVars is `<1-Var:L1,1; ›1:n=4; 2:x̄=52.5; 3↓Sx=5>`, with a
 *   blank for the number from the tenth value on; the setup screen has the set items in `[ ]`: `<1-VAR STATS ↑; DATA:
 *   [L1] L2 L3; FREQ: [ONE] L1 L2 L3; ›CALC>`, and that of a regression begins with `xDATA: [L1] L2 L3 ↑` and ends
 *   with its equation, `y=ab^x ›CALC`. A page of OPS is written in the same way, `<SORT SM-LG ↑; SORT LIST: [L1] L2
 *   L3; ›SORT>`; that with the fields of a sequence has `›` before the name of the chosen one: `<EXPR IN x:πx ↑;
 *   ›START x:1; END x:4; STEP SIZE:1; SEQUENCE FILL>`. So are those of a distribution: `<Binomialpdf LIST ↑;
 *   TRIALS=n=20; ›p(SUCCESS)=0.6 ↓>`. The page of a function is `<f(x)=x(36-x) ↑↓>`, TABLE SETUP `<TABLE SETUP ↑;
 *   ›Start=15; Step=3; [Auto] x = ?; CALC>`, and the table has its heads, three rows, and the line below: `<x|f(x)|;
 *   ›15|315|; 18|324|; 21|315|; x=15>`. The page of the stored operation is `<op=*2+3 ↓>`, and empty `<op=; ; Enter
 *   operation.; Set op:[enter] ↓>`. The page of the expression evaluation is `<Expr=2x+z ↓>`, empty `<Expr=; ; Enter
 *   Expression ↓>`, and a question `<x={1/4} ↑ ↓>`. The display that is off is `<off>`, and its status line `{}`. The
 *   menus of the constants and CONVERSIONS have `›` before the chosen item, and a page of conversions before the
 *   chosen one: `<Temperature ↑; ›°F▸°C, °C▸°F; °C▸K, K▸°C>`.
 * - `{2ND FIX H SCI DEG ▲ ▼ ▸ FULL}`: the signs of the status line, with B or O for H, ENG for SCI, and RAD or GRAD
 *   for DEG, ▸ of the multi-tap, FULL for the chequered cursor, and L1 L2 L3 for the marks of the data editor.
 *
 * The text form of the entry is that of the plan of story 1: `{a/b}`, `w{a/b}`, `√{x}`, `{n}√{x}`, `^{n}`, and in
 * Classic `a⁄b`, `w␣a⁄b`, `√(x)`, `nˣ√x`, `x^n`, `x⁻¹`; a function is `sin⁻¹(x)` or `P▸Rx(r,θ)`, a unit sign `30°`,
 * `2πʳ`; the value between the bars of abs is `|x|`, which only `< >` can check in the entry line, a sum or a product
 * `Σ_{1}^{4}(x*2)` or `Π_{1}^{5}(x)`, and in Classic `abs(x)`, `sum(x*2,x,1,4)`, `prod(x,x,1,5)`; a logarithm or a
 * power of e or 10 is `log_{2}(8)`, `e^{x}`, `⏨^{x}`, and in Classic `logBASE(8,2)`, `e^(x)`, `⏨^(x)`; nCr and nPr
 * have their blanks, `52 nCr 5`; × is `*`, ÷ `/`, − `-`, and the negative sign `⁻`. A physical constant is its sign,
 * `2c`, and a conversion of units has its free place, `5 in▸cm`. The signs of TYPE are `FFʰ`, `11ᵇ`, `5ᵈ`, and `17ᵒ`,
 * because b and d are also variables.
 *
 * @param name Names the case in the message of a failure, together with the whole steps.
 * @returns The calculator, or after `reopen` the new one.
 */
export function checkOn(calculator: Ti30xCalculator, name: string, steps: string): Ti30xCalculator {
  const fail = (problem: string): never => {
    throw new Error(`${name}: ${steps} ${problem}`);
  };
  let end = 0;
  let checks = 0;
  for (const match of steps.matchAll(step)) {
    if (steps.slice(end, match.index).trim() !== '') {
      fail('has an unknown key');
    }

    const value = match[0];
    end = match.index + value.length;
    const expected = value.slice(1, -1);
    const actual = value.startsWith('[')
      ? expected.includes('|') ? readNewestPair(calculator.screen) : calculator.screen.lines.at(-1)!
      : value.startsWith('<') ? calculator.screen.lines.join('; ')
        : value.startsWith('{') ? readSigns(calculator.screen) : null;
    if (actual === null) {
      calculator = perform(calculator, value);
      continue;
    }

    if (actual !== expected) {
      fail(`shows ${actual} after ${steps.slice(0, end)}`);
    }

    checks++;
  }

  if (steps.slice(end).trim() !== '') {
    fail('has an unknown key at the end');
  }

  if (checks === 0) {
    fail('has no check');
  }

  return calculator;
}

/**
 * Presses keys without a check between them.
 * @returns The calculator, or after `reopen` the new one.
 */
export const press = (calculator: Ti30xCalculator, keys: string): Ti30xCalculator => split(keys).reduce(perform, calculator);

/** The keys one by one, each for a `press` of its own. */
export const split = (keys: string): string[] => [...keys.matchAll(step)].map((match) => match[0]);

/** The calculator keys for keys that are written as in the cases. */
export const findKeys = (keys: string): Ti30xKey[] => split(keys).map(findKey);

const findKey = (value: string): Ti30xKey => names.get(value) ?? (`Digit${value}` as Ti30xKey);

function perform(calculator: Ti30xCalculator, value: string): Ti30xCalculator {
  if (value === wait) {
    calculator.switchOff();
  } else if (value === reopen) {
    return new Ti30xCalculator(0, calculator.keptText);
  } else {
    calculator.press(findKey(value));
  }

  return calculator;
}

/**
 * The line above the entry line, joined with the one above it if it holds only the result. Directly after 2nd [op], there
 * is no entry line and no cursor, and the last line holds the result.
 */
export function readNewestPair(screen: Ti30xScreen): string {
  const hasEntry = screen.cursor !== null || !screen.lines.at(-1)!.includes('|');
  const lines = hasEntry ? screen.lines.slice(0, -1) : screen.lines;
  const last = lines.at(-1);
  if (last === undefined) {
    return 'no pair';
  }

  // The bars of abs start a line too; a line with only the result has no second bar.
  return last.lastIndexOf('|') === 0 && lines.length >= 2 ? lines.at(-2)! + last : last;
}
