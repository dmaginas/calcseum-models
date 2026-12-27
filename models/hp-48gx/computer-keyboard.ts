import type { Hp48gxKey } from './key';

type KeyPress = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'altKey' | 'metaKey'>;

/** In this order, the keys carry the white letters A to Z (ComputerKeyboard.cs). */
const letters: readonly Hp48gxKey[] = [
  'A', 'B', 'C', 'D', 'E', 'F',
  'Mth', 'Prg', 'Cst', 'Var', 'Up', 'Nxt',
  'Tick', 'Sto', 'Eval', 'Left', 'Down', 'Right',
  'Sin', 'Cos', 'Tan', 'SquareRoot', 'Power', 'Reciprocal',
  'ChangeSign', 'EnterExponent',
];

/** The keys that are no character. Tab is missing: it moves the focus, for example to the menu of Calcseum. */
const namedKeys = new Map<string, Hp48gxKey>([
  ['Enter', 'Enter'],
  ['Backspace', 'Backspace'],
  ['Delete', 'Delete'],
  ['Escape', 'On'],
  ['Home', 'Alpha'],
  ['PageUp', 'LeftShift'],
  ['PageDown', 'RightShift'],
  ['ArrowLeft', 'Left'],
  ['ArrowRight', 'Right'],
  ['ArrowUp', 'Up'],
  ['ArrowDown', 'Down'],
]);

/** The character counts and not the place of the key, because its place depends on the keyboard layout. */
const characters = new Map<string, Hp48gxKey>([
  ...Array.from({ length: 10 }, (_, digit) => [String(digit), `Digit${digit}` as Hp48gxKey] as const),
  ...letters.map((key, index) => [String.fromCharCode(65 + index), key] as const),
  ['.', 'Point'],
  [',', 'Point'], // The number pad has a comma on some layouts.
  ['+', 'Add'],
  ['-', 'Subtract'],
  ['*', 'Multiply'],
  ['/', 'Divide'],
  ["'", 'Tick'],
  [' ', 'Space'],
]);

/**
 * Finds the calculator key for a key of the computer keyboard (hp48gx-behaviour.md, section 6), as ComputerKeyboard.cs
 * of the desktop plugin does. Upper and lower case are the same; with Ctrl, Alt, or Meta, there is none.
 */
export function findCalculatorKey({ key, ctrlKey, altKey, metaKey }: KeyPress): Hp48gxKey | undefined {
  if (ctrlKey || altKey || metaKey) {
    return undefined;
  }

  // Only ASCII: toUpperCase makes I of the dotless ı and S of the long ſ, which ComputerKeyboard.cs does not take.
  return /^[\x20-\x7e]$/.test(key) ? characters.get(key.toUpperCase()) : namedKeys.get(key);
}
