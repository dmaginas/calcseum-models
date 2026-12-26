import { DisplaySigns, type DisplaySign, equationPlaces, numberPlaces } from './display';
import { El531thCalculator } from './el531th-calculator';
import { digitKey, type El531thKey } from './key';

/** Helpers for the tests that read the shared cases in the folder `cases`, as `Keys.cs` of the C# tests. */

export interface SharedCase {
  group: string;
  source: string;

  /**
   * Keys written as in el531th-behaviour.md; `−` is the operation. A display in brackets is expected at this point:
   * `[21.]` for the lower line, `[3×5+2=|17.]` for both. The exponent follows after a space, `_` stands before the
   * symbol with the cursor, and `←` and `→` show hidden parts. The signs of the display are in braces: `{FIX DEG}`.
   * Spaces between the keys do not count. A second label stands for 2ndF and its key: `x⁻¹`, `%`; `archyp` is arc hyp,
   * and `A` to `F`, `X`, `Y`, `M`, and `ANS` are the keys with these labels. The mark for minutes is written as `'`, like
   * the high stroke. The names of the number bases and the statistics are keys too, as in `Keys.cs` of the C# tests:
   * `NOT`, `NEG`, `DATA`, `(x,y)`, `x'`, `y'`, `n`, `a`, and the like.
   */
  steps: string;
}

const names = new Map<string, El531thKey[]>([
  ['.', ['DecimalPoint']],
  ['+/−', ['ChangeSign']],
  ['Exp', ['Exponent']],
  ['+', ['Add']],
  ['−', ['Subtract']],
  ['×', ['Multiply']],
  ['÷', ['Divide']],
  ['(', ['OpenParenthesis']],
  [')', ['CloseParenthesis']],
  ['=', ['Equals']],
  ['ENT', ['Equals']],
  ['ON/C', ['OnClear']],
  ['2ndF', ['SecondFunction']],
  ['◀', ['Left']],
  ['▶', ['Right']],
  ['▲', ['Up']],
  ['▼', ['Down']],
  ['DEL', ['Delete']],
  ['SETUP', ['SetUp']],
  ['MODE', ['Mode']],
  ['HOME', ['Home']],
  ['RESET', ['Reset']],
  ['INS', ['SecondFunction', 'Delete']],
  ['CA', ['SecondFunction', 'Mode']],
  ['OFF', ['SecondFunction', 'OnClear']],
  ['M-CLR', ['SecondFunction', 'ChangeSign']],
  ['hyp', ['Hyperbolic']],
  ['archyp', ['SecondFunction', 'Hyperbolic']],
  ['sin', ['Sine']],
  ['sin⁻¹', ['SecondFunction', 'Sine']],
  ['cos', ['Cosine']],
  ['cos⁻¹', ['SecondFunction', 'Cosine']],
  ['tan', ['Tangent']],
  ['tan⁻¹', ['SecondFunction', 'Tangent']],
  ['π', ['Pi']],
  ['DRG', ['AngularUnit']],
  ['DRG▶', ['SecondFunction', 'Pi']],
  ['yˣ', ['Power']],
  ['ˣ√', ['SecondFunction', 'Power']],
  ['√', ['SquareRoot']],
  ['x²', ['Square']],
  ['x⁻¹', ['SecondFunction', 'Square']],
  ['x³', ['Cube']],
  ['³√', ['SecondFunction', 'Cube']],
  ['log', ['Logarithm']],
  ['10ˣ', ['SecondFunction', 'Logarithm']],
  ['ln', ['NaturalLogarithm']],
  ['eˣ', ['SecondFunction', 'NaturalLogarithm']],
  ['n!', ['SecondFunction', 'Digit4']],
  ['nCr', ['SecondFunction', 'Digit5']],
  ['nPr', ['SecondFunction', 'Digit6']],
  ['%', ['SecondFunction', 'Digit1']],
  ['MDF', ['SecondFunction', 'Digit0']],
  ['RANDOM', ['SecondFunction', 'Digit7']],
  [',', ['SecondFunction', 'Store']],
  ['→rθ', ['SecondFunction', 'Digit8']],
  ['→xy', ['SecondFunction', 'Digit9']],
  ['←,→', ['SecondFunction', 'Exponent']],
  ['ab/c', ['Fraction']],
  ['d/c', ['SecondFunction', 'Fraction']],
  ["D°M'S", ['Sexagesimal']],
  ['↔DEG', ['SecondFunction', 'Sexagesimal']],
  ['M+', ['MemoryAdd']],
  ['M−', ['SecondFunction', 'MemoryAdd']],
  ['ALPHA', ['Alpha']],
  ['STO', ['Store']],
  ['RCL', ['Recall']],
  ['A', ['Power']],
  ['B', ['SquareRoot']],
  ['C', ['Square']],
  ['D', ['Cube']],
  ['E', ['Logarithm']],
  ['F', ['NaturalLogarithm']],
  ['X', ['Recall']],
  ['Y', ['Store']],
  ['M', ['MemoryAdd']],
  ['ANS', ['Equals']],
  ['▶BIN', ['SecondFunction', 'Divide']],
  ['▶PEN', ['SecondFunction', 'Add']],
  ['▶OCT', ['SecondFunction', 'Subtract']],
  ['▶HEX', ['SecondFunction', 'Multiply']],
  ['▶DEC', ['SecondFunction', 'Equals']],
  ['NOT', ['Hyperbolic']],
  ['AND', ['Sine']],
  ['OR', ['Cosine']],
  ['XOR', ['Tangent']],
  ['XNOR', ['Pi']],
  ['NEG', ['ChangeSign']],
  ['DATA', ['MemoryAdd']],
  ['(x,y)', ['Store']],
  ["x'", ['SecondFunction', 'OpenParenthesis']],
  ["y'", ['SecondFunction', 'CloseParenthesis']],
  ['n', ['Digit0']],
  ['Σxy', ['Digit1']],
  ['Σy', ['Digit2']],
  ['Σy²', ['Digit3']],
  ['x̄', ['Digit4']],
  ['sx', ['Digit5']],
  ['σx', ['Digit6']],
  ['ȳ', ['Digit7']],
  ['sy', ['Digit8']],
  ['σy', ['Digit9']],
  ['Σx', ['DecimalPoint']],
  ['Σx²', ['ChangeSign']],
  ['a', ['OpenParenthesis']],
  ['b', ['CloseParenthesis']],
  ['c', ['Multiply']],
  ['r', ['Divide']],
]);

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A display in brackets, the signs in braces, or a key; the longest name counts. */
const step = new RegExp(
  String.raw`\[[^\]]*\]|\{[^}]*\}|`
    + [...names.keys()].sort((a, b) => b.length - a.length).map(escape).join('|') + '|[0-9]',
  'gu');

