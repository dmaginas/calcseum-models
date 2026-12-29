import { expect, it } from 'vitest';
import { findCalculatorKey } from './computer-keyboard';
import type { Cfx400Key } from './key';

/** REQ-21. The table is our own choice, decided 2026-12-28: cfx400-behaviour.md, Computer keyboard. */
const none = { ctrlKey: false, altKey: false, metaKey: false };

const table: [key: string, expected: Cfx400Key][] = [
  ...Array.from({ length: 10 }, (_, digit) => [String(digit), `Digit${digit}`] as [string, Cfx400Key]),
  ['.', 'Point'], [',', 'Point'], ['+', 'Add'], ['-', 'Subtract'], ['*', 'Multiply'], ['/', 'Divide'],
  ['Enter', 'Equals'], ['=', 'Equals'], ['b', 'B'], ['B', 'B'], ['Backspace', 'B'], ['c', 'C'], ['C', 'C'], ['Delete', 'C'],
  ['l', 'L'], ['L', 'L'], ['a', 'A'], ['A', 'A'],
];

it.each(table)('%s presses %s, but not with Ctrl, Alt, or the Windows key', (key, expected) => {
  expect(findCalculatorKey({ ...none, key })).toBe(expected);
  for (const modifier of ['ctrlKey', 'altKey', 'metaKey']) {
    expect(findCalculatorKey({ ...none, key, [modifier]: true })).toBeUndefined();
  }
});

it.each(['d', 'E', '(', '%', 'Escape', 'Tab', ' ', 'ArrowLeft', 'F1', 'Shift', 'Control', ''])('%j does nothing', (key) => {
  expect(findCalculatorKey({ ...none, key })).toBeUndefined();
});
