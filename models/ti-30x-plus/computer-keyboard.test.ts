import { expect, test } from 'vitest';
import { findCalculatorKey } from './computer-keyboard';
import { type Ti30xKey, ti30xKeys } from './key';

/** REQ-27. The assignment is our own choice: ti30x-behaviour.md, Computer keyboard; in the web version Z instead of Tab. */
const press = (key: string, modifiers = {}) =>
  findCalculatorKey({ key, ctrlKey: false, altKey: false, metaKey: false, ...modifiers });

const table: [key: string, expected: Ti30xKey][] = [
  ['0', 'Digit0'], ['1', 'Digit1'], ['2', 'Digit2'], ['3', 'Digit3'], ['4', 'Digit4'], ['5', 'Digit5'], ['6', 'Digit6'],
  ['7', 'Digit7'], ['8', 'Digit8'], ['9', 'Digit9'],
  ['.', 'DecimalPoint'], [',', 'DecimalPoint'], // The comma is also on the number pad of a German keyboard.
  ['+', 'Add'], ['-', 'Subtract'], ['*', 'Multiply'], ['/', 'Divide'], ['(', 'OpenParenthesis'], [')', 'CloseParenthesis'],
  ['=', 'Enter'], ['Enter', 'Enter'],
  ['ArrowLeft', 'Left'], ['ArrowRight', 'Right'], ['ArrowUp', 'Up'], ['ArrowDown', 'Down'],
  ['Backspace', 'Delete'], ['Delete', 'Clear'], ['Escape', 'Clear'], ['Home', 'On'],
  ['^', 'Power'], ['!', 'Probability'],
  ['a', 'Toggle'], ['b', 'Table'], ['c', 'Cosine'], ['d', 'Data'], ['e', 'Exponent'], ['f', 'Fraction'], ['l', 'Logarithm'],
  ['m', 'Math'], ['n', 'Negative'], ['o', 'Mode'], ['p', 'Pi'], ['q', 'Square'], ['r', 'Store'], ['s', 'Sine'],
  ['t', 'Tangent'], ['w', 'PowerOfE'], ['x', 'Variable'], ['y', 'Power'],
  ['z', 'Second'], // Decision of 2027-01-01
];

test.each(table)('%s presses %s', (key, expected) => {
  expect(press(key)).toBe(expected);
  if (key.length === 1) {
    expect(press(key.toUpperCase())).toBe(expected); // Shift or Caps Lock
  }
});

test('each calculator key has a computer key', () => {
  expect(new Set(table.map(([, key]) => key))).toEqual(new Set(ti30xKeys));
});

/** Decision of 2027-01-01 */
test('Tab presses no key, so that it moves the focus', () => {
  expect(press('Tab')).toBeUndefined();
});

test.each(['g', 'G', ' ', 'End', 'F5', '%', 'Shift', 'Dead', 'ß', 'Unidentified'])('%s presses no key', (key) => {
  expect(press(key)).toBeUndefined();
});

test.each([{ ctrlKey: true }, { altKey: true }, { metaKey: true }])('a shortcut presses no key: %o', (modifiers) => {
  for (const [key] of [...table, ['Tab']]) {
    expect(press(key!, modifiers)).toBeUndefined();
  }
});
