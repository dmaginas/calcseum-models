import type { Hp48gxKey } from './key';

/**
 * The cases of `cases/hp-48gx.json`, a copy of `tests/cases/hp-48gx.json` of Calcseum. Each starts with the empty stack
 * after the first start, and names the pages of the guides of HP: UG and QSG as in hp48gx-behaviour.md of Calcseum,
 * section 2, which has the same numbers of the cases. A port of SharedCases.cs of Calcseum.
 */
export interface SharedCase {
  id: string;
  source: string;
  steps: CaseStep[];
}

/** Keys, and what the display shows after them. What the guide does not print is left out. */
export interface CaseStep {
  /** The keys as {@link parseKeys} reads them. */
  keys: string;
  /**
   * The last lines above the menu, with one space instead of several. `◆` is the cursor. A line that ends with `…` has
   * to begin like this; `≈` before the number means that the guide prints it rounded.
   */
  lines?: string[];
  /** Instead of `lines`: the last lines joined, if the guide does not show where they break. */
  text?: string;
  /** Texts that stand anywhere in the display, for example a message. */
  shows?: string[];
  /** The labels of the menu from the left; labels that the guide does not prove are left out at the end. */
  menu?: string[];
}

/** The fields that a case and a step may have; the C# reader refuses others. */
export const caseFields = ['id', 'source', 'steps'] as const;
export const stepFields = ['keys', 'lines', 'text', 'shows', 'menu'] as const;

export function expectsSomething(step: CaseStep): boolean {
  return [step.lines?.length, step.text?.length, step.shows?.length, step.menu?.length].some((length) => (length ?? 0) > 0);
}

/** One key press, or a menu key that is found by its label. */
export type KeyPress = { key: Hp48gxKey; label?: undefined } | { key?: undefined; label: string };

const names: Record<string, Hp48gxKey> = {
  MTH: 'Mth', PRG: 'Prg', CST: 'Cst', VAR: 'Var',
  '▲': 'Up', NXT: 'Nxt', "'": 'Tick', STO: 'Sto',
  EVAL: 'Eval', '◀': 'Left', '▼': 'Down', '▶': 'Right',
  SIN: 'Sin', COS: 'Cos', TAN: 'Tan', '√x': 'SquareRoot',
  'yˣ': 'Power', '1/x': 'Reciprocal', ENTER: 'Enter',
  '+/-': 'ChangeSign', EEX: 'EnterExponent', DEL: 'Delete',
  '←': 'Backspace', 'α': 'Alpha', '÷': 'Divide', LS: 'LeftShift',
  '×': 'Multiply', RS: 'RightShift', '−': 'Subtract', ON: 'On',
  SPC: 'Space', '+': 'Add',
};

const digits: readonly Hp48gxKey[] = [
  'Digit0', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9',
];

/** The keys with the letters A to Z (hp48gx-behaviour.md, section 1). */
const letters: readonly Hp48gxKey[] = [
  'A', 'B', 'C', 'D', 'E', 'F',
  'Mth', 'Prg', 'Cst', 'Var', 'Up', 'Nxt',
  'Tick', 'Sto', 'Eval', 'Left', 'Down', 'Right',
  'Sin', 'Cos', 'Tan', 'SquareRoot', 'Power', 'Reciprocal',
  'ChangeSign', 'EnterExponent',
];

/**
 * Reads keys as text, separated by spaces: a number is typed digit by digit, `LS(EVAL)` is the left shift and then
 * EVAL, `RS(..)` the same with the right shift, `[REAL]` the menu key with this label, and a capital letter the key
 * with this letter, for example `α X`. A to F are also the six menu keys.
 */
export function parseKeys(keys: string): KeyPress[] {
  return keys.split(' ').filter((word) => word.length > 0).flatMap(parseWord);
}

function parseWord(word: string): KeyPress[] {
  if (word.length > 2 && word.startsWith('[') && word.endsWith(']')) {
    return [{ label: word.slice(1, -1) }];
  }

  const shift = word.slice(0, 2);
  if (word.length > 4 && word[2] === '(' && word.endsWith(')') && (shift === 'LS' || shift === 'RS')) {
    return [{ key: names[shift]! }, ...parseWord(word.slice(3, -1))];
  }

  const key = Object.hasOwn(names, word) ? names[word] : undefined;
  if (key) {
    return [{ key }];
  }

  if (/^[A-Z]$/.test(word)) {
    return [{ key: letters[word.charCodeAt(0) - 'A'.charCodeAt(0)]! }];
  }

  if (/^[0-9.]+$/.test(word)) {
    return Array.from(word, (c) => ({ key: c === '.' ? 'Point' : digits[Number(c)]! }));
  }

  throw new Error(`There is no key ${word}.`);
}
