import type { Box } from './drawing';
import type { Hp48gxKey } from './key';

/** A key with the place of its opening in the drawing, as KeyPlace.cs of Calcseum (hp48gx-look.md, Keys). */
export interface KeyPlace {
  key: Hp48gxKey;
  area: Box;

  /** The label on the key, or the letter beside a menu key: the name for tests and screen readers. */
  label: string;

  /** The place of the cap while nothing presses the key. */
  cap: Box;

  /**
   * For a finger: the opening and half of the gap to each neighbour, at the outer edges as much as inside, as on the
   * HP-35. The mouse needs the key itself.
   */
  touchArea: Box;
}

/** What the cap leaves free of its opening: left, top, right, bottom. */
const gap = { left: 7, top: 10, right: 3, bottom: 3 };

/** The upper edges of the rows. */
const rows = [690, 806.5, 923, 1036, 1151.5, 1266.5, 1382, 1496.5, 1612];

/** The left edges in the rows with six keys. */
const narrowPlaces = [72, 189, 306.5, 424, 541, 658.5];

/** The left edges in the rows with five keys. */
const widePlaces = [72, 205.5, 348, 490.5, 632.5];

function create(key: Hp48gxKey, area: Box, label: string): Omit<KeyPlace, 'touchArea'> {
  const cap = {
    x: area.x + gap.left,
    y: area.y + gap.top,
    width: area.width - gap.left - gap.right,
    height: area.height - gap.top - gap.bottom,
  };
  return { key, area, label, cap };
}

const narrow = (key: Hp48gxKey, row: number, column: number, label: string) =>
  create(key, { x: narrowPlaces[column]!, y: rows[row]!, width: 86, height: row === 0 ? 58 : 67 }, label);

/** The first key in the rows with five keys is as narrow as those above. */
const wide = (key: Hp48gxKey, row: number, column: number, label: string) =>
  create(key, { x: widePlaces[column]!, y: rows[row]!, width: column === 0 ? 86 : 111, height: 67 }, label);

/** The keys from top to bottom, each row from left to right. */
const openings = [
  narrow('A', 0, 0, 'A'),
  narrow('B', 0, 1, 'B'),
  narrow('C', 0, 2, 'C'),
  narrow('D', 0, 3, 'D'),
  narrow('E', 0, 4, 'E'),
  narrow('F', 0, 5, 'F'),
  narrow('Mth', 1, 0, 'MTH'),
  narrow('Prg', 1, 1, 'PRG'),
  narrow('Cst', 1, 2, 'CST'),
  narrow('Var', 1, 3, 'VAR'),
  narrow('Up', 1, 4, '▲'),
  narrow('Nxt', 1, 5, 'NXT'),
  narrow('Tick', 2, 0, "'"),
  narrow('Sto', 2, 1, 'STO'),
  narrow('Eval', 2, 2, 'EVAL'),
  narrow('Left', 2, 3, '◀'),
  narrow('Down', 2, 4, '▼'),
  narrow('Right', 2, 5, '▶'),
  narrow('Sin', 3, 0, 'SIN'),
  narrow('Cos', 3, 1, 'COS'),
  narrow('Tan', 3, 2, 'TAN'),
  narrow('SquareRoot', 3, 3, '√x'),
  narrow('Power', 3, 4, 'yˣ'),
  narrow('Reciprocal', 3, 5, '1/x'),
  create('Enter', { x: narrowPlaces[0]!, y: rows[4]!, width: 204, height: 67 }, 'ENTER'),
  narrow('ChangeSign', 4, 2, '+/−'),
  narrow('EnterExponent', 4, 3, 'EEX'),
  narrow('Delete', 4, 4, 'DEL'),
  narrow('Backspace', 4, 5, '⇐'),
  wide('Alpha', 5, 0, 'α'),
  wide('Digit7', 5, 1, '7'),
  wide('Digit8', 5, 2, '8'),
  wide('Digit9', 5, 3, '9'),
  wide('Divide', 5, 4, '÷'),
  wide('LeftShift', 6, 0, '↰'),
  wide('Digit4', 6, 1, '4'),
  wide('Digit5', 6, 2, '5'),
  wide('Digit6', 6, 3, '6'),
  wide('Multiply', 6, 4, '×'),
  wide('RightShift', 7, 0, '↱'),
  wide('Digit1', 7, 1, '1'),
  wide('Digit2', 7, 2, '2'),
  wide('Digit3', 7, 3, '3'),
  wide('Subtract', 7, 4, '−'),
  wide('On', 8, 0, 'ON'),
  wide('Digit0', 8, 1, '0'),
  wide('Point', 8, 2, '.'),
  wide('Space', 8, 3, 'SPC'),
  wide('Add', 8, 4, '+'),
];

/** The rows of keys, each from left to right. */
const rowsOfKeys = rows.map((y) => openings.filter(({ area }) => area.y === y));

/** The keys from top to bottom, each row from left to right. */
export const keyPlaces: readonly KeyPlace[] = rowsOfKeys.flatMap((row, i) => {
  const above = rowsOfKeys[i - 1]?.[0]?.area;
  const below = rowsOfKeys[i + 1]?.[0]?.area;
  const { y, height } = row[0]!.area;
  const halfAbove = above ? (y - above.y - above.height) / 2 : undefined;
  const halfBelow = below ? (below.y - y - height) / 2 : undefined;
  const top = halfAbove ?? halfBelow!;
  const bottom = halfBelow ?? halfAbove!;

  /** Half of the gap behind each key but the last one */
  const halfGaps = row.slice(1).map(({ area }, j) => (area.x - row[j]!.area.x - row[j]!.area.width) / 2);
  return row.map((place, j) => {
    const left = halfGaps[j - 1] ?? halfGaps[j]!;
    const right = halfGaps[j] ?? left;
    const { area } = place;
    return {
      ...place,
      touchArea: { x: area.x - left, y: area.y - top, width: left + area.width + right, height: top + area.height + bottom },
    };
  });
});
