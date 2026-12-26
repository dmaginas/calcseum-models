import { describe, expect, test } from 'vitest';
import { findCalculatorKey } from './computer-keyboard';
import { DisplaySigns } from './display';
import type { El531thKey } from './key';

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

test('E is the memory E while ALPHA is lit, else the exponent', () => {
  for (const key of ['e', 'E']) {
    expect(press(key, DisplaySigns.Deg | DisplaySigns.Alpha)).toBe('Logarithm');
    expect(press(key, DisplaySigns.Rad | DisplaySigns.SecondFunction)).toBe('Exponent');
    expect(press(key, DisplaySigns.None)).toBe('Exponent');
  }
});

test('the other letters do not depend on ALPHA', () => {
  for (const [key, expected] of table) {
    if (key.toUpperCase() !== 'E') {
      expect(press(key, DisplaySigns.Alpha)).toBe(expected);
    }
  }
});
