import type { NumberBase } from './number-base';
import type { AngleUnit, Notation } from './number-format';

/** Dots: rows, then columns; true is a dark dot. */
export type Dots = boolean[][];

/** Dots of a row. */
export const screenWidth = 192;

/** Rows of the four text lines. */
export const screenHeight = 64;

/** Rows of the status line above them. */
export const statusHeight = 8;

/** Rows of a text line in the normal font. */
export const lineHeight = 16;

/**
 * What the display shows: the dots of the four text lines without the status line, the signs of the status line, and the
 * cursor, which the view draws over the dots.
 */
export interface Ti30xScreen {
  readonly dots: Dots;

  /**
   * A text form of the visible lines, for tests: a line with a result is `entry|result`, a result in a line of its own
   * `|result`, and the entry line holds the entry. In the data editor, the four rows of the lists have `|` between the
   * columns and `›` before the highlighted cell, and the edit line follows.
   */
  readonly lines: readonly string[];
  readonly cursor: Ti30xCursor | null;
  readonly second: boolean;
  readonly moreAbove: boolean;
  readonly moreBelow: boolean;
  readonly cursorFull: boolean;

  /** The multi-tap of π e i lasts: a small ▸ at the right of the status line (p. 2, 6). */
  readonly multiTap: boolean;

  /** The set unit of angles: DEG, RAD, or GRAD in the status line. */
  readonly angle: AngleUnit;

  /** SCI or ENG in the status line; nothing for NORMAL. */
  readonly notation: Notation;

  /** FIX in the status line: a number of decimals is set. */
  readonly fix: boolean;

  /** The data editor is shown: L1, L2, and L3 stand in the status line above their columns (p. 2, 35). */
  readonly listMarks: boolean;

  /** H, B, or O in the status line; nothing for DEC (p. 2). */
  readonly base: NumberBase;

  /** The calculator is off: no dot is dark, and the status line is empty too. The text form is `off`. */
  readonly isOff: boolean;
}

/** The signs of a screen that few screens set. */
export const plainSigns = {
  multiTap: false, angle: 'Degree', notation: 'Normal', fix: false, listMarks: false, base: 'Decimal', isOff: false,
} as const satisfies Partial<Ti30xScreen>;

/** The cursor: its dots are turned over where the pattern is true. */
export interface Ti30xCursor {
  /** The column of the first column of the pattern. */
  readonly left: number;

  /** The row of the first row of the pattern. */
  readonly top: number;
  readonly pattern: Dots;
}

/** The same dots, lines, cursor, and signs. */
export function showsSame(one: Ti30xScreen, other: Ti30xScreen): boolean {
  return JSON.stringify(signsOf(one)) === JSON.stringify(signsOf(other))
    && JSON.stringify([one.lines, one.cursor, one.dots]) === JSON.stringify([other.lines, other.cursor, other.dots]);
}

const signsOf = (screen: Ti30xScreen) => [
  screen.second, screen.moreAbove, screen.moreBelow, screen.cursorFull, screen.multiTap, screen.angle, screen.notation,
  screen.fix, screen.listMarks, screen.base, screen.isOff,
];
