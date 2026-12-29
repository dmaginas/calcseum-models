import { type Cfx400Key, digitKey } from './key';

type KeyPress = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'altKey' | 'metaKey'>;

/** The character counts and not the place of the key, because its place depends on the keyboard layout. */
const calculatorKeys = new Map<string, Cfx400Key>([
  ...Array.from({ length: 10 }, (_, digit) => [String(digit), digitKey(digit)] as const),
  ['.', 'Point'],
  [',', 'Point'], // The number pad has a comma on some layouts.
  ['+', 'Add'],
  ['-', 'Subtract'],
  ['*', 'Multiply'],
  ['/', 'Divide'],
  ['=', 'Equals'],
  ['Enter', 'Equals'],
  ['b', 'B'],
  ['B', 'B'],
  ['Backspace', 'B'],
  ['c', 'C'],
  ['C', 'C'],
  ['Delete', 'C'],
  ['l', 'L'],
  ['L', 'L'],
  ['a', 'A'],
  ['A', 'A'],
]);

/**
 * Finds the key or the button of the CFX-400 for a key of the computer keyboard (cfx400-behaviour.md, Computer keyboard;
 * decided 2026-12-28).
 */
export const findCalculatorKey = ({ key, ctrlKey, altKey, metaKey }: KeyPress): Cfx400Key | undefined =>
  ctrlKey || altKey || metaKey ? undefined : calculatorKeys.get(key);
