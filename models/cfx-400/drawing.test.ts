import { describe, expect, it } from 'vitest';
import { drawingSize, origin, squares, strips } from './drawing';
import { frontLabels, frontWords } from './front-labels';
import { type Cfx400Key, cfx400Keys, digitOf } from './key';
import { findKeyLabels } from './key-labels';
import { buttonPlaces, findCorner, keyPlaces, touchAreaOfB } from './key-places';
import { findBox, isNear } from './test-edges';

/** REQ-20. The cases are those of LookTests.cs of Calcseum: the measurements of cfx400-look.md; each test names its section. */

/** Keys: the cells of the grid, 68.5 wide, between the lines of the rows. */
it('has the keys where the measurements say', () => {
  const columns = [67.25, 135.75, 204.25, 272.75];
  const rows = [[262, 38], [300.25, 38.5], [338.5, 38], [376.5, 38]] as const;
  const expected = rows.flatMap(([y, height]) =>
    columns.map((x) => ({ x: x + origin - 34.25, y: y - height / 2, width: 68.5, height })));
  expect(keyPlaces.map(({ area }) => area)).toEqual(expected);
  expect(new Set([...keyPlaces, ...buttonPlaces].map(({ key }) => key))).toEqual(new Set(cfx400Keys));
});

/** Drawing area and Buttons; the area of B for a finger: decided 2026-12-29. */
it('has the measured size, and the buttons inside it', () => {
  expect(drawingSize).toEqual({ width: 384, height: 425 });
  const areas = Object.fromEntries(buttonPlaces.map(({ key, area: { x, y, width, height } }) => [key, [x - origin, y, width, height]]));
  expect(areas).toEqual({ B: [-10, 48, 30, 24], C: [-20, 126, 42, 38], L: [318, 43, 42, 38], A: [318, 131, 42, 38] });
  expect(touchAreaOfB).toEqual({ x: -20 + origin, y: 41, width: 42, height: 38 });
});

describe('front', () => {
  /** Front labels: each label at its place and in its size; the button names turned. */
  it.each([
    ['Calcseum', 79, 25, 135, 34, '#F2F2EE'],
    ['CFX-400', 192, 26, 267, 35, '#C9B26A'],
    ['SCIENTIFIC CALCULATOR', 85, 159, 262, 168, '#D9CBA2'],
    ['C/ADJ', 42.5, 49, 49.5, 80, '#F2F2EE'],
    ['MODE/AC', 42.5, 96, 49.5, 143, '#F2F2EE'],
    ['LIGHT/F1', 294.5, 49, 301.5, 95, '#F2F2EE'],
    ['F2/INV', 294.5, 105, 301.5, 149, '#F2F2EE'],
  ])('%s is at its place', (word, left, top, right, bottom, color) => {
    const label = frontLabels[frontWords.findIndex((other) => other === word)]!;
    const box = findBox(label.parts);
    expect(isNear(box, { x: left, y: top, width: right - left, height: bottom - top }, 1.2), JSON.stringify(box)).toBe(true);
    expect(label.color).toBe(color);
  });

  /** Front labels and Colours: the squares and the colour strips. */
  it('has its squares and strips', () => {
    expect(squares.map(({ x, y, width, height }) => [x, y, width, height])).toEqual(
      [[42.5, 39.5, 7, 7], [42.5, 145.5, 7, 7], [294.5, 40.5, 7, 7], [294.5, 149.5, 7, 7]]);
    expect(strips.map(({ box: { x, y, width, height }, color }) => [x, y, width, height, color])).toEqual([
      [305, 41, 6, 25, '#7FD6CF'], [305, 69, 6, 26, '#F2F2EE'], [305, 100, 6, 26, '#7FD6CF'], [305, 129, 6, 26, '#E2A070'],
    ]);
  });

  /** INV-1, decided 2026-12-28: "Calcseum" in place of the logo, and no JAPAN N, on the front or the keys. */
  it('has no logo of the manufacturer', () => {
    expect(frontWords).toEqual(['Calcseum', 'CFX-400', 'SCIENTIFIC CALCULATOR', 'C/ADJ', 'MODE/AC', 'LIGHT/F1', 'F2/INV']);
    const words = [...frontWords, ...[...keyPlaces, ...buttonPlaces].flatMap(({ label, f1, f2, baseN }) => [label, f1, f2, baseN])];
    expect(words.filter((word) => /casio|japan/i.test(word))).toEqual([]);
  });
});

/** Where a label of the key is, measured from the corner of the key. */
function findLabel(key: Cfx400Key, name: string) {
  const place = keyPlaces.find((place) => place.key === key)!;
  const label = findKeyLabels(place).find((label) => label.name === name)!;
  const corner = findCorner(place);
  const { x, y, width, height } = findBox(label.parts);
  return { x: x - corner.x, y: y - corner.y, width, height, centerX: x - corner.x + width / 2, centerY: y - corner.y + height / 2 };
}

/**
 * Keys and Colours: the main label at the lower left, F1 at the upper left, F2 at the upper right, the base-n label at the
 * lower right, each in its colour. +/− is one label for both, in the colour of F1 (own choice); = has no base-n label.
 */
it.each(keyPlaces.map((place) => [place.key, place] as const))('the labels of %s have their places and colours', (key, place) => {
  const colors = Object.fromEntries(findKeyLabels(place).map(({ name, color }) => [name, color]));
  expect(colors).toEqual({
    ...(key === 'Digit7' ? { both: '#3FA3A0' } : { f1: '#3FA3A0', f2: '#B86A2E' }),
    main: '#E6E0C4', ...(key === 'Equals' ? {} : { 'base-n': '#4FB27E' }),
  });

  const areas: Record<string, [left: number, top: number, right: number, bottom: number]> = {
    f1: [3, 2, 36, 18], f2: [38, 2, 66, 18], both: [20, 2, 52, 18], main: [12, 18, 36, 35], 'base-n': [36, 19, 66, 35],
  };
  for (const name of Object.keys(colors)) {
    const [left, top, right, bottom] = areas[name]!;
    const box = findLabel(key, name);
    expect(box.x, name).toBeGreaterThanOrEqual(left);
    expect(box.y, name).toBeGreaterThanOrEqual(top);
    expect(box.x + box.width, name).toBeLessThanOrEqual(right);
    expect(box.y + box.height, name).toBeLessThanOrEqual(bottom);
  }

  if (digitOf(key) !== undefined) {
    const digit = findLabel(key, 'main');
    expect(Math.abs(digit.centerX - 24)).toBeLessThanOrEqual(1.5);
    expect(Math.abs(digit.centerY - 26)).toBeLessThanOrEqual(1);
    expect(Math.abs(digit.height - 12)).toBeLessThanOrEqual(1);
  }
});

/** Keys: the small labels have their centres at y 10 and 26, 7 high. */
it.each([
  ['Digit8', 'f1', 22, 10], ['Divide', 'f2', 52, 10], ['Digit7', 'base-n', 50, 26], ['Multiply', 'f2', 52, 10],
] as const)('the small label of %s, %s, is at its place', (key, name, centerX, centerY) => {
  const box = findLabel(key, name);
  expect(Math.abs(box.centerX - centerX)).toBeLessThanOrEqual(1.5);
  expect(Math.abs(box.centerY - centerY)).toBeLessThanOrEqual(1);
  expect(Math.abs(box.height - 7)).toBeLessThanOrEqual(1.2);
});