/** A calculator whose random numbers are always the smallest ones. */
export const createCalculator = (): El531thCalculator => new El531thCalculator(() => 0);

/** Presses the keys on a new calculator and checks each display. The error names the case. */
export function checkDisplays({ group, source, steps }: SharedCase): El531thCalculator {
  const calculator = createCalculator();
  check(calculator, `${group}, ${source}`, steps);
  return calculator;
}

/**
 * Presses the keys on this calculator and checks the displays. `name` names the case in the message of a failure,
 * together with the whole steps.
 */
export function check(calculator: El531thCalculator, name: string, steps: string): void {
  const fail = (problem: string): never => {
    throw new Error(`${name}: ${steps} ${problem}`);
  };
  let end = 0;
  let checks = 0;
  for (const match of steps.matchAll(step)) {
    if (steps.slice(end, match.index).trim() !== '') {
      fail('has an unknown key');
    }

    end = match.index + match[0].length;
    const value = match[0];
    const expected = value.replace(/^[[{]|[\]}]$/g, '');
    const actual = value.startsWith('[')
      ? expected.includes('|') ? readBothLines(calculator) : readNumber(calculator)
      : value.startsWith('{') ? readSigns(calculator) : null;
    if (actual !== null) {
      if (actual !== expected) {
        fail(`shows ${actual} after ${steps.slice(0, end)}`);
      }

      checks++;
      continue;
    }

    pressStep(calculator, value);
  }

  if (steps.slice(end).trim() !== '') {
    fail('has an unknown key at the end');
  }

  if (checks === 0) {
    fail('has no display');
  }
}

/** Presses keys without a display between them. */
export function press(calculator: El531thCalculator, keys: string): void {
  for (const match of keys.matchAll(step)) {
    pressStep(calculator, match[0]);
  }
}

export function readBothLines(calculator: El531thCalculator): string {
  const display = calculator.display;
  if (display.equation.length > equationPlaces) {
    throw new Error(`The upper line ${display.equation} is too long`);
  }

  const place = display.cursorPlace;
  const equation = place === null ? display.equation : `${display.equation.slice(0, place)}_${display.equation.slice(place)}`;
  const left = display.signs & DisplaySigns.MoreLeft ? '←' : '';
  const right = display.signs & DisplaySigns.MoreRight ? '→' : '';
  return `${left}${equation.replaceAll('⁻', '⁻¹').replaceAll('ẋ', 'x̄')}${right}|${readNumber(calculator)}`;
}

function pressStep(calculator: El531thCalculator, name: string): void {
  for (const key of names.get(name) ?? [digitKey(Number(name))]) {
    calculator.press(key);
  }
}

function readNumber(calculator: El531thCalculator): string {
  const display = calculator.display;
  if ([...display.number].filter((character) => !".'°′\"".includes(character)).length > numberPlaces) {
    throw new Error(`The lower line ${display.number} is too long`);
  }

  return `${display.number.replaceAll('′', "'")} ${display.exponent}`.trim();
}

const signNames: [DisplaySign, string][] = [
  ['SecondFunction', '2ndF'], ['Fix', 'FIX'], ['Sci', 'SCI'], ['Eng', 'ENG'], ['Hyperbolic', 'HYP'], ['Alpha', 'ALPHA'],
  ['Deg', 'DEG'], ['Rad', 'RAD'], ['Grad', 'GRAD'], ['Memory', 'M'], ['MoreAbove', '▲'], ['MoreBelow', '▼'],
  ['Binary', 'b'], ['Pental', 'P'], ['Octal', 'o'], ['Hexadecimal', 'H'], ['Statistics', 'STAT'],
];

/** The signs without ← and →, which stand beside the equation. */
function readSigns(calculator: El531thCalculator): string {
  const signs = calculator.display.signs;
  return signNames.filter(([sign]) => signs & DisplaySigns[sign]).map(([, text]) => text).join(' ');
}
