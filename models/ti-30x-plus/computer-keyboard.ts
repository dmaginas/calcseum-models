import type { Ti30xKey } from './key';

type KeyPress = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'altKey' | 'metaKey'>;

/** The keys that are no character. Tab is missing: it moves the focus, for example to the menu of Calcseum. */
const namedKeys = new Map<string, Ti30xKey>([
  ['Enter', 'Enter'],
  ['ArrowLeft', 'Left'],
  ['ArrowRight', 'Right'],
  ['ArrowUp', 'Up'],
  ['ArrowDown', 'Down'],
  ['Backspace', 'Delete'],
  ['Delete', 'Clear'],
  ['Escape', 'Clear'],
  ['Home', 'On'],
]);

/** The character counts and not the key, because its place depends on the keyboard layout. */
const characters = new Map<string, Ti30xKey>([
  ['0', 'Digit0'],
  ['1', 'Digit1'],
  ['2', 'Digit2'],
  ['3', 'Digit3'],
  ['4', 'Digit4'],
  ['5', 'Digit5'],
  ['6', 'Digit6'],
  ['7', 'Digit7'],
  ['8', 'Digit8'],
  ['9', 'Digit9'],
  ['.', 'DecimalPoint'],
  [',', 'DecimalPoint'], // The number pad has a comma on some layouts.
  ['+', 'Add'],
  ['-', 'Subtract'],
  ['*', 'Multiply'],
  ['/', 'Divide'],
  ['(', 'OpenParenthesis'],
  [')', 'CloseParenthesis'],
  ['=', 'Enter'],
  ['!', 'Probability'],
  ['Y', 'Power'],
  ['^', 'Power'], // On some layouts, it waits for the next key and may not arrive.
  ['A', 'Toggle'],
  ['B', 'Table'],
  ['C', 'Cosine'],
  ['D', 'Data'],
  ['E', 'Exponent'],
  ['F', 'Fraction'],
  ['L', 'Logarithm'],
  ['M', 'Math'],
  ['N', 'Negative'],
  ['O', 'Mode'],
  ['P', 'Pi'],
  ['Q', 'Square'],
  ['R', 'Store'],
  ['S', 'Sine'],
  ['T', 'Tangent'],
  ['W', 'PowerOfE'],
  ['X', 'Variable'],
  ['Z', 'Second'], // In place of Tab.
]);

/**
 * Finds the calculator key for a key of the computer keyboard (ti30x-behaviour.md, Computer keyboard). Upper and lower case
 * are the same.
 */
export function findCalculatorKey({ key, ctrlKey, altKey, metaKey }: KeyPress): Ti30xKey | undefined {
  if (ctrlKey || altKey || metaKey) {
    return undefined;
  }

  return namedKeys.get(key) ?? characters.get(key.toUpperCase());
}
