import { expect, test } from 'vitest';
import { drawDots, findDarkDots, placeSigns } from './dot-display';
import { type Dots, plainSigns, screenHeight, screenWidth, type Ti30xScreen } from './screen';
import { trace } from './test-edges';

const createDots = (isDark: (row: number, column: number) => boolean = () => false): Dots =>
  Array.from({ length: screenHeight }, (_, row) => Array.from({ length: screenWidth }, (_, column) => isDark(row, column)));

/** A screen without a dot; only the angle is shown. */
const plain: Ti30xScreen = {
  ...plainSigns, dots: createDots(), lines: [''], cursor: null, second: false, moreAbove: false, moreBelow: false, cursorFull: false,
};

/** Each dark dot as `row,column`. */
const list = (dots: Dots): string[] => dots.flatMap((line, row) => line.flatMap((isDark, column) => (isDark ? [`${row},${column}`] : [])));

const findDark = (screen: Ti30xScreen, isChequered = false) => list(findDarkDots(screen, isChequered));

const findBounds = (dots: string[]) => {
  const places = dots.map((dot) => dot.split(',').map(Number) as [number, number]);
  const [rows, columns] = [places.map(([row]) => row), places.map(([, column]) => column)];
  return [Math.min(...columns), Math.max(...columns), Math.min(...rows), Math.max(...rows)];
};

/** The dots that a path fills, each read in its middle, with the rule nonzero. */
function readPath(d: string): string[] {
  const shapes = (d.match(/M[^Z]*Z/g) ?? []).map(trace);
  const turns = Array.from({ length: 72 }, () => Array<number>(screenWidth).fill(0));
  for (const points of shapes) {
    points.forEach(([x1, y1], i) => {
      const [x2, y2] = points[(i + 1) % points.length]!;
      expect(x1 === x2 || y1 === y2).toBe(true);
      const [first, last] = [Math.round((Math.min(y1, y2) - 380) / 3), Math.round((Math.max(y1, y2) - 380) / 3)];
      for (let row = first; row < last; row++) {
        for (let column = Math.round((x1 - 108) / 3.04); column < screenWidth; column++) {
          turns[row]![column]! += y2 > y1 ? -1 : 1;
        }
      }
    });
  }

  expect(turns.flat().every((turn) => turn === 0 || turn === 1)).toBe(true); // No dot is filled twice.
  return list(turns.map((line) => line.map((turn) => turn !== 0)));
}

/** ti30x-look.md, Display: the columns and rows of each sign, the last ones included. */
test.each([
  ['2ND', 3, 15, 0, 4, { second: true }], ['FIX', 27, 37, 0, 4, { fix: true }], ['H', 41, 44, 0, 4, { base: 'Hexadecimal' }],
  ['B', 46, 49, 0, 4, { base: 'Binary' }], ['O', 50, 53, 0, 4, { base: 'Octal' }],
  ['SCI', 72, 82, 0, 4, { notation: 'Scientific' }], ['ENG', 84, 96, 0, 4, { notation: 'Engineering' }],
  ['DEG', 98, 109, 0, 4, { angle: 'Degree' }], ['RAD', 113, 126, 0, 4, { angle: 'Radian' }],
  ['GRAD', 139, 157, 0, 4, { angle: 'Gradian' }], ['▸', 162, 164, 0, 4, { multiTap: true }],
  ['▲', 172, 176, 0, 2, { moreAbove: true }], ['▼', 180, 184, 2, 4, { moreBelow: true }],
] as [string, number, number, number, number, Partial<Ti30xScreen>][])(
  'the sign %s is at its place', (label, left, right, top, bottom, changes) => {
    // An angle is always shown; RAD stands beside each other sign, and DEG beside RAD.
    const screen: Ti30xScreen = { ...plain, angle: label === 'RAD' ? 'Degree' : 'Radian' };
    const without = new Set(findDark(screen));
    const dots = findDark({ ...screen, ...changes }).filter((dot) => !without.has(dot));
    expect(findBounds(dots)).toEqual([left, right, top, bottom]);
    expect(placeSigns({ ...screen, ...changes }).map((sign) => sign.label)).toContain(label);
  });

