import { type ArrowKey, findQuarterArea } from './arrow-pad';
import type { KeyColor } from './colors';
import type { Box, Radii } from './drawing';
import type { Ti30xKey } from './key';

/** A key in the drawing (ti30x-look.md, Keys). */
export interface KeyPlace {
  key: Ti30xKey;

  /** The text form of the label on the key. */
  label: string;

  /** The name for screen readers and tests, after the first label of the key. No two keys have the same. */
  name: string;

  /** The text form of the second function, printed above the key; empty if there is none. */
  second: string;

  /** The cap; of an arrow key, the bounds of its quarter of the pad. */
  area: Box;

  /** The corners of the cap; 0 for an arrow key, which has the shape of `findQuarter`. */
  radii: Radii;
  color: KeyColor;
}

const keyWidth = 93;
const keyHeight = 69;
const keyRadius = 9;
const whiteKeyHeight = 77;
const whiteKeyRadius = 8;

/** The radius at the four outer corners of the block of white keys. */
const blockRadius = 20;

const columnEdges = [102.5, 228.7, 355, 481.3, 607];
const rowEdges = [690, 791, 892, 992, 1093, 1194, 1295, 1396, 1496];

/** The upper edges of the white keys, from the sixth row on. */
const whiteRowEdges = [1193, 1304.5, 1415.5, 1526.5];

type Entry = [key: Ti30xKey, label: string, name: string, second: string, color: KeyColor];

const rows: Entry[][] = [
  [
    ['Second', '2nd', '2nd', '', 'Light'], ['Mode', 'mode', 'mode', 'quit', 'Dark'],
    ['Delete', 'delete', 'delete', 'insert', 'Dark'],
  ],
  [
    ['Logarithm', 'ln log', 'ln', '', 'Dark'], ['Math', 'math', 'math', '', 'Dark'],
    ['Data', 'data', 'data', 'stat-reg/distr', 'Dark'],
  ],
  [
    ['PowerOfE', 'e□ 10□', 'e to a power', '', 'Dark'], ['Exponent', 'EE', 'EE', '', 'Dark'],
    ['Probability', '! nCr nPr', 'factorial', 'random', 'Dark'], ['Table', 'table', 'table', 'expr-eval', 'Dark'],
    ['Clear', 'clear', 'clear', '', 'Dark'],
  ],
  [
    ['Pi', 'π e i', 'pi', 'complex', 'Dark'], ['Sine', 'sin sin⁻¹', 'sin', '', 'Dark'],
    ['Cosine', 'cos cos⁻¹', 'cos', '', 'Dark'], ['Tangent', 'tan tan⁻¹', 'tan', '', 'Dark'],
    ['Divide', '÷', 'divided by', '%', 'Grey'],
  ],
  [
    ['Power', 'x□', 'x to a power', 'ⁿ√', 'Dark'], ['Fraction', '□/□', 'fraction', '1/□', 'Dark'],
    ['OpenParenthesis', '(', 'open parenthesis', 'constants', 'Dark'],
    ['CloseParenthesis', ')', 'close parenthesis', 'op', 'Dark'], ['Multiply', '×', 'times', 'set op', 'Grey'],
  ],
  [
    ['Square', 'x²', 'x squared', '√', 'Dark'], ['Digit7', '7', '7', 'U □/□', 'White'],
    ['Digit8', '8', '8', 'convert', 'White'], ['Digit9', '9', '9', 'base n', 'White'],
    ['Subtract', '−', 'minus', '◂◐', 'Grey'],
  ],
  [
    ['Variable', 'x abcd yzt', 'x', 'clear var', 'Dark'], ['Digit4', '4', '4', 'D', 'White'],
    ['Digit5', '5', '5', 'E', 'White'], ['Digit6', '6', '6', 'F', 'White'], ['Add', '+', 'plus', '◑▸', 'Grey'],
  ],
  [
    ['Store', 'sto→', 'sto', 'recall', 'Dark'], ['Digit1', '1', '1', 'A', 'White'], ['Digit2', '2', '2', 'B', 'White'],
    ['Digit3', '3', '3', 'C', 'White'], ['Toggle', '◂▸≈', 'toggle', 'f◂▸d', 'Grey'],
  ],
  [
    ['On', 'on', 'on', 'off', 'Dark'], ['Digit0', '0', '0', 'reset', 'White'],
    ['DecimalPoint', '.', 'decimal point', ',', 'White'], ['Negative', '(−)', 'negative', 'answer', 'White'],
    ['Enter', 'enter', 'enter', '', 'Grey'],
  ],
];

const arrows: [ArrowKey, string][] = [['Left', '◀'], ['Right', '▶'], ['Up', '▲'], ['Down', '▼']];

const arrowPlaces = arrows.map(([key, label]): KeyPlace =>
  ({ key, label, name: key.toLowerCase(), second: '', area: findQuarterArea(key), radii: 0, color: 'Grey' }));

function findCap(key: Ti30xKey, row: number, column: number, color: KeyColor): Pick<KeyPlace, 'area' | 'radii'> {
  const x = columnEdges[column]!;
  if (color !== 'White') {
    return { area: { x, y: rowEdges[row]!, width: keyWidth, height: keyHeight }, radii: keyRadius };
  }

  const radius = (corner: Ti30xKey) => (key === corner ? blockRadius : whiteKeyRadius);
  return {
    area: { x, y: whiteRowEdges[row - 5]!, width: keyWidth, height: whiteKeyHeight },
    radii: [radius('Digit7'), radius('Digit9'), radius('Negative'), radius('Digit0')],
  };
}

/**
 * The keys from top to bottom, each row from left to right; the arrow pad takes the columns 4 and 5 of the rows 1 and 2.
 */
export const keyPlaces: readonly KeyPlace[] = rows.flatMap((entries, row) => [
  ...entries.map(([key, label, name, second, color], column): KeyPlace =>
    ({ key, label, name, second, ...findCap(key, row, column, color), color })),
  ...(row === 0 ? arrowPlaces : []),
]);
