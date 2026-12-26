/**
 * The 48 keys of the EL-531TH and its RESET switch, named after their first label, with the names of the C# engine. The
 * ten digits come first, so that the place of a digit in the list is its value.
 */
export const el531thKeys = [
  'Digit0', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9',
  'DecimalPoint', 'ChangeSign', 'Exponent', 'Add', 'Subtract', 'Multiply', 'Divide', 'OpenParenthesis',
  'CloseParenthesis', 'Equals', 'OnClear', 'SecondFunction', 'Left', 'Right', 'Up', 'Down', 'Delete', 'SetUp', 'Mode',
  'Home', 'Reset',
  'Alpha', 'Hyperbolic', 'Sine', 'Cosine', 'Tangent', 'Pi', 'AngularUnit', 'Power', 'SquareRoot', 'Square', 'Cube',
  'Logarithm', 'NaturalLogarithm', 'Recall', 'Store', 'MemoryAdd',
  /** a b/c */
  'Fraction',
  /** D°M'S */
  'Sexagesimal',
] as const;

export type El531thKey = (typeof el531thKeys)[number];

/** The digit of a digit key, else undefined. */
export function digitOf(key: El531thKey): number | undefined {
  const index = el531thKeys.indexOf(key);
  return index >= 0 && index <= 9 ? index : undefined;
}

/** The key of a digit from 0 to 9. */
export const digitKey = (digit: number): El531thKey => el531thKeys[digit]!;
