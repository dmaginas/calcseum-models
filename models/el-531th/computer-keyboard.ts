import { DisplaySigns } from './display';
import { digitKey, type El531thKey } from './key';

type KeyPress = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'altKey' | 'metaKey'>;

/** The keys that are no character. Tab is missing: it moves the focus, for example to the menu of Calcseum. */
const namedKeys = new Map<string, El531thKey>([
  ['Enter', 'Equals'],
  ['ArrowLeft', 'Left'],
  ['ArrowRight', 'Right'],
  ['ArrowUp', 'Up'],
  ['ArrowDown', 'Down'],
  ['Backspace', 'Delete'],
  ['Delete', 'OnClear'],
  ['Home', 'Home'],
]);

/** The character counts and not the place of the key, because its place depends on the keyboard layout. */
const characters = new Map<string, El531thKey>([
  ...Array.from({ length: 10 }, (_, digit) => [String(digit), digitKey(digit)] as const),
  ['.', 'DecimalPoint'],
  [',', 'DecimalPoint'], // The number pad has a comma on some layouts.
  ['+', 'Add'],
  ['-', 'Subtract'],
  ['*', 'Multiply'],
  ['/', 'Divide'],
  ['(', 'OpenParenthesis'],
  [')', 'CloseParenthesis'],
  ['=', 'Equals'],
  [' ', 'Alpha'],
  ['Z', 'SecondFunction'],
  ['A', 'Power'],
  ['B', 'SquareRoot'],
  ['C', 'Square'],
  ['D', 'Cube'],
  ['F', 'NaturalLogarithm'],
  ['X', 'Recall'],
  ['Y', 'Store'],
  ['M', 'MemoryAdd'],
  ['S', 'Sine'],
  ['O', 'Cosine'],
  ['T', 'Tangent'],
  ['H', 'Hyperbolic'],
  ['L', 'Logarithm'],
  ['P', 'Pi'],
  ['N', 'ChangeSign'],
]);

/**
 * Finds the calculator key for a key of the computer keyboard (el531th-behaviour.md, Computer keyboard). Upper and lower
 * case are the same.
 * @param signs The signs of the display: in HEX and while ALPHA is lit, E is the key of the letter E, else the exponent.
 */
export function findCalculatorKey({ key, ctrlKey, altKey, metaKey }: KeyPress, signs: number): El531thKey | undefined {
  if (ctrlKey || altKey || metaKey) {
    return undefined;
  }

  if ([...key].length !== 1) {
    return namedKeys.get(key);
  }

  const character = key.toUpperCase();
  if (character === 'E') {
    return (signs & (DisplaySigns.Alpha | DisplaySigns.Hexadecimal)) !== 0 ? 'Logarithm' : 'Exponent';
  }

  return characters.get(character);
}
