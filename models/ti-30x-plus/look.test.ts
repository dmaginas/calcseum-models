import { expect, test } from 'vitest';
import { findQuarter, findQuarterArea, isArrow, pad, padRadius } from './arrow-pad';
import { colors, keyColors } from './colors';
import { type Box, caseOutline, center, displayWindow, drawingSize, roundedRect } from './drawing';
import { frontLabels } from './front-labels';
import { type Ti30xKey, ti30xKeys } from './key';
import { findKeyLabel } from './key-labels';
import { keyPlaces } from './key-places';
import type { Label } from './label-part';
import { type Edges, findEdges, isInside, trace } from './test-edges';

/** REQ-26. Compares the drawing with the measurements in ti30x-look.md; each test names its section. */

const findPlace = (key: Ti30xKey) => keyPlaces.find((place) => place.key === key)!;

function expectNear(actual: Edges, [left, right, top, bottom]: readonly number[], tolerance: number): void {
  const expected = { left, right, top, bottom } as Edges;
  for (const side of ['left', 'right', 'top', 'bottom'] as const) {
    expect(Math.abs(actual[side] - expected[side]), `${side}: ${actual[side]} instead of ${expected[side]}`).toBeLessThanOrEqual(tolerance);
  }
}

/** ti30x-look.md, Keys. */
test('the keys are where the measurements say', () => {
  const columns = [102.5, 228.7, 355, 481.3, 607];
  const expected = new Map<Ti30xKey, Box>();
  const add = (y: number, height: number, ...keys: (Ti30xKey | null)[]) => keys.forEach((key, column) => {
    if (key) {
      expected.set(key, { x: columns[column]!, y, width: 93, height });
    }
  });
  add(690, 69, 'Second', 'Mode', 'Delete');
  add(791, 69, 'Logarithm', 'Math', 'Data');
  add(892, 69, 'PowerOfE', 'Exponent', 'Probability', 'Table', 'Clear');
  add(992, 69, 'Pi', 'Sine', 'Cosine', 'Tangent', 'Divide');
  add(1093, 69, 'Power', 'Fraction', 'OpenParenthesis', 'CloseParenthesis', 'Multiply');
  add(1194, 69, 'Square', null, null, null, 'Subtract');
  add(1295, 69, 'Variable', null, null, null, 'Add');
  add(1396, 69, 'Store', null, null, null, 'Toggle');
  add(1496, 69, 'On', null, null, null, 'Enter');
  add(1193, 77, null, 'Digit7', 'Digit8', 'Digit9');
  add(1304.5, 77, null, 'Digit4', 'Digit5', 'Digit6');
  add(1415.5, 77, null, 'Digit1', 'Digit2', 'Digit3');
  add(1526.5, 77, null, 'Digit0', 'DecimalPoint', 'Negative');

  // The quarters of the arrow pad at x 490–689 and y 700–849: the bounds of their triangles.
  expected.set('Left', { x: 490, y: 700, width: 99.5, height: 149 });
  expected.set('Right', { x: 589.5, y: 700, width: 99.5, height: 149 });
  expected.set('Up', { x: 490, y: 700, width: 199, height: 74.5 });
  expected.set('Down', { x: 490, y: 774.5, width: 199, height: 74.5 });

  expect(expected.size).toBe(45);
  expect(keyPlaces.map(({ key }) => key)).toEqual([...ti30xKeys]);
  for (const { key, area } of keyPlaces) {
    expect(area, key).toEqual(expected.get(key));
  }
});

