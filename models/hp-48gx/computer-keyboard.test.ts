import { expect, test } from 'vitest';
import { findCalculatorKey } from './computer-keyboard';
import { type Hp48gxKey, hp48gxKeys } from './key';

/** REQ-16. The assignment is our own choice: hp48gx-behaviour.md, section 6, as KeyboardTests.cs of the plugin. */
const press = (key: string, modifiers = {}) =>
  findCalculatorKey({ key, ctrlKey: false, altKey: false, metaKey: false, ...modifiers });

/** Each line of section 6. The number pad gives the same characters as the digits and signs of the keyboard. */
const table: [key: string, expected: Hp48gxKey][] = [
  ...Array.from({ length: 10 }, (_, digit) => [String(digit), `Digit${digit}`] as [string, Hp48gxKey]),
  ['.', 'Point'], [',', 'Point'], ['+', 'Add'], ['-', 'Subtract'], ['*', 'Multiply'], ['/', 'Divide'],
  ['a', 'A'], ['b', 'B'], ['c', 'C'], ['d', 'D'], ['e', 'E'], ['f', 'F'],
  ['g', 'Mth'], ['h', 'Prg'], ['i', 'Cst'], ['j', 'Var'], ['k', 'Up'], ['l', 'Nxt'],
  ['m', 'Tick'], ['n', 'Sto'], ['o', 'Eval'], ['p', 'Left'], ['q', 'Down'], ['r', 'Right'],
  ['s', 'Sin'], ['t', 'Cos'], ['u', 'Tan'], ['v', 'SquareRoot'], ['w', 'Power'], ['x', 'Reciprocal'],
  ['y', 'ChangeSign'], ['z', 'EnterExponent'],
  ["'", 'Tick'], [' ', 'Space'], ['Enter', 'Enter'], ['Backspace', 'Backspace'], ['Delete', 'Delete'],
  ['ArrowLeft', 'Left'], ['ArrowRight', 'Right'], ['ArrowUp', 'Up'], ['ArrowDown', 'Down'],
  ['PageUp', 'LeftShift'], ['PageDown', 'RightShift'], ['Home', 'Alpha'], ['Escape', 'On'],
];

test.each(table)('%s presses %s', (key, expected) => {
  expect(press(key)).toBe(expected);
  if (key.length === 1) {
    expect(press(key.toUpperCase())).toBe(expected);
  }
});

test('the letters A to Z are the keys with the white letters, in the order of the keys', () => {
  const letters = Array.from({ length: 26 }, (_, index) => press(String.fromCharCode(97 + index)));
  expect(letters).toEqual(hp48gxKeys.slice(0, 24).concat(['ChangeSign', 'EnterExponent']));
});

test('Tab presses no key, so that it moves the focus', () => {
  expect(press('Tab')).toBeUndefined();
});

test.each(['End', 'F1', 'Shift', 'Control', 'Meta', 'Insert', '%', 'ß', 'ä', '^', '(', '=', 'ı', 'ſ', 'Esc', 'Unidentified', ''])(
  '%o presses no key',
  (key) => {
    expect(press(key)).toBeUndefined();
  },
);

test.each([{ ctrlKey: true }, { altKey: true }, { metaKey: true }, { ctrlKey: true, altKey: true }])(
  'a shortcut presses no key: %o',
  (modifiers) => {
    for (const key of ['c', 'C', '5', 'a', 'e', '@', 'Enter', 'ArrowLeft', 'Escape', ' ']) {
      expect(press(key, modifiers)).toBeUndefined();
    }
  },
);
