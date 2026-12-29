import { type Box, gridColumns, gridRows, origin, type Point } from './drawing';
import type { Cfx400Key } from './key';

/**
 * A calculator key in the grid of 4 × 4 below the display, with its four labels (cfx400-behaviour.md, Calculator keys), or
 * a button at a side of the case. The names are those of KeyPlace.cs of Calcseum.
 */
export interface KeyPlace {
  key: Cfx400Key;

  /** The main label, or the letter of the manual for a button. */
  label: string;

  /** The label at the upper left, or the one label above the key in the middle if it equals `f2`. */
  f1: string;

  /** The label at the upper right. */
  f2: string;

  /** The label at the lower right, for the base-n mode. */
  baseN: string;

  /** Where a press counts, in the units of the drawing. */
  area: Box;
}

/** From the units of cfx400-look.md to those of the drawing. */
const place = ({ x, ...box }: Box): Box => ({ x: x + origin, ...box });

/** The upper left corner of a key in the units of cfx400-look.md. */
export const findCorner = ({ area }: KeyPlace): Point => ({ x: area.x - origin, y: area.y });

function create(
  key: Cfx400Key, label: string, f1: string, f2: string, baseN: string, column: number, row: number,
): KeyPlace {
  const [x, y] = [gridColumns[column]!, gridRows[row]!];
  const area = place({ x, y, width: gridColumns[column + 1]! - x, height: gridRows[row + 1]! - y });
  return { key, label, f1, f2, baseN, area };
}

/** The keys from top to bottom, each row from left to right (p. 4, p. 8; the brackets: cfx400-look.md, Keys). */
export const keyPlaces: readonly KeyPlace[] = [
  create('Digit7', '7', '+/−', '+/−', 'DEC', 0, 0),
  create('Digit8', '8', '1/x', 'x!', 'BIN', 1, 0),
  create('Digit9', '9', '√', 'x²', 'OCT', 2, 0),
  create('Divide', '÷', 'MR', 'DEG', 'HEX', 3, 0),
  create('Digit4', '4', 'log', '10ˣ', 'E', 0, 1),
  create('Digit5', '5', 'ln', 'eˣ', 'F', 1, 1),
  create('Digit6', '6', 'xʸ', 'x^(1/y)', 'XOR', 2, 1),
  create('Multiply', '×', 'Min', 'RAD', 'AND', 3, 1),
  create('Digit1', '1', 'sin', 'sin⁻¹', 'B', 0, 2),
  create('Digit2', '2', 'cos', 'cos⁻¹', 'C', 1, 2),
  create('Digit3', '3', 'tan', 'tan⁻¹', 'D', 2, 2),
  create('Subtract', '−', 'M−', 'GRA', 'NEG', 3, 2),
  create('Digit0', '0', '°′″', '←', 'A', 0, 3),
  create('Point', '.', 'EXP', 'π', 'EXP', 1, 3),
  create('Equals', '=', '[', ']', '', 2, 3), // = has no base-n label.
  create('Add', '+', 'M+', '%', 'OR', 3, 3),
];

const createButton = (key: Cfx400Key, x: number, y: number, width: number, height: number): KeyPlace =>
  ({ key, label: key, f1: '', f2: '', baseN: '', area: place({ x, y, width, height }) });

/**
 * B and C at the left, L and A at the right, each the upper one first (p. 2). A press counts also on the case beside a
 * button, up to 20 inside it, so that the small buttons are easy to hit: own choice.
 */
export const buttonPlaces: readonly KeyPlace[] = [
  createButton('B', -10, 48, 30, 24),
  createButton('C', -20, 126, 42, 38),
  createButton('L', 318, 43, 42, 38),
  createButton('A', 318, 131, 42, 38),
];

/** Where a finger presses B, as large as the area of C (decided 2026-12-29), in the units of the drawing. */
export const touchAreaOfB: Box = place({ x: -20, y: 41, width: 42, height: 38 });

/**
 * The part of a button that stands out of the case, in the units of cfx400-look.md (Buttons). C, L, and A are 20 × 38, L
 * centred at y 62: own choice. B is a round pusher of diameter 10 with its centre at x −3, y 60, cut by the case at x = 0.
 */
export const buttonShapes: Partial<Record<Cfx400Key, string>> = {
  B: 'M 0,64 A 5,5 0 1 1 0,56 Z',
  C: 'M 0,126 V 164 H -16 A 4,4 0 0 1 -20,160 V 130 A 4,4 0 0 1 -16,126 Z',
  L: 'M 340,43 H 356 A 4,4 0 0 1 360,47 V 77 A 4,4 0 0 1 356,81 H 340 Z',
  A: 'M 340,131 H 356 A 4,4 0 0 1 360,135 V 165 A 4,4 0 0 1 356,169 H 340 Z',
};
