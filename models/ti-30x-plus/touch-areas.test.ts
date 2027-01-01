import { expect, test } from 'vitest';
import { isArrow, pad } from './arrow-pad';
import type { Ti30xKey } from './key';
import { keyPlaces } from './key-places';
import { isInside } from './test-edges';
import { touchAreas } from './touch-areas';

/** REQ-31 and the decision of 2027-01-01: a finger in a gap presses the nearest key. The measures are those of ti30x-look.md. */
const shapes = touchAreas.map(({ key, corners }) => ({ key, corners: corners.map(({ x, y }) => [x, y] as const) }));

const findKeys = (x: number, y: number): Ti30xKey[] =>
  shapes.filter(({ corners }) => isInside(corners, [x, y])).map(({ key }) => key);

const edgesOf = (key: Ti30xKey) => {
  const { corners } = shapes.find((shape) => shape.key === key)!;
  const [xs, ys] = [corners.map(([x]) => x), corners.map(([, y]) => y)];
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};

const expectEdges = (key: Ti30xKey, ...expected: number[]) =>
  edgesOf(key).forEach((edge, i) => expect(edge, `${key} ${i}`).toBeCloseTo(expected[i]!, 6));

test('each key has one area, which contains its cap', () => {
  expect(touchAreas.map(({ key }) => key).sort()).toEqual(keyPlaces.map(({ key }) => key).sort());
  for (const { key, area } of keyPlaces.filter((place) => !isArrow(place.key))) {
    for (const [x, y] of [[0.1, 0.1], [area.width - 0.1, 0.1], [0.1, area.height - 0.1], [area.width - 0.1, area.height - 0.1]]) {
      expect(findKeys(area.x + x!, area.y + y!)).toEqual([key]);
    }
  }
});

test('an area reaches to the middle of each gap', () => {
  expectEdges('Sine', 212.1, 976.5, 338.35, 1077);
  expectEdges('Digit8', 338.35, 1177.5, 464.65, 1287.25); // White: 7.5 below the row above, 17.25 above the next one
  expectEdges('Delete', 338.35, 674, 469, 775); // The pad begins at 490.
  expectEdges('Clear', 590.65, 870.5, 716.35, 976.5); // The pad ends at 849.
});

test('at the edge of the keyboard, an area reaches as far outward as inward', () => {
  expectEdges('Second', 85.9, 674, 212.1, 775);
  expectEdges('On', 85.9, 1480.5, 212.1, 1580.5);
  expectEdges('Digit0', 212.1, 1509.5, 338.35, 1620.5);
  expectEdges('Enter', 590.65, 1480.5, 716.35, 1580.5);
});

test('the areas do not overlap and have no holes', () => {
  const wrong: string[] = [];

  // A little beside whole numbers, so that no point lies on a limit.
  for (let x = 0.03; x < 800; x += 3) {
    for (let y = 600.04; y < 1702; y += 3) {
      const keys = findKeys(x, y);
      const isKeyboard = x > 86 && x < 710 && y > 679 && y < 1580;
      if (keys.length > 1 || (isKeyboard && keys.length === 0)) {
        wrong.push(`${x}, ${y}: ${keys.join(' ')}`);
      }
    }
  }

  expect(wrong).toEqual([]);
});

test.each([
  [492, 702, 'Left'], [496, 702, 'Up'], [687, 702, 'Right'], [683, 702, 'Up'], [492, 847, 'Left'], [496, 847, 'Down'],
  [687, 847, 'Right'], [683, 847, 'Down'], // Beside the round corners
  [475, 775, 'Left'], [705, 775, 'Right'], [590, 685, 'Up'], [590, 865, 'Down'], // Beside the sides
  [475, 680, 'Up'], [705, 868, 'Down'], // The diagonals go on outward.
] as [number, number, Ti30xKey][])('a finger at %d, %d presses %s', (x, y, expected) => {
  expect(findKeys(x, y)).toEqual([expected]);
});

test('the diagonals of the pad divide its areas', () => {
  const [middleX, middleY] = [pad.x + pad.width / 2, pad.y + pad.height / 2];
  for (const share of [0.1, 0.5, 0.99, 1.1]) {
    const [x, y] = [(share * pad.width) / 2, (share * pad.height) / 2];
    expect(findKeys(middleX - x - 0.1, middleY - y)).toEqual(['Left']);
    expect(findKeys(middleX - x + 0.1, middleY - y)).toEqual(['Up']);
    expect(findKeys(middleX + x + 0.1, middleY + y)).toEqual(['Right']);
    expect(findKeys(middleX + x - 0.1, middleY + y)).toEqual(['Down']);
  }
});