/** Measures of the data editor (ti30x-behaviour.md): dark boxes of 8 × 7 dots with light letters; 2ND stands beside L1. */
test('the marks of the lists are at their places', () => {
  const without = new Set(findDark(plain));
  const marks = new Set(findDark({ ...plain, listMarks: true }).filter((dot) => !without.has(dot)));
  for (const left of [0, 63, 128]) {
    let count = 0;
    for (let row = 0; row < 7; row++) {
      for (let column = left; column < left + 8; column++) {
        const isDark = marks.delete(`${row},${column}`);
        count += isDark ? 1 : 0;
        if (row === 0 || row === 6 || column === left || column === left + 7) {
          expect(isDark).toBe(true);
        }
      }
    }

    expect(count).toBeGreaterThanOrEqual(30); // The letters are light.
    expect(count).toBeLessThanOrEqual(46);
  }

  expect(marks.size).toBe(0);
  const second = findDark({ ...plain, listMarks: true, second: true })
    .filter((dot) => Number(dot.split(',')[1]) > 7 && Number(dot.split(',')[1]) < 63);
  expect(findBounds(second)).toEqual([12, 24, 0, 4]);
});

/** ti30x-look.md, Display: the dots of the engine begin below the eight rows of the status line. */
test('the cursor turns the dots over, or is chequered', () => {
  const screen: Ti30xScreen = {
    ...plain, dots: createDots((row, column) => row === 10 && column === 20), cursorFull: true,
    cursor: { left: 20, top: 10, pattern: [[true, true, false], [true, false, false]] },
  };
  const read = (isChequered: boolean) => findDark(screen, isChequered).filter((dot) => Number(dot.split(',')[0]) >= 8);
  expect(read(false)).toEqual(['18,21', '19,20']);
  expect(read(true)).toEqual(['18,20', '18,22', '19,21']);
});

/** ti30x-look.md, Display: when the calculator is off, the display is empty. */
test('the display is empty while the calculator is off', () => {
  const screen = { ...plain, second: true, listMarks: true, dots: createDots(() => true), isOff: true };
  expect(placeSigns(screen)).toEqual([]);
  expect(drawDots(findDarkDots(screen, false))).toBe('');
});

/** ti30x-look.md, Display: each dot is 3.04 wide and 3 high, the first one at (108, 380), and the picture ends at (692, 596). */
test('the path has the dots at their places', () => {
  const dots: Dots = Array.from({ length: 72 }, () => Array<boolean>(screenWidth).fill(false));
  dots[0]![0] = dots[71]![190] = dots[71]![191] = true;
  expect(drawDots(dots)).toBe('M108,380H111.04V383H108V380ZM685.6,593H691.68V596H685.6V593Z');
});

/** ti30x-look.md, Display: no light line shows between the dots, so the path has no line between two dark dots. */
test('a block of dots is one outline', () => {
  const block = createDots((row, column) => row >= 20 && row < 44 && column >= 50 && column < 74);
  expect(drawDots(block)).toBe('M260,440H332.96V512H260V440Z');
});

test('the path fills exactly the dark dots, with holes and dots that touch at a corner', () => {
  let state = 7;
  const mixed = createDots(() => (state = (state * 48271) % 2147483647) % 5 < 3);
  const ring = createDots((row, column) => row >= 5 && row < 12 && column >= 5 && column < 12 && !(row === 8 && column > 6 && column < 10));
  const steps = createDots((row, column) => row < 20 && row === column);
  for (const dots of [mixed, ring, steps, createDots(() => true)]) {
    const all = findDarkDots({ ...plain, dots, second: true, listMarks: true }, false);
    expect(readPath(drawDots(all))).toEqual(list(all));
  }
});
