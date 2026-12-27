/** The 49 keys, from top to bottom and from left to right, with the names of Hp48gxKey.cs. A to F are the six keys below the menu. */
export const hp48gxKeys = [
  'A', 'B', 'C', 'D', 'E', 'F',
  'Mth', 'Prg', 'Cst', 'Var', 'Up', 'Nxt',
  'Tick', 'Sto', 'Eval', 'Left', 'Down', 'Right',
  'Sin', 'Cos', 'Tan', 'SquareRoot', 'Power', 'Reciprocal',
  'Enter', 'ChangeSign', 'EnterExponent', 'Delete', 'Backspace',
  'Alpha', 'Digit7', 'Digit8', 'Digit9', 'Divide',
  'LeftShift', 'Digit4', 'Digit5', 'Digit6', 'Multiply',
  'RightShift', 'Digit1', 'Digit2', 'Digit3', 'Subtract',
  'On', 'Digit0', 'Point', 'Space', 'Add',
] as const;

export type Hp48gxKey = (typeof hp48gxKeys)[number];
