import type { Mg880Key } from './key';

type KeyPress = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'altKey' | 'metaKey'>;

/** The character counts and not the place of the key, because its place depends on the keyboard layout. */
const calculatorKeys = new Map<string, Mg880Key>([
  ...Array.from('0123456789.+-%=', (key) => [key, key as Mg880Key] as const),
  [',', '.'], // The number pad has a comma on some layouts.
  ['*', '×'],
  ['/', '÷'],
  ['Enter', '='],
  ['Backspace', 'C'],
  ['Delete', 'AC'],
  ['g', 'GAME'],
  ['G', 'GAME'],
  ['r', 'MR'],
  ['R', 'MR'],
  ['m', 'M+'],
  ['M', 'M+'],
  ['n', 'M-'],
  ['N', 'M-'],
]);

/** Finds the calculator key for a key of the computer keyboard (mg880-behaviour.md, Computer keyboard). */
export function findCalculatorKey({ key, ctrlKey, altKey, metaKey }: KeyPress): Mg880Key | undefined {
  return ctrlKey || altKey || metaKey ? undefined : calculatorKeys.get(key);
}
