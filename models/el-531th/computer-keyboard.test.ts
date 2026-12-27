import { describe, expect, test } from 'vitest';
import { findCalculatorKey } from './computer-keyboard';
import { DisplaySigns } from './display';
import type { El531thKey } from './key';
import { createCalculator, press as pressKeys, readBothLines } from './shared-cases';

/** el531th-behaviour.md, Computer keyboard; in the web version Z instead of Tab. */
const press = (key: string, signs: number = DisplaySigns.Deg, modifiers = {}) =>
  findCalculatorKey({ key, ctrlKey: false, altKey: false, metaKey: false, ...modifiers }, signs);

const table: [key: string, expected: El531thKey][] = [
  ...Array.from({ length: 10 }, (_, digit) => [String(digit), `Digit${digit}`] as [string, El531thKey]),
  ['.', 'DecimalPoint'], [',', 'DecimalPoint'], ['+', 'Add'], ['-', 'Subtract'], ['*', 'Multiply'], ['/', 'Divide'],
  ['(', 'OpenParenthesis'], [')', 'CloseParenthesis'], ['=', 'Equals'], ['Enter', 'Equals'],
  ['ArrowLeft', 'Left'], ['ArrowRight', 'Right'], ['ArrowUp', 'Up'], ['ArrowDown', 'Down'],
  ['Backspace', 'Delete'], ['Delete', 'OnClear'], ['Home', 'Home'], [' ', 'Alpha'],
  ['a', 'Power'], ['b', 'SquareRoot'], ['c', 'Square'], ['d', 'Cube'], ['e', 'Exponent'], ['f', 'NaturalLogarithm'],
  ['x', 'Recall'], ['y', 'Store'], ['m', 'MemoryAdd'], ['s', 'Sine'], ['o', 'Cosine'], ['t', 'Tangent'],
  ['h', 'Hyperbolic'], ['l', 'Logarithm'], ['p', 'Pi'], ['n', 'ChangeSign'], ['z', 'SecondFunction'],
];

describe('each computer key presses its calculator key', () => {
  test.each(table)('%s', (key, expected) => {
    expect(press(key)).toBe(expected);
    if (key.length === 1) {
      expect(press(key.toUpperCase())).toBe(expected);
    }
  });
});

test('Tab presses no key, so that it moves the focus', () => {
  expect(press('Tab')).toBeUndefined();
});

test.each(['q', 'Q', 'g', 'i', 'Escape', 'F1', 'Shift', 'End', 'PageUp', 'ß', '^'])('%s presses no key', (key) => {
  expect(press(key)).toBeUndefined();
});

test.each([{ ctrlKey: true }, { altKey: true }, { metaKey: true }])('a shortcut presses no key: %o', (modifiers) => {
  for (const key of ['5', 'e', 'Enter', 'z', 'Delete']) {
    expect(press(key, DisplaySigns.Deg, modifiers)).toBeUndefined();
  }
});

test('E is the digit or the memory E in HEX and while ALPHA is lit, else the exponent', () => {
  for (const key of ['e', 'E']) {
    expect(press(key, DisplaySigns.Deg | DisplaySigns.Hexadecimal)).toBe('Logarithm');
    expect(press(key, DisplaySigns.Deg | DisplaySigns.Hexadecimal | DisplaySigns.Alpha)).toBe('Logarithm');
    for (const base of [DisplaySigns.Binary, DisplaySigns.Pental, DisplaySigns.Octal]) {
      expect(press(key, DisplaySigns.Deg | base)).toBe('Exponent');
    }

    expect(press(key, DisplaySigns.Deg | DisplaySigns.Alpha)).toBe('Logarithm');
    expect(press(key, DisplaySigns.Rad | DisplaySigns.SecondFunction)).toBe('Exponent');
    expect(press(key, DisplaySigns.None)).toBe('Exponent');
  }
});

test('the other keys do not depend on ALPHA, a base, or the statistics', () => {
  for (const [key, expected] of table) {
    if (key.toUpperCase() !== 'E') {
      for (const sign of ['Alpha', 'Binary', 'Pental', 'Octal', 'Hexadecimal', 'Statistics'] as const) {
        expect(press(key, DisplaySigns[sign])).toBe(expected);
      }
    }
  }
});

/** REQ-10 of epic-web-version, in the engine: E is a digit in HEX, nothing in BIN, and Exp with decimal numbers. */
test.each([
  ['▶HEX 1', '_|1E'],
  ['▶BIN 1', '_|1'],
  ['1', '_|1. 00'],
])('E after %s shows %s', (start, expected) => {
  const calculator = createCalculator();
  pressKeys(calculator, start);
  calculator.press(press('e', calculator.display.signs)!);
  expect(readBothLines(calculator)).toBe(expected);
});

/**
 * REQ-10: each computer key gives the same display as its calculator key, alone and after a number, ALPHA, or 2ndF. In HEX,
 * E is the key log.
 */
describe.each([
  ['HEX', '▶HEX', 'Logarithm'],
  ['a statistics mode', 'MODE 1 1 2(x,y)3 DATA 4(x,y)5 DATA ON/C', 'Exponent'],
] as [string, string, El531thKey][])('in %s', (_, mode, keyOfE) => {
  test.each(table)('%s', (key, normal) => {
    const expected = key === 'e' ? keyOfE : normal;
    for (const before of ['', '1', '1+', '2ndF', 'ALPHA', 'RCL']) {
      const [byKeyboard, byClick] = [createCalculator(), createCalculator()];
      pressKeys(byKeyboard, `${mode} ${before}`);
      pressKeys(byClick, `${mode} ${before}`);
      byKeyboard.press(press(key, byKeyboard.display.signs)!);
      byClick.press(key === 'e' && (before === 'ALPHA' || before === 'RCL') ? 'Logarithm' : expected);
      expect(byKeyboard.display, `${key} after ${before}`).toEqual(byClick.display);
    }
  });
});