/** ti30x-look.md, Drawing area. */
test('the parts are inside the case without overlap', () => {
  expect(drawingSize).toEqual({ width: 800, height: 1702 });
  expect(displayWindow).toEqual({ x: 103, y: 364.5, width: 594, height: 243.5 });
  const outline = trace(caseOutline);
  expectNear(findEdges([{ d: caseOutline, stroke: 0, isFilled: true }]), [0, 800, 0, 1702], 0.1);

  const places = [...keyPlaces.filter(({ key }) => !isArrow(key)).map(({ area }) => area), pad, displayWindow];
  expect(places.length).toBe(43);
  places.forEach(({ x, y, width, height }, i) => {
    for (const corner of [[x, y], [x + width, y], [x, y + height], [x + width, y + height]] as const) {
      expect(isInside(outline, corner)).toBe(true);
    }

    for (const other of places.slice(i + 1)) {
      const isApart = x + width <= other.x || other.x + other.width <= x || y + height <= other.y || other.y + other.height <= y;
      expect(isApart).toBe(true);
    }
  });
});

/** ti30x-look.md, Colours. */
test('each key has its colour', () => {
  const keysOf = (color: string) => keyPlaces.filter((place) => place.color === color && !isArrow(place.key)).map(({ key }) => key);
  expect(keysOf('Grey')).toEqual(['Divide', 'Multiply', 'Subtract', 'Add', 'Toggle', 'Enter']);
  expect(keysOf('Light')).toEqual(['Second']);
  expect(keysOf('White').length).toBe(12);
  expect(keyColors).toEqual({
    Dark: { cap: '#262836', edge: '#797980' }, Light: { cap: '#619FCD', edge: '#A7D6F4' },
    Grey: { cap: '#606A72', edge: null }, White: { cap: '#D3D6D6', edge: '#F0F2F1' },
  });
});

/** ti30x-look.md, Keys: the outer corner of the block of white keys is rounder than the others. */
test('the block of white keys has round corners', () => {
  const white = keyPlaces.filter(({ color }) => color === 'White');
  const round = new Map<Ti30xKey, number>([['Digit7', 0], ['Digit9', 1], ['Negative', 2], ['Digit0', 3]]);
  for (const { key, radii } of white) {
    expect(radii, key).toEqual([0, 1, 2, 3].map((corner) => (round.get(key) === corner ? 20 : 8)));
  }

  for (const { key, radii, color } of keyPlaces.filter((place) => place.color !== 'White' && !isArrow(place.key))) {
    expect(radii, `${key} ${color}`).toBe(9);
  }
});

/** ti30x-look.md, Front. The values are those of photo B; the last one is our own. */
test.each([
  ['TI-30X', 0, 243, 436, 251, 298.5], ['Plus', 1, 455, 555, 249, 299], ['MathPrint', 2, 329, 474, 317, 343],
  ['Calcseum', 3, 337, 463, 1628, 1650],
])('the front label %s is at its place', (_, index, ...expected) => {
  const names = frontLabels[0]!;
  expect(names.color).toBe('#FFFFFF');
  expect(names.parts.length).toBe(4); // Nothing else stands there, so neither the logo nor the name of the manufacturer.
  expectNear(findEdges([names.parts[index]!]), expected, 2);
});

const white = '#FFFFFF';
const onWhiteKey = '#171928';
const triangle = '#8D969B';

/**
 * ti30x-look.md, On the keys: the edges of the ink. Where several functions stand in one range, the letters reach its end
 * only as far as their own height goes. The rows 1 to 3 are those of photo B, the others those of photo F.
 */
