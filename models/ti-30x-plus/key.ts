/**
 * The 45 keys of the TI-30X Plus with the names of the C# engine, from the top row to the bottom one, each from left to
 * right (D1).
 */
export const ti30xKeys = [
  'Second', 'Mode', 'Delete', 'Left', 'Right', 'Up', 'Down', 'Logarithm', 'Math', 'Data', 'PowerOfE', 'Exponent',
  'Probability', 'Table', 'Clear', 'Pi', 'Sine', 'Cosine', 'Tangent', 'Divide', 'Power', 'Fraction',
  'OpenParenthesis', 'CloseParenthesis', 'Multiply', 'Square', 'Digit7', 'Digit8', 'Digit9', 'Subtract', 'Variable',
  'Digit4', 'Digit5', 'Digit6', 'Add', 'Store', 'Digit1', 'Digit2', 'Digit3', 'Toggle', 'On', 'Digit0',
  'DecimalPoint', 'Negative', 'Enter',
] as const;

export type Ti30xKey = (typeof ti30xKeys)[number];
