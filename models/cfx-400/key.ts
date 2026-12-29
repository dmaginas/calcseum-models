/**
 * The 16 calculator keys by their main label, and the 4 buttons of the case (cfx400-behaviour.md, Buttons and keys), with
 * the names of the C# engine. The ten digits come first, so that the place of a digit in the list is its value.
 */
export const cfx400Keys = [
  'Digit0', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9',
  /** F1 EXP, F2 π */
  'Point',
  /** F1 M+, F2 % */
  'Add',
  /** F1 M−, F2 GRA */
  'Subtract',
  /** F1 Min, F2 RAD */
  'Multiply',
  /** F1 MR, F2 DEG */
  'Divide',
  /** F1 (, F2 ) */
  'Equals',
  /** The button at the upper left: clears the entry. */
  'B',
  /** The button at the lower left: clears all but the memory, and ends an error. */
  'C',
  /** The button at the upper right: F1. */
  'L',
  /** The button at the lower right: F2. */
  'A',
] as const;

export type Cfx400Key = (typeof cfx400Keys)[number];

/** The digit of a digit key, else undefined. */
export function digitOf(key: Cfx400Key): number | undefined {
  const index = cfx400Keys.indexOf(key);
  return index >= 0 && index <= 9 ? index : undefined;
}

/** The key of a digit from 0 to 9. */
export const digitKey = (digit: number): Cfx400Key => cfx400Keys[digit]!;