test.each([
  ['Second', '#32313C', 124, 172, 713, 737], ['Mode', white, 239, 313, 712, 736], ['Delete', white, 361, 440, 712, 736],
  ['Logarithm', white, 116, 183, 812, 842], ['Math', white, 242, 307, 812, 836], ['Data', white, 373, 428, 812, 836],
  ['Up', triangle, 580, 600, 714.5, 727.5], ['Down', triangle, 580, 600, 821.5, 834.5],
  ['Left', triangle, 504.5, 517.5, 765, 785], ['Right', triangle, 662.5, 675.5, 765, 785],
  ['PowerOfE', white, 111, 189, 903, 934], ['Exponent', white, 260, 291, 911, 936],
  ['Probability', white, 370, 426, 898, 947], ['Table', white, 494, 558, 911, 936], ['Clear', white, 621, 682, 911, 936],
  ['Pi', white, 125, 169, 1002, 1044], ['Sine', white, 252, 304, 1000, 1049], ['Cosine', white, 379, 437, 1000, 1049],
  ['Tangent', white, 503, 560, 1000, 1049], ['Divide', white, 635, 668, 1010, 1043],
  ['Power', white, 128, 169, 1104, 1137], ['Fraction', white, 263, 285, 1104, 1146],
  ['OpenParenthesis', white, 398, 403, 1110, 1140], ['CloseParenthesis', white, 522, 530, 1110, 1140],
  ['Multiply', white, 635, 668, 1113, 1142], ['Square', white, 128, 169, 1203, 1237],
  ['Subtract', white, 635, 668, 1226.5, 1230.5], ['Variable', white, 109, 189, 1305, 1347],
  ['Add', white, 635, 668, 1313, 1346], ['Store', white, 117, 183, 1418, 1438], ['Toggle', white, 615, 687, 1418, 1438],
  ['On', white, 134, 167, 1517, 1540], ['Enter', white, 618, 684, 1517, 1540],
  ['Digit7', onWhiteKey, 262, 288, 1210.5, 1252.5], ['Digit8', onWhiteKey, 388.5, 414.5, 1210.5, 1252.5],
  ['Digit9', onWhiteKey, 515, 541, 1210.5, 1252.5], ['Digit4', onWhiteKey, 262, 288, 1322, 1364],
  ['Digit5', onWhiteKey, 388.5, 414.5, 1322, 1364], ['Digit6', onWhiteKey, 515, 541, 1322, 1364],
  ['Digit1', onWhiteKey, 268, 282, 1433, 1475], // The 1 is narrower.
  ['Digit2', onWhiteKey, 388.5, 414.5, 1433, 1475], ['Digit3', onWhiteKey, 515, 541, 1433, 1475],
  ['Digit0', onWhiteKey, 262, 288, 1544, 1586], ['DecimalPoint', onWhiteKey, 395.5, 406.5, 1572.5, 1583.5],
  ['Negative', onWhiteKey, 502, 550, 1550, 1581],
] as [Ti30xKey, string, number, number, number, number][])('the label on %s is at its place', (key, color, ...expected) => {
  const label = findKeyLabel(findPlace(key));
  expect(label.color).toBe(color);
  expectNear(findEdges(label.parts), expected, expected[2] < 960 ? 2 : 3);
});

/** ti30x-look.md, Above the keys: light blue and centred, in the range of its row. Only photo F gives the rows from 4 on. */
test('the second labels are at their places', () => {
  // The half circles of the contrast keys have their triangle beside them, and stat-reg/distr has its own edges.
  const ranges = new Map<Ti30xKey, [number, number]>([['Data', [335, 467]], ['Subtract', [621, 660]], ['Add', [638, 680]]]);
  const rows: [top: number, bottom: number, keys: Ti30xKey[]][] = [
    [665, 684, ['Mode', 'Delete']],
    [766, 786, ['Data']],
    [865, 884, ['Probability', 'Table']],
    [964, 984, ['Pi', 'Divide']],
    [1066, 1087, ['Power', 'Fraction', 'OpenParenthesis', 'CloseParenthesis', 'Multiply']],
    [1167, 1188, ['Square', 'Digit7', 'Digit8', 'Digit9', 'Subtract']],
    [1267, 1287, ['Variable', 'Add']],
    [1280, 1295, ['Digit4', 'Digit5', 'Digit6']],
    [1368, 1386, ['Store', 'Toggle']],
    [1390, 1405, ['Digit1', 'Digit2', 'Digit3']],
    [1468, 1486, ['On']],
    [1501, 1516, ['Digit0', 'DecimalPoint', 'Negative']],
  ];
  const keys = keyPlaces.filter(({ second }) => second !== '').map(({ key }) => key);
  expect(rows.flatMap(([, , found]) => found).sort()).toEqual([...keys].sort());
  const labels = new Map<Ti30xKey, Label>(keys.map((key, i) => [key, frontLabels[i + 1]!]));
  expect(frontLabels.length).toBe(keys.length + 1);

  for (const [top, bottom, found] of rows) {
    const tolerance = top < 900 ? 2 : 3;
    const all = found.map((key) => {
      const label = labels.get(key)!;
      expect(label.color).toBe('#91BBDC');
      const edges = findEdges(label.parts);
      const middle = center(findPlace(key).area).x;
      const half = (edges.right - edges.left) / 2;
      const [left, right] = ranges.get(key) ?? [middle - half, middle + half];
      expectNear(edges, [left, right, edges.top, edges.bottom], tolerance);
      expect(edges.top, key).toBeGreaterThanOrEqual(top - tolerance);
      expect(edges.bottom, key).toBeLessThanOrEqual(bottom + tolerance);
      return edges;
    });
    expect(Math.abs(top - Math.min(...all.map((edges) => edges.top))), `${top}`).toBeLessThanOrEqual(tolerance);
    expect(Math.abs(bottom - Math.max(...all.map((edges) => edges.bottom))), `${bottom}`).toBeLessThanOrEqual(tolerance);
  }
});

