import type { Box } from './drawing';
import type { El531thKey } from './key';

/** A key: its place in the drawing (el531th-look.md, Keys) and the texts of its labels. */
export interface KeyPlace {
  key: El531thKey;
  label: string;

  /** The outer edges. */
  area: Box;

  /** The radius of the corners. The arrow keys and RESET have their own shape. */
  radius: number;

  /** The label for 2ndF, above the key. */
  second: string;

  /** The label for ALPHA, the logical operations, and the statistics, above the key. */
  alpha: string;

  /** A second name of the key itself, below it. */
  below: string;
}

const roundTop = 514.3;
const secondRoundTop = 684;
const thirdRoundTop = 755.9;

const round = (key: El531thKey, label: string, x: number, y: number, second = '', alpha = ''): KeyPlace =>
  ({ key, label, area: { x, y, width: 118.4, height: 45.3 }, radius: 22.6, second, alpha, below: '' });

const functionKey = (
  key: El531thKey, label: string, x: number, y: number, second = '', alpha = '', below = '',
): KeyPlace => ({ key, label, area: { x, y, width: 87.4, height: 54.3 }, radius: 11.7, second, alpha, below });

const digit = (key: El531thKey, label: string, x: number, y: number, second = '', alpha = '', below = ''): KeyPlace =>
  ({ key, label, area: { x, y, width: 115.4, height: 84.3 }, radius: 21.7, second, alpha, below });

const operation = (
  key: El531thKey, label: string, x: number, y: number, second = '', alpha = '', below = '', width = 93.4,
): KeyPlace => ({ key, label, area: { x, y, width, height: 61.3 }, radius: 13.7, second, alpha, below });

const shaped = (key: El531thKey, label: string, area: Box): KeyPlace =>
  ({ key, label, area, radius: 0, second: '', alpha: '', below: '' });

/** The keys from top to bottom, each row from left to right (el531th-behaviour.md, Keys). */
export const keyPlaces: readonly KeyPlace[] = [
  round('Home', 'HOME', 65.8, roundTop),
  round('OnClear', 'ON/C', 615.8, roundTop, 'OFF'),
  shaped('Left', '◀', { x: 143, y: 600, width: 159, height: 44 }),
  shaped('Right', '▶', { x: 500, y: 600, width: 159, height: 44 }),
  shaped('Up', '▲', { x: 305, y: 539, width: 192, height: 48 }),
  shaped('Down', '▼', { x: 305, y: 657, width: 192, height: 48 }),
  round('SecondFunction', '2ndF', 65.8, secondRoundTop),
  round('Mode', 'MODE', 615.8, secondRoundTop, 'CA'),

  round('Alpha', 'ALPHA', 203.3, thirdRoundTop, 'STAT VAR'),
  round('SetUp', 'SET UP', 340.8, thirdRoundTop),
  round('Delete', 'DEL', 478.3, thirdRoundTop, 'INS'),
  shaped('Reset', 'RESET', { x: 694, y: 763.5, width: 30, height: 30 }),

  functionKey('Hyperbolic', 'hyp', 81.3, 842.7, 'arc hyp', 'NOT'),
  functionKey('Sine', 'sin', 191.3, 842.7, 'sin⁻¹', 'AND'),
  functionKey('Cosine', 'cos', 301.3, 842.7, 'cos⁻¹', 'OR'),
  functionKey('Tangent', 'tan', 411.3, 842.7, 'tan⁻¹', 'XOR'),
  functionKey('Pi', 'π', 521.3, 842.7, 'DRG▶', 'XNOR'),
  functionKey('AngularUnit', 'DRG', 631.3, 842.7),

  functionKey('Power', 'yˣ', 81.3, 934.5, 'ˣ√', 'A'),
  functionKey('SquareRoot', '√', 191.3, 934.5, '', 'B'),
  functionKey('Square', 'x²', 301.3, 934.5, 'x⁻¹', 'C'),
  functionKey('Cube', 'x³', 411.3, 934.5, '³√', 'D'),
  functionKey('Logarithm', 'log', 521.3, 934.5, '10ˣ', 'E'),
  functionKey('NaturalLogarithm', 'ln', 631.3, 934.5, 'eˣ', 'F'),

  functionKey('Exponent', 'Exp', 81.3, 1026.4, '←,→'),
  functionKey('Fraction', 'a b/c', 191.3, 1026.4, 'd/c'),
  functionKey('Sexagesimal', "D°M'S", 301.3, 1026.4, '↔DEG'),
  functionKey('Recall', 'RCL', 411.3, 1026.4, '', 'X'),
  functionKey('Store', 'STO', 521.3, 1026.4, ',', 'Y', '(x,y)'),
  functionKey('MemoryAdd', 'M+', 631.3, 1026.4, 'M−', 'M', 'DATA CD'),

  digit('Digit7', '7', 81.3, 1121.3, 'RANDOM', 'ȳ'),
  digit('Digit8', '8', 221.3, 1121.3, '→rθ', 'sy'),
  digit('Digit9', '9', 361.3, 1121.3, '→xy', 'σy'),
  operation('OpenParenthesis', '(', 507.3, 1132.8, "x'", 'a'),
  operation('CloseParenthesis', ')', 625.3, 1132.8, "y'", 'b'),

  digit('Digit4', '4', 81.3, 1235.1, 'n!', 'x̄'),
  digit('Digit5', '5', 221.3, 1235.1, 'nCr', 'sx'),
  digit('Digit6', '6', 361.3, 1235.1, 'nPr', 'σx'),
  operation('Multiply', '×', 507.3, 1246.6, '▶HEX', 'c'),
  operation('Divide', '÷', 625.3, 1246.6, '▶BIN', 'r'),

  digit('Digit1', '1', 81.3, 1348.9, '%', 'Σxy'),
  digit('Digit2', '2', 221.3, 1348.9, '', 'Σy'),
  digit('Digit3', '3', 361.3, 1348.9, '', 'Σy²'),
  operation('Add', '+', 507.3, 1360.4, '▶PEN'),
  operation('Subtract', '−', 625.3, 1360.4, '▶OCT'),

  digit('Digit0', '0', 81.3, 1463.3, 'MDF', 'n'),
  digit('DecimalPoint', '.', 221.3, 1463.3, '', 'Σx'),
  digit('ChangeSign', '+/−', 361.3, 1463.3, 'M-CLR', 'Σx²', 'NEG'),
  operation('Equals', '=', 507.3, 1475.3, '▶DEC', 'ANS', 'ENT', 211.4),
];
