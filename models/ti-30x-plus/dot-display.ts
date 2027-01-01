import { format } from './drawing';
import { type Dots, screenHeight, screenWidth, statusHeight, type Ti30xScreen } from './screen';
import { drawSign, letterHeight } from './status-font';

/**
 * The display of 192 × 72 dots (ti30x-look.md, Display): the status line with 2ND, FIX, H, B, or O, SCI or ENG, DEG, RAD, or
 * GRAD, ▸ of the multi-tap, ▲, ▼, and the marks L1 to L3 of the data editor, and below it the dots of the engine with the
 * cursor over them.
 */

/** How long the chequered cursor is shown, in milliseconds (own choice; the engine has no clock). */
export const chequeredTime = 2000;

export const dotSize = { width: 3.04, height: 3 };

/** The upper left corner of the first dot, in the drawing. */
export const firstDot = { x: 108, y: 380 };

/** The marks L1 to L3: their first columns, and their size in dots (section Measures of the data editor). */
const markColumns = [0, 63, 128];
const markWidth = 8;
const markHeight = 7;

/** A sign of the status line. */
export interface StatusSign {
  label: string;

  /** Its first column on the display; its first row is that of the display. */
  column: number;
  dots: Dots;

  /** A mark of a list: light on a dark box (p. 2, 35). */
  isInverted: boolean;
}

/**
 * The signs of the status line that are shown, each at its column (ti30x-look.md, Display). While the calculator is off,
 * there are none. 2ND stands to the right of the mark L1 while the marks are shown.
 */
export function placeSigns(screen: Ti30xScreen): StatusSign[] {
  if (screen.isOff) {
    return [];
  }

  const signs: [isShown: boolean, label: string, column: number][] = [
    [screen.second, '2ND', screen.listMarks ? 12 : 3], [screen.fix, 'FIX', 27],
    [screen.base === 'Hexadecimal', 'H', 41], [screen.base === 'Binary', 'B', 46], [screen.base === 'Octal', 'O', 50],
    [screen.notation === 'Scientific', 'SCI', 72], [screen.notation === 'Engineering', 'ENG', 84],
    [screen.angle === 'Degree', 'DEG', 98], [screen.angle === 'Radian', 'RAD', 113],
    [screen.angle === 'Gradian', 'GRAD', 139], [screen.multiTap, '▸', 162], [screen.moreAbove, '▲', 172],
    [screen.moreBelow, '▼', 180],
  ];
  return [
    ...signs.filter(([isShown]) => isShown)
      .map(([, label, column]) => ({ label, column, dots: drawSign(label), isInverted: false })),
    ...(screen.listMarks ? markColumns.map((column, list) => createMark(`L${list + 1}`, column)) : []),
  ];
}

/** A mark of a list: light letters in a dark box with a margin of one dot. */
function createMark(label: string, column: number): StatusSign {
  const letters = drawSign(label);
  const dots = Array.from({ length: markHeight }, (_, y) => Array.from({ length: markWidth }, (_, x) =>
    !(y > 0 && y <= letterHeight && (letters[y - 1]![x - 1] ?? false))));
  return { label, column, dots, isInverted: true };
}

/**
 * The dots of the whole display: the status line, and the four text lines with the cursor.
 * @param isChequered The cursor is chequered: the engine refused a key less than two seconds ago.
 */
export function findDarkDots(screen: Ti30xScreen, isChequered: boolean): Dots {
  const dots: Dots = Array.from({ length: statusHeight + screenHeight }, () => Array<boolean>(screenWidth).fill(false));
  if (screen.isOff) {
    return dots;
  }

  for (const sign of placeSigns(screen)) {
    sign.dots.forEach((line, row) => line.forEach((isDark, column) => {
      dots[row]![sign.column + column] = isDark;
    }));
  }

  for (let row = 0; row < screenHeight; row++) {
    for (let column = 0; column < screenWidth; column++) {
      dots[statusHeight + row]![column] = isDarkDot(screen, column, row, isChequered);
    }
  }

  return dots;
}

/** The dot of the engine, turned over by the cursor, or the chequered cursor in its place. */
function isDarkDot({ dots, cursor }: Ti30xScreen, column: number, row: number, isChequered: boolean): boolean {
  const isDark = dots[row]?.[column] ?? false;
  const [x, y] = [column - (cursor?.left ?? 0), row - (cursor?.top ?? 0)];
  const isTurned = cursor?.pattern[y]?.[x];
  if (isTurned === undefined) {
    return isDark;
  }

  return isChequered ? (x + y) % 2 === 0 : isDark !== isTurned;
}

/** Right, down, left, and up. */
const directions = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;

/**
 * One path for all dark dots: the outlines of the areas that they form, clockwise, and those of the holes in them, counter-
 * clockwise. No line lies between two dark dots, so none can show at any size of the window.
 */
export function drawDots(dots: Dots): string {
  const isDark = (row: number, column: number) => dots[row]?.[column] ?? false;

  /** An outline goes from this corner of four dots in this direction: it has a dark dot to its right, none to its left. */
  const isOutline = (x: number, y: number, direction: number) => {
    const [right, left] = ([[[y, x], [y - 1, x]], [[y, x - 1], [y, x]], [[y - 1, x - 1], [y, x - 1]], [[y - 1, x], [y - 1, x - 1]]] as const)[direction]!;
    return isDark(...right) && !isDark(...left);
  };

  const place = (x: number, y: number) => [format(firstDot.x + x * dotSize.width), format(firstDot.y + y * dotSize.height)] as const;
  const upperEdges = new Set<string>();
  const parts: string[] = [];
  dots.forEach((line, startY) => line.forEach((_, startX) => {
    if (!isOutline(startX, startY, 0) || upperEdges.has(`${startX},${startY}`)) {
      return;
    }

    parts.push(`M${place(startX, startY).join(',')}`);
    let [x, y, direction] = [startX, startY, 0];
    do {
      if (direction === 0) {
        upperEdges.add(`${x},${y}`);
      }

      x += directions[direction]![0];
      y += directions[direction]![1];

      // Two dark dots that touch only at a corner stay apart: the turn to the right comes first.
      const next = [1, 0, 3].map((turn) => (direction + turn) % 4).find((turned) => isOutline(x, y, turned))!;
      if (next !== direction) {
        const [cornerX, cornerY] = place(x, y);
        parts.push(direction % 2 === 0 ? `H${cornerX}` : `V${cornerY}`);
      }

      direction = next;
    } while (x !== startX || y !== startY || direction !== 0);

    parts.push('Z');
  }));
  return parts.join('');
}