/** ti30x-look.md, Keys: only the shape of a key takes a click. */
test.each([
  [492, 702, null], [687, 702, null], [492, 847, null], [687, 847, null], // Beside the round corners of the pad
  [103.5, 691, null], // Beside the round corner of 2nd
  [231, 1195.5, null], // Beside the rounder corner of 7
  [211, 725, null], // Between two keys
  [400, 480, null], // Display
  [276, 675, null], // The label quit
  [95, 1530, null], // Guard
  [400, 60, null], [4, 900, null], // Case
  [590, 703, 'Up'], [515, 705, 'Up'], [590, 770, 'Up'], [590, 846, 'Down'], [664, 844, 'Down'], [493, 775, 'Left'],
  [495, 717, 'Left'], [580, 775, 'Left'], [686, 775, 'Right'], [684, 832, 'Right'], [104, 725, 'Second'], [276, 1600, 'Digit0'],
] as [number, number, Ti30xKey | null][])('the shape at %d, %d is %s', (x, y, expected) => {
  const found = keyPlaces.filter(({ key, area, radii }) =>
    isInside(trace(isArrow(key) ? findQuarter(key) : roundedRect(area, radii)), [x, y]));
  expect(found.map(({ key }) => key)).toEqual(expected ? [expected] : []);
});

/** ti30x-look.md, Keys: the quarters are the whole pad. */
test('each point of the pad belongs to one quarter', () => {
  const whole = trace(roundedRect(pad, padRadius));
  const quarters = (['Left', 'Right', 'Up', 'Down'] as const).map((key) => ({ outline: trace(findQuarter(key)), area: findQuarterArea(key) }));
  for (let x = 488.13; x < 692; x += 1.5) {
    for (let y = 698.17; y < 852; y += 1.5) {
      const count = quarters.filter(({ outline }) => isInside(outline, [x, y])).length;
      expect(count, `${x}, ${y}`).toBe(isInside(whole, [x, y]) ? 1 : 0);
    }
  }
});

/** For screen readers, and for the tests in the browser. */
test('each key has its own name', () => {
  expect(new Set(keyPlaces.map(({ name }) => name)).size).toBe(45);
});

/** ti30x-look.md, Colours. */
test('the other parts have their colours', () => {
  expect(colors).toEqual({
    edgeTop: '#FAFAFA', edge: '#D9DBDA', front: '#252734', seam: '#171923', solarCell: '#20090A', solarLine: '#3B2D2C',
    pane: '#AAAFA7', paneShadow: '#565952', dots: '#0A0C0B', gap: '#0F0F11', pad: '#636D74', triangle: '#8D969B',
    label: '#FFFFFF', labelOnWhiteKey: '#171928', labelOfSecond: '#32313C', labelAboveKey: '#91BBDC',
  });
});
