import { expect, type Locator, type Page, test } from '@playwright/test';
import { PNG } from 'pngjs';
import { modelsPort } from '../../tests/ports.ts';
import { type Hp48gxKey, hp48gxKeys } from './key';
import { Hp48gxAnnunciators } from './picture';
import { drawing, findCode, findKey, locate, model, open, recordKeys } from './page';

/**
 * The size of the drawing in windows, and the drawing itself compared with the measurements in hp48gx-look.md. The
 * checks and their numbers are those of LookTests.cs and DisplayTests.cs of the desktop plugin.
 */

const drawingWidth = 808;
const drawingHeight = 1797;

const purple = '#C0B3DD';
const turquoise = '#8FD5D7';
const white = '#D8CEC2';
const keyWhite = '#DDD6CD';
const cap = '#3A3A3E';
const ink = '#4A4D72';

const display = { x: 87, y: 175, width: 638, height: 357 };
const pixelSize = 4.636;
const picture = { x: 100, y: 216, width: 131 * pixelSize, height: 64 * pixelSize };

/** The edges of a box in units of the drawing. */
async function readEdges(page: Page, element: Locator): Promise<Edges> {
  const box = (await element.boundingBox())!;
  const area = (await drawing(page).boundingBox())!;
  const scale = drawingWidth / area.width;
  return {
    left: (box.x - area.x) * scale, top: (box.y - area.y) * scale,
    right: (box.x + box.width - area.x) * scale, bottom: (box.y + box.height - area.y) * scale,
  };
}

/** REQ-08, REQ-15 */
for (const [width, height] of [[360, 640], [1024, 600], [1920, 1080]] as const) {
  test(`the calculator fits into ${width} × ${height}, and so does the notice`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);

    const calculator = (await drawing(page).boundingBox())!;
    expect(calculator.x).toBeGreaterThanOrEqual(0);
    expect(calculator.y).toBeGreaterThanOrEqual(0);
    expect(calculator.x + calculator.width).toBeLessThanOrEqual(width);
    expect(calculator.y + calculator.height).toBeLessThanOrEqual(height);
    expect(calculator.width / calculator.height).toBeCloseTo(drawingWidth / drawingHeight, 2);
    expect(calculator.height).toBeLessThanOrEqual(775.1);
    expect(calculator.height).toBeGreaterThan(Math.min(height, 900) * 0.6);

    for (const frame of page.frames()) {
      const isScrollable = await frame.evaluate(() => {
        const { scrollWidth, scrollHeight, clientWidth, clientHeight } = document.documentElement;
        return scrollWidth > clientWidth || scrollHeight > clientHeight;
      });
      expect(isScrollable, frame.url()).toBe(false);
    }

    // Around the case, the showcase is visible.
    for (const part of ['html', 'body']) {
      await expect(model(page).locator(part)).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    }

    // DisplayTests.cs: both lines of the notice fit into the display, 20 from its edges; their size is our own choice.
    const upper = await readEdges(page, model(page).getByRole('img', { name: 'ROM FILE MISSING' }));
    const lower = await readEdges(page, model(page).getByRole('img', { name: 'Choose it in the menu' }));
    for (const line of [upper, lower]) {
      expect(line.left).toBeGreaterThanOrEqual(display.x + 20);
      expect(line.top).toBeGreaterThanOrEqual(display.y + 20);
      expect(line.right).toBeLessThanOrEqual(display.x + display.width - 20);
      expect(line.bottom).toBeLessThanOrEqual(display.y + display.height - 20);
    }

    expect(upper.right - upper.left).toBeGreaterThan(300);
    expect(lower.right - lower.left).toBeGreaterThan(200);
    expect(lower.top - upper.bottom).toBeGreaterThan(5);
  });
}

/** REQ-15: each key goes down with the mouse and up again. */
test('each key takes a click', async ({ page }) => {
  await open(page);
  await expect(model(page).locator('[data-key]')).toHaveCount(49);
  for (const key of hp48gxKeys) {
    await findKey(page, key).hover();
    await page.mouse.down();
    await expect(model(page).locator('[data-down=true]')).toHaveAttribute('data-key', key);
    await page.mouse.up();
    await expect(model(page).locator('[data-down=true]')).toHaveCount(0);
  }
});

/** REQ-15, as on the HP-35: a finger presses the nearest key, also in a gap; the mouse needs the key itself. */
test.describe('on a phone', () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 640 } });

  /** The rows of openings: the upper edge, the height, and the left edge and width of each key. */
  const rows: { y: number; height: number; keys: [Hp48gxKey, number, number][] }[] = [];
  {
    const narrow = [72, 189, 306.5, 424, 541, 658.5];
    const wide = [72, 205.5, 348, 490.5, 632.5];
    const tops = [690, 806.5, 923, 1036, 1151.5, 1266.5, 1382, 1496.5, 1612];
    let index = 0;
    for (const [row, y] of tops.entries()) {
      const places = row === 4 ? [72, ...narrow.slice(2)] : row < 5 ? narrow : wide;
      const keys = places.map((x, column): [Hp48gxKey, number, number] => {
        const width = row === 4 && column === 0 ? 204 : row >= 5 && column > 0 ? 111 : 86;
        return [hp48gxKeys[index++]!, x, width];
      });
      rows.push({ y, height: row === 0 ? 58 : 67, keys });
    }
  }

  /** The middle of the gap on each side of each key; at the outer edges as far as inside. */
  function findGapPlaces(): { key: Hp48gxKey; x: number; y: number; center: [number, number] }[] {
    return rows.flatMap(({ y, height, keys }, i) => {
      const above = rows[i - 1];
      const below = rows[i + 1];
      const halfAbove = above && (y - above.y - above.height) / 2;
      const halfBelow = below && (below.y - y - height) / 2;
      const gaps = keys.slice(1).map(([, x], j) => x - keys[j]![1] - keys[j]![2]);
      return keys.flatMap(([key, x, width], j) => {
        const center: [number, number] = [x + width / 2, y + height / 2];
        const left = x - (gaps[j - 1] ?? gaps[j]!) / 2;
        const right = x + width + (gaps[j] ?? gaps[j - 1]!) / 2;
        const top = y - (halfAbove ?? halfBelow!);
        const bottom = y + height + (halfBelow ?? halfAbove!);
        return [
          { key, x: left, y: center[1], center }, { key, x: right, y: center[1], center },
          { key, x: center[0], y: top, center }, { key, x: center[0], y: bottom, center },
        ];
      });
    });
  }

  test('a touch in the gap presses the nearer key, a click there does nothing', async ({ page }) => {
    await open(page);
    const readKeys = await recordKeys(page);
    const places = findGapPlaces();
    expect(places).toHaveLength(4 * 49);
    for (const { key, x, y, center } of places) {
      // A whole pixel at least one before the middle, because Firefox cuts the places of touches and moves the drawing
      // by less than a pixel.
      const middle = await locate(page, x, y);
      const toward = await locate(page, ...center);
      const step = (from: number, to: number) => (to > from ? Math.ceil(from + 1) : Math.floor(from - 1));
      const place = {
        x: x === center[0] ? middle.x : step(middle.x, toward.x),
        y: y === center[1] ? middle.y : step(middle.y, toward.y),
      };
      await page.mouse.click(place.x, place.y);
      expect(await readKeys(), `click at ${x}, ${y}`).toEqual([]);
      await page.touchscreen.tap(place.x, place.y);
      expect(await readKeys(), `touch at ${x}, ${y}`).toEqual([key]);
    }
  });
});

test.describe('drawing', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'The pixels are compared only in Chromium');

  // The calculator is then 1797 pixels high, so that a pixel is a unit of the drawing.
  test.use({ viewport: { width: 878, height: 1925 } });

  const area = { x: 35, y: 52, width: drawingWidth, height: drawingHeight };

  /** The frame of Calcseum rounds its width to 1/64 of a pixel. */
  function expectArea(box: { x: number; y: number; width: number; height: number } | null): void {
    for (const side of ['x', 'y', 'width', 'height'] as const) {
      expect(Math.abs(box![side] - area[side]), side).toBeLessThan(0.05);
    }
  }

  const enlarge = (page: Page) => page.addStyleTag({ content: 'main { --start-height: 1797px !important; }' });

  async function openAtDrawingSize(page: Page): Promise<Pixels> {
    await open(page);
    await enlarge(page);
    expectArea(await drawing(page).boundingBox());
    return Pixels.of(page, area);
  }

  /** LookTests.cs: the openings, in the order of the table in hp48gx-behaviour.md, section 1. */
  test('the keys are where the measurements say', async ({ page }) => {
    await openAtDrawingSize(page);
    const narrow = [72, 189, 306.5, 424, 541, 658.5];
    const expected = [
      ...narrow.map((x) => [x, 690, 86, 58]),
      ...[806.5, 923, 1036].flatMap((y) => narrow.map((x) => [x, y, 86, 67])),
      [72, 1151.5, 204, 67], ...narrow.slice(2).map((x) => [x, 1151.5, 86, 67]),
      ...[1266.5, 1382, 1496.5, 1612].flatMap((y) => [[72, y, 86, 67], ...[205.5, 348, 490.5, 632.5].map((x) => [x, y, 111, 67])]),
    ];
    expect(expected).toHaveLength(49);
    for (const [i, key] of hp48gxKeys.entries()) {
      const box = await findKey(page, key).locator('[data-part=opening]').evaluate((element) => {
        const { x, y, width, height } = (element as SVGRectElement).getBBox();
        return [x, y, width, height];
      });
      expect(box, key).toEqual(expected[i]);
    }

    // The display, and nothing overlaps.
    const glass = await readBox(model(page).locator('.display'), area);
    for (const [side, value] of Object.entries(display)) {
      expect(Math.abs(glass[side as keyof typeof glass] - value), side).toBeLessThan(0.05);
    }
  });

  /** LookTests.cs, PartHasItsColour: hp48gx-look.md, Drawing area, Keys, and Colours, at a free spot of each part. */
  test('each part has its colour', async ({ page }) => {
    const pixels = await openAtDrawingSize(page);
    const parts: [x: number, y: number, color: string, tolerance?: number][] = [
      [20, 900, '#4C4E51'], [790, 900, '#4C4E51'], [400, 10, '#4C4E51'], [400, 1760, '#4C4E51'], // Case
      [304, 27, '#3B3D42'], // Notch at the top
      [42, 900, '#393636'], [776, 900, '#393636'], [400, 1731, '#6A6866'], // Groove around the front
      [47, 300, '#707978'], [769, 300, '#707978'], [400, 39, '#707978'], [400, 640, '#707978'], // Light upper part
      [400, 645, '#545B5D'], [400, 660, '#707978'], [400, 762, '#707978'], [300, 767, '#4C5354'], // Steps
      [47, 900, '#4F5555'], [400, 1722, '#4F5555'], // Dark lower part
      [400, 168, '#42484B'], [400, 548, '#B1A493'], [66, 560, '#707978'], // Recess
      [195, 1300, '#6D7474'], [195, 1235, '#6D7474', 14], [400, 1338, '#6D7474'], [613, 1400, '#6D7474'], // Light fields
      [400, 1571, '#6D7474'], [100, 1480, '#717877'], [62, 1530, '#717877'],
      [333, 1300, '#4F5555'], [475, 1300, '#4F5555'], [400, 1344, '#4F5555'], [400, 1462, '#4F5555'], // Between them
      [188, 1530, '#4F5555'], [400, 1228, '#4F5555'], [400, 1578, '#4F5555'],
      [192, 1233, '#4F5555', 14], [59, 1465, '#4F5555', 14], // Only the outer corners are round.
      [192, 1572, '#6D7474'], [328, 1234, '#6D7474'],
    ];
    for (const [x, y, color, tolerance = 3] of parts) {
      expectColor(`${x}, ${y}`, color, pixels.at(x, y), tolerance);
    }
  });

  /** LookTests.cs, EachKeyHasItsParts: the opening, the notch, the cap, and the light line at its upper edge. */
  test('each key has its parts', async ({ page }) => {
    const pixels = await openAtDrawingSize(page);
    for (const key of hp48gxKeys) {
      const box = await readBox(findKey(page, key).locator('[data-part=opening]'), area);
      const [middle, centerY, bottom] = [box.x + box.width / 2, box.y + box.height / 2, box.y + box.height];
      expectColor(`${key} opening`, '#2C2926', pixels.at(box.x + 3.5, centerY));
      expectColor(`${key} notch`, '#5C5D5C', pixels.at(middle, box.y + 4));
      expectColor(`${key} beside the notch`, '#2C2926', pixels.at(middle - 12, box.y + 4));
      expectColor(`${key} edge`, '#C5BEB0', pixels.at(middle, box.y + 11.7), 6);
      expectColor(`${key} cap`, cap, pixels.at(box.x + 10, centerY));
      expectColor(`${key} cap at the bottom`, cap, pixels.at(middle, bottom - 5));
    }
  });

  /** LookTests.cs, MenuKeyHasALightField: a light field in the middle of the cap of each menu key. */
  test('each menu key has a light field', async ({ page }) => {
    const pixels = await openAtDrawingSize(page);
    for (const key of ['A', 'B', 'C', 'D', 'E', 'F'] as const) {
      const box = await readBox(findKey(page, key).locator('[data-part=opening]'), area);
      const capBox = { x: box.x + 7, y: box.y + 10, width: box.width - 10, height: box.height - 13 };
      const left = capBox.x + capBox.width / 2 - 30;
      const top = capBox.y + capBox.height / 2 - 15;
      const expected = { left, top, right: left + 60, bottom: top + 30 };

      // Above it, the light line of the cap is near.
      const actual = pixels.findLabel({ ...expected, left: left - 3, right: left + 63, bottom: top + 33 }, '#E9E1D6', cap);
      expectNear(key, actual, expected, 1.1);
      expectColor(`${key} above`, cap, pixels.at(left + 30, top - 2));
    }
  });

  /**
   * LookTests.cs, LabelIsAtItsPlace: hp48gx-look.md, Front and Beside the keys, with the colours: the edges, the top, and
   * the baseline. The capitals above the keys are 18 high and the letters for α 17.5.
   */
  test('the labels of the front are at their places', async ({ page }) => {
    const pixels = await openAtDrawingSize(page);
    const labels: [name: string, color: string, left: number, right: number, top: number, baseline: number, hasTail?: boolean][] = [
      ['Calcseum', '#E6EAEB', 87, 279, 66, 97], ['48GX', '#E6EAEB', 301, 380, 69.5, 97.5],
      ['128K RAM', '#E2D7CB', 635, 733, 124, 141.5],
      ['A', white, 165.5, 177.5, 732, 749.5], ['B', white, 283.5, 294, 732, 749.5], ['C', white, 401.5, 412, 732, 749.5],
      ['D', white, 519, 530, 732, 749.5], ['E', white, 636, 645, 732, 749.5], ['F', white, 752.5, 762, 732, 749.5],
      ['G', white, 164.5, 175.5, 857, 874.5], ['H', white, 283, 294, 857, 874.5], ['I', white, 402, 405, 857, 874.5],
      ['J', white, 517.5, 526, 857, 874.5], ['K', white, 634, 644.5, 857, 874.5], ['L', white, 750.5, 760, 857, 874.5],
      ['M', white, 164, 179, 972, 989.5], ['N', white, 283, 294, 972, 989.5], ['O', white, 400.5, 412, 972, 989.5],
      ['P', white, 518, 528.5, 972, 989.5], ['Q', white, 634, 646, 972, 989.5, true], ['R', white, 750.5, 762, 972, 989.5],
      ['S', white, 165, 175.5, 1087, 1104.5], ['T', white, 282.5, 293, 1087, 1104.5], ['U', white, 400.5, 411.5, 1087, 1104.5],
      ['V', white, 518, 529, 1087, 1104.5], ['W', white, 634.5, 652, 1087, 1104.5], ['X', white, 751.5, 762.5, 1087, 1104.5],
      ['Y', white, 401, 412, 1203, 1220.5], ['Z', white, 518, 528, 1203, 1220.5], ['CANCEL', white, 78, 155, 1683, 1701.5],
      ['RAD', purple, 59.5, 98.5, 778.5, 796.5], ['PREV', purple, 646.5, 696, 778.5, 796.5],
      ['POLAR', turquoise, 110, 174, 778.5, 796.5], ['CHARS', turquoise, 201.5, 267.5, 778.5, 796.5],
      ['MODES', turquoise, 317, 387, 778.5, 796.5], ['MEMORY', turquoise, 426.5, 513, 778.5, 796.5],
      ['STACK', turquoise, 556, 617, 778.5, 796.5], ['MENU', turquoise, 707, 760, 778.5, 796.5],
      ['UP', purple, 70.5, 94.5, 894, 912], ['DEF', purple, 192.5, 229, 894, 912], ['→NUM', purple, 289.5, 347.5, 894, 912],
      ['PICTURE', purple, 428, 512, 894, 912], ['VIEW', purple, 563.5, 610.5, 894, 912], ['SWAP', purple, 676.5, 730.5, 894, 912],
      ['HOME', turquoise, 107, 163.5, 894, 912], ['RCL', turquoise, 239.5, 277.5, 894, 912],
      ['UNDO', turquoise, 358, 413.5, 894, 912],
      ['ASIN', purple, 80, 124.5, 1008.5, 1026.5], ['ACOS', purple, 196, 248, 1008.5, 1026.5],
      ['ATAN', purple, 313.5, 362.5, 1008.5, 1026.5], ['x²', purple, 426.5, 454.5, 998, 1026.5],
      ['10ˣ', purple, 542, 580.5, 998, 1026.5], ['eˣ', purple, 674, 702, 998, 1026.5],
      ['∂', turquoise, 143, 153.5, 1007, 1026.5], ['∫', turquoise, 259.5, 273, 1006, 1026.5],
      ['Σ', turquoise, 374.5, 391, 1008.5, 1026.5], ['ˣ√y', turquoise, 468, 512, 998, 1026.5, true],
      ['LOG', turquoise, 591.5, 628.5, 1008.5, 1026.5], ['LN', turquoise, 712, 735, 1008.5, 1026.5],
      ['EQUATION', purple, 82, 181.5, 1124, 1142, true], ['EDIT', purple, 304.5, 347, 1124, 1142],
      ['PURG', purple, 418.5, 472, 1124, 1142], ['CLEAR', purple, 555, 620, 1124, 1142], ['DROP', purple, 678.5, 730, 1124, 1142],
      ['MATRIX', turquoise, 197.5, 271, 1124, 1142], ['CMD', turquoise, 356.5, 400.5, 1124, 1142],
      ['ARG', turquoise, 480.5, 520.5, 1124, 1142],
      ['USER', purple, 61, 110, 1239.5, 1257.5], ['(', purple, 654, 661.5, 1235, 1258], [')', purple, 689.5, 697.5, 1235, 1258],
      ['ENTRY', turquoise, 122, 185.5, 1239.5, 1257.5], ['SOLVE', turquoise, 232.5, 293, 1239.5, 1257.5],
      ['PLOT', turquoise, 381.5, 431, 1239.5, 1257.5], ['SYMBOLIC', turquoise, 497, 599, 1239.5, 1257.5],
      ['#', turquoise, 712, 728.5, 1237.5, 1258.5],
      ['[', purple, 651.5, 660.5, 1349, 1373.5], [']', purple, 674, 683, 1349, 1373.5],
      ['TIME', turquoise, 239, 286, 1355, 1373], ['STAT', turquoise, 381.5, 430, 1355, 1373],
      ['UNITS', turquoise, 520, 576.5, 1355, 1373], ['_', turquoise, 702.5, 728.5, 1369.5, 1373.5],
      ['«', purple, 637.5, 662, 1473, 1486], ['»', purple, 671.5, 696, 1473, 1486],
      ['I/O', turquoise, 248.5, 277.5, 1470, 1488], ['LIBRARY', turquoise, 365, 447, 1470, 1488],
      ['EQ', turquoise, 515.5, 540, 1470, 1488, true], ['LIB', turquoise, 552, 581, 1470, 1488],
      ['" before', turquoise, 709, 720, 1468.5, 1479], ['" after', turquoise, 730, 740.5, 1468.5, 1479],
      ['CONT', purple, 66.5, 121, 1585, 1603], ['=', purple, 232.5, 249.5, 1590, 1601], [',', purple, 375.5, 382, 1591.5, 1603.5],
      ['π', purple, 517.5, 537.5, 1585, 1602], ['{', purple, 646.5, 657.5, 1579, 1603], ['}', purple, 679, 690.5, 1579, 1603],
      ['OFF', turquoise, 131.5, 168, 1585, 1603], ['→', turquoise, 264, 308, 1587.5, 1603.5],
      ['↵', turquoise, 404.5, 448, 1584.5, 1603], ['∠', turquoise, 556, 583, 1582.5, 1603],
      [': before', turquoise, 705, 709.5, 1588, 1600.5], [': after', turquoise, 728, 732.5, 1588, 1600.5],
    ];
    const failures: string[] = [];
    for (const [name, color, left, right, top, baseline, hasTail = false] of labels) {
      const search = { left: left - 3, top: top - 3, right: right + 3, bottom: baseline + (hasTail ? 5 : 3) };
      const actual = pixels.findLabel(search, color, toHex(pixels.at(search.left, search.top)));
      const isNear = Math.abs(left - actual.left) <= 2 && Math.abs(right - actual.right) <= 2 && Math.abs(top - actual.top) <= 2
        && (hasTail ? actual.bottom > baseline + 1 : Math.abs(baseline - actual.bottom) <= 2);
      if (!isNear) {
        failures.push(`${name}: ${JSON.stringify(actual)}`);
      }
    }

    expect(failures).toEqual([]);
  });

  /** LookTests.cs, KeyLabelIsAtItsPlace: hp48gx-look.md, On the keys: the edges, the top, and the baseline or the end. */
  test('the labels on the keys are at their places', async ({ page }) => {
    const pixels = await openAtDrawingSize(page);
    const labels: [key: Hp48gxKey, left: number, right: number, top: number, bottom: number][] = [
      ['Mth', 88, 144.5, 829, 851], ['Prg', 210, 260, 829, 851], ['Cst', 328, 381, 829, 851], ['Var', 446.5, 498.5, 829, 851],
      ['Up', 575.5, 604.5, 823.5, 855], ['Nxt', 684, 737, 829, 851],
      ['Tick', 114, 118.5, 946, 959.5], ['Sto', 210, 260, 945, 967], ['Eval', 325.5, 383.5, 945, 967],
      ['Left', 455.5, 487.5, 942.5, 970.5], ['Down', 578, 606.5, 941, 973], ['Right', 693.5, 726.5, 941.5, 969.5],
      ['Sin', 94, 137, 1060, 1082], ['Cos', 208, 262.5, 1060, 1082], ['Tan', 328.5, 377.5, 1060, 1082],
      ['SquareRoot', 451.5, 492.5, 1059, 1082.5], ['Power', 572, 612, 1054.5, 1085], ['Reciprocal', 689, 730, 1055, 1086.5],
      ['Enter', 116, 235.5, 1174.5, 1199.5], ['ChangeSign', 328.5, 379, 1175, 1200], // The stroke ends below the baseline.
      ['EnterExponent', 448.5, 498.5, 1175, 1197], ['Delete', 569, 616.5, 1175, 1197], ['Backspace', 692.5, 724, 1173, 1198.5],
      ['Alpha', 107, 129, 1291.5, 1312.5], ['Digit7', 253.5, 275.5, 1286.5, 1317.5], ['Digit8', 396.5, 420.5, 1286.5, 1317.5],
      ['Digit9', 541.5, 564, 1286.5, 1317.5], ['Digit4', 250, 277.5, 1401.5, 1432.5], ['Digit5', 396.5, 419.5, 1401.5, 1432.5],
      ['Digit6', 542.5, 565, 1401.5, 1432.5], ['Digit1', 257, 268, 1517, 1547.5], ['Digit2', 397, 420.5, 1517, 1547.5],
      ['Digit3', 541, 564, 1517, 1547.5], ['Digit0', 252, 276, 1632.5, 1663.5], ['Point', 404, 414, 1643, 1653],
      ['Divide', 682.5, 711, 1287, 1316.5], ['Multiply', 682.5, 711, 1404, 1430.5], ['Subtract', 682.5, 711, 1527.5, 1534],
      ['Add', 680.5, 711.5, 1632, 1663.5], ['On', 96.5, 135, 1636.5, 1659.5], ['Space', 526, 579.5, 1636.5, 1659.5],
    ];
    const failures: string[] = [];
    for (const [key, left, right, top, bottom] of labels) {
      const expected = { left, top, right, bottom };
      const actual = pixels.findLabel({ left: left - 3, top: top - 3, right: right + 3, bottom: bottom + 3 }, keyWhite, cap);
      if (!isNear(actual, expected, 2)) {
        failures.push(`${key}: ${JSON.stringify(actual)}`);
      }
    }

    expect(failures).toEqual([]);
  });

  /** LookTests.cs, ShiftKeyHasItsFieldAndItsArrow: a coloured field with a dark arrow whose stem leaves it at the bottom. */
  test('the shift keys have their fields and their arrows', async ({ page }) => {
    const pixels = await openAtDrawingSize(page);
    const keys: [Hp48gxKey, string, number, number, number, number, number, number, number, number][] = [
      ['LeftShift', '#B5ABD4', 88, 146, 1398.5, 1437.5, 94, 142, 1418, 132],
      ['RightShift', '#8EC7C9', 87, 146, 1512, 1552.5, 139, 92, 1532.5, 101],
    ];
    for (const [key, color, left, right, top, bottom, tip, end, middle, stem] of keys) {
      const expected = { left, top, right, bottom };

      // Above it, the light line of the cap is near.
      const field = pixels.findLabel({ left: left - 1, top, right: right + 1, bottom: bottom + 3 }, color, cap);
      expectNear(key, field, expected, 1.5);
      expectColor(`${key} above`, cap, pixels.at(left + 20, top - 1.5));
      expectColor(`${key} tip`, cap, pixels.at(tip + Math.sign(end - tip) * 5, middle));
      expectColor(`${key} end`, color, pixels.at(end, middle));
      expectColor(`${key} stem`, cap, pixels.at(stem, bottom - 1.5));
      expectColor(`${key} above the stem`, color, pixels.at(stem, top + 4));
    }
  });

  /** REQ-15, LookTests.cs, FrontHasOnlyItsThreeNames: nothing at the logo, the manufacturer, and the small picture. */
  test('the front has only its three names', async ({ page }) => {
    const pixels = await openAtDrawingSize(page);
    const names = [[85, 64, 196, 35], [299, 67, 83, 33], [633, 122, 102, 22]] as const;
    const others: string[] = [];
    for (let y = 50; y < 148; y++) {
      for (let x = 60; x < 760; x++) {
        const isName = names.some(([left, top, width, height]) => x >= left && x < left + width && y >= top && y < top + height);
        if (!isName && !isColor('#707978', pixels.at(x, y), 3)) {
          others.push(`${x}, ${y}`);
        }
      }
    }

    expect(others).toEqual([]);
  });

  /** hp48gx-look.md, Drawing area: the case fills the area, but not its round corners. */
  test('the corners of the case are round', async ({ page }) => {
    await openAtDrawingSize(page);
    const findPart = (x: number, y: number) =>
      findCode(page).evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName, [x, y] as const);
    for (const [x, y] of [[1, 1], [806, 1], [1, 1795], [806, 1795]] as const) {
      expect(await findPart(x, y), `${x}, ${y}`).toBe('svg');
    }

    for (const [x, y] of [[404, 1], [1, 900], [806, 900], [404, 1790], [20, 30], [790, 1700]] as const) {
      expect(await findPart(x, y), `${x}, ${y}`).toBe('path');
    }
  });

  /** LookTests.cs, OnlyTheShapeOfAKeyTakesAPress: own choice, only the shape of a key takes the mouse. */
  test('only the shape of a key takes the mouse', async ({ page }) => {
    await openAtDrawingSize(page);
    const readKeys = await recordKeys(page);
    const places: [x: number, y: number, key?: Hp48gxKey][] = [
      [73, 1153], [275, 1153], [73, 1217], [275, 1217], // Beside the round corners of ENTER, inside its box
      [73, 691], // Beside a corner of A
      [173, 850], [260, 1248], [400, 350], [20, 900], // Between two keys, on a label, on the display, and on the case
      [80, 1160, 'Enter'], [268, 1210, 'Enter'], [74, 1185, 'Enter'], [80, 698, 'A'], // The opening belongs to the key.
    ];
    for (const [x, y, key] of places) {
      await page.mouse.click(area.x + x + 0.5, area.y + y + 0.5);
      expect(await readKeys(), `${x}, ${y}`).toEqual(key ? [key] : []);
    }
  });

  /** LookTests.cs, PressedKeyLooksPressed: own choice, a pressed key moves down by 3 and gets darker. */
  test.describe('a pressed key', () => {
    test.use({ hasTouch: true });

    for (const holder of ['mouse', 'touch', 'computer key'] as const) {
      test(`looks pressed while the ${holder} holds it`, async ({ page }) => {
        const before = await openAtDrawingSize(page);
        const key = findKey(page, 'Subtract');
        const box = await readBox(key.locator('[data-part=opening]'), area);
        const middle = { x: area.x + box.x + box.width / 2, y: area.y + box.y + box.height / 2 };
        const label = { left: 676, top: 1520, right: 718, bottom: 1544 };
        const labelBefore = before.findLabel(label, keyWhite, cap);
        const client = holder === 'touch' ? await page.context().newCDPSession(page) : undefined;
        const hold = async (isHeld: boolean) => {
          if (holder === 'mouse') {
            await page.mouse.move(middle.x, middle.y);
            await (isHeld ? page.mouse.down() : page.mouse.up());
          } else if (holder === 'touch') {
            await client!.send('Input.dispatchTouchEvent', isHeld
              ? { type: 'touchStart', touchPoints: [middle] }
              : { type: 'touchEnd', touchPoints: [] });
          } else {
            await (isHeld ? page.keyboard.down('-') : page.keyboard.up('-'));
          }
        };

        await hold(true);
        await expect(key).toHaveAttribute('data-down', 'true');
        const pressed = await Pixels.of(page, area);
        expect(pressed.at(650, 1540)[1]).toBeLessThan(before.at(650, 1540)[1] - 10); // The cap
        expect(pressed.at(697, 1531)[1]).toBeLessThan(before.at(697, 1531)[1] - 30); // The label
        expectColor('edge', '#2C2926', pressed.at(660, 1507.7)); // The line at the edge of the cap was here.
        const labelPressed = pressed.findLabel(label, '#A6A19A', '#2C2C2F');
        expect(labelPressed).toEqual({ ...labelBefore, top: labelBefore.top + 3, bottom: labelBefore.bottom + 3 });

        await hold(false);
        await expect(key).toHaveAttribute('data-down', 'false');
        const after = await Pixels.of(page, area);
        const changed: string[] = [];
        for (let y = Math.floor(box.y); y < box.y + box.height; y++) {
          for (let x = Math.floor(box.x); x < box.x + box.width; x++) {
            if (!isColor(toHex(before.at(x, y)), after.at(x, y), 4)) { // The edges are drawn anew, with slightly other shades.
              changed.push(`${x}, ${y}`);
            }
          }
        }

        expect(changed).toEqual([]);
      });
    }
  });

  /** The display alone, which shows any picture (test-display). */
  test.describe('display', () => {
    async function openDisplay(page: Page, isLarge = true): Promise<void> {
      const server = `http://127.0.0.1:${modelsPort}`;
      const entry = {
        name: 'Display', year: '1993', url: `${server}/hp-48gx/test-display/`, width: drawingWidth, height: drawingHeight,
        startHeight: 775,
      };
      await page.route('**/models.json', (route) => route.fulfill({ json: { ownServers: [server], models: [entry] } }));
      await page.goto('/'); // The first one by name is shown, because the HP-35 is missing.
      await expect(page.locator('footer strong')).toHaveText('Display');
      await expect(page.locator('iframe')).toBeVisible();
      if (isLarge) {
        await enlarge(page);
        expectArea(await drawing(page).boundingBox());
      }
    }

    /** Sends a picture to the display: dark where `isDark` says so. */
    async function show(page: Page, isDark: (x: number, y: number) => boolean, annunciators = 0): Promise<void> {
      let pixels = '';
      for (let y = 0; y < 64; y++) {
        for (let x = 0; x < 131; x++) {
          pixels += isDark(x, y) ? '1' : '0';
        }
      }

      const text = JSON.stringify({ pixels, annunciators });
      await page.evaluate(
        (key) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })),
        text,
      );
      await expect(drawing(page)).toHaveAttribute('data-content', text);
      await expect(model(page).getByRole('img', { name: 'Display' })).toHaveAttribute('data-pixels', pixels);
    }

    const none = () => false;

    /** DisplayTests.cs, DisplayHasItsColours: the middle has the mean of both ends. */
    test('the display has its colours', async ({ page }) => {
      await openDisplay(page);
      await show(page, (x) => x === 60);
      const pixels = await Pixels.of(page, area);
      expectColor('left', '#798C7B', pixels.at(display.x + 2, 350), 2);
      expectColor('middle', '#77877A', pixels.at(display.x + display.width / 2, 350), 2);
      expectColor('right', '#758275', pixels.at(display.x + display.width - 14, 350), 2);
      expectColor('ink', ink, pixels.at(picture.x + 60.5 * pixelSize, 350), 2);

      // The dark shadow at the top and at the right.
      expect(pixels.at(400, display.y + 1)[1]).toBeLessThan(80);
      expect(pixels.at(display.x + display.width - 2, 350)[1]).toBeLessThan(80);
    });

    /** DisplayTests.cs, EachAnnunciatorStandsAtItsPlace: one sign at its place, and nothing anywhere else. */
    test('each annunciator stands at its place', async ({ page }) => {
      await openDisplay(page);
      await show(page, none);
      const empty = await Pixels.of(page, area);
      const signs: [number, number, number][] = [
        [Hp48gxAnnunciators.LeftShift, 111, 154], [Hp48gxAnnunciators.RightShift, 237, 280],
        [Hp48gxAnnunciators.Alpha, 338, 375], [Hp48gxAnnunciators.Alert, 436, 484],
        [Hp48gxAnnunciators.Busy, 558, 593], [Hp48gxAnnunciators.Transmitting, 655, 710],
      ];
      for (const [sign, left, right] of signs) {
        await show(page, none, sign);
        const bounds = (await Pixels.of(page, area)).findChanges(empty)!;
        expect(bounds.left, `${sign}`).toBeGreaterThanOrEqual(left - 1);
        expect(bounds.left, `${sign}`).toBeLessThanOrEqual(left + 2);
        expect(bounds.right, `${sign}`).toBeGreaterThanOrEqual(right - 2);
        expect(bounds.right, `${sign}`).toBeLessThanOrEqual(right + 1);
        expect(bounds.top, `${sign}`).toBeGreaterThanOrEqual(185);
        expect(bounds.top, `${sign}`).toBeLessThanOrEqual(188);
        expect(bounds.bottom, `${sign}`).toBeGreaterThanOrEqual(206);
        expect(bounds.bottom, `${sign}`).toBeLessThanOrEqual(209);
      }
    });

    /** DisplayTests.cs, PictureHasTheRightProportionsInOtherSizes: as measured, without light lines between the pixels. */
    test('a dark picture is as large as measured', async ({ page }) => {
      await openDisplay(page);
      await show(page, none);
      const empty = await Pixels.of(page, area);
      await show(page, () => true);
      const pixels = await Pixels.of(page, area);
      const bounds = pixels.findChanges(empty)!;
      expect(Math.abs(bounds.right - bounds.left - picture.width)).toBeLessThanOrEqual(2);
      expect(Math.abs(bounds.bottom - bounds.top - picture.height)).toBeLessThanOrEqual(2);
      const lighter: string[] = [];
      for (let y = bounds.top + 1; y < bounds.bottom - 1; y++) {
        for (let x = bounds.left + 1; x < bounds.right - 1; x++) {
          if (toHex(pixels.at(x, y)) !== ink) {
            lighter.push(`${x}, ${y}: ${toHex(pixels.at(x, y))}`);
          }
        }
      }

      expect(lighter.slice(0, 20)).toEqual([]);
    });

    /** The frame, and a pattern where each second pixel is dark (DisplayTests.cs, AssertSharp). */
    const isPattern = (x: number, y: number) => y === 0 || y === 63 || x === 0 || x === 130 || (y > 30 && (x + y) % 2 === 0);

    /**
     * DisplayTests.cs, PixelsAreSharpInTheStartSize: each pixel of the picture covers exactly this many pixels of the
     * screen, all in its colour or in none, less than one pixel beside the measured place.
     */
    async function expectSharp(page: Page, size: number, ratio: number): Promise<void> {
      await show(page, none);
      const empty = await Pixels.of(page);
      await show(page, isPattern);
      const pixels = await Pixels.of(page);
      const bounds = pixels.findChanges(empty)!;
      expect([bounds.right - bounds.left, bounds.bottom - bounds.top]).toEqual([size * 131, size * 64]);
      const wrong: string[] = [];
      for (let y = 0; y < 64 * size; y++) {
        for (let x = 0; x < 131 * size; x++) {
          const color = toHex(pixels.at(bounds.left + x, bounds.top + y));
          const expected = isPattern(Math.floor(x / size), Math.floor(y / size));
          if (expected ? color !== ink : color !== toHex(empty.at(bounds.left + x, bounds.top + y))) {
            wrong.push(`${x}, ${y}: ${color}`);
          }
        }
      }

      expect(wrong.slice(0, 20)).toEqual([]);

      const box = (await drawing(page).boundingBox())!;
      const scale = box.width / drawingWidth;
      expect(Math.abs(bounds.left - (box.x + picture.x * scale) * ratio)).toBeLessThanOrEqual(1);
      expect(Math.abs(bounds.top - (box.y + picture.y * scale) * ratio)).toBeLessThanOrEqual(1.5);
    }

    test.describe('in the start size', () => {
      test.use({ viewport: { width: 1920, height: 1080 } });

      test('the pixels are sharp, also after a change of the size', async ({ page }) => {
        await openDisplay(page, false);
        // The frame is 348 wide, as the window of the desktop app, so the drawing is a little lower than 775.
        expect((await drawing(page).boundingBox())!.height).toBeGreaterThan(774);
        await expectSharp(page, 2, 1);

        await page.setViewportSize({ width: 1920, height: 700 });
        await show(page, () => true);
        await page.setViewportSize({ width: 1920, height: 1080 });
        await expectSharp(page, 2, 1);
      });
    });

    test.describe('with two pixels of the screen for each one of the page', () => {
      test.use({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 });

      test('the pixels are sharp', async ({ page }) => {
        await openDisplay(page, false);
        await expectSharp(page, 4, 2);
      });
    });
  });
});

/** The box of an element in units of the drawing, when a pixel is a unit. */
async function readBox(
  element: Locator, area: { x: number; y: number },
): Promise<{ x: number; y: number; width: number; height: number }> {
  const { x, y, width, height } = (await element.boundingBox())!;
  return { x: x - area.x, y: y - area.y, width, height };
}

type Color = [red: number, green: number, blue: number];

interface Edges {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const toRgb = (hex: string): Color => [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16)) as Color;
const toHex = (color: Color) => `#${color.map((part) => part.toString(16).padStart(2, '0').toUpperCase()).join('')}`;

function isColor(expected: string, actual: Color, tolerance: number): boolean {
  return toRgb(expected).every((part, i) => Math.abs(part - actual[i]!) <= tolerance);
}

function expectColor(name: string, expected: string, actual: Color, tolerance = 2): void {
  expect(isColor(expected, actual, tolerance), `${name}: ${toHex(actual)} instead of ${expected}`).toBe(true);
}

const isNear = (actual: Edges, expected: Edges, tolerance: number) =>
  (['left', 'top', 'right', 'bottom'] as const).every((side) => Math.abs(actual[side] - expected[side]) <= tolerance);

function expectNear(name: string, actual: Edges, expected: Edges, tolerance: number): void {
  expect(isNear(actual, expected, tolerance), `${name}: ${JSON.stringify(actual)} instead of ${JSON.stringify(expected)}`)
    .toBe(true);
}

/** The pixels of the page, or of the drawing at its size, where a pixel is a unit. */
class Pixels {
  readonly #image: PNG;

  private constructor(image: PNG) {
    this.#image = image;
  }

  static async of(page: Page, clip?: { x: number; y: number; width: number; height: number }): Promise<Pixels> {
    return new Pixels(PNG.sync.read(await page.screenshot(clip ? { clip } : {})));
  }

  at(x: number, y: number): Color {
    const start = (Math.floor(y) * this.#image.width + Math.floor(x)) * 4;
    const { data } = this.#image;
    return [data[start]!, data[start + 1]!, data[start + 2]!];
  }

  /** The edges of all pixels that differ from those of another picture of the same size. */
  findChanges(other: Pixels): Edges | undefined {
    let edges: Edges | undefined;
    const [mine, theirs, width] = [this.#image.data, other.#image.data, this.#image.width];
    for (let y = 0; y < this.#image.height; y++) {
      for (let x = 0; x < width; x++) {
        const start = (y * width + x) * 4;
        if (mine[start] !== theirs[start] || mine[start + 1] !== theirs[start + 1] || mine[start + 2] !== theirs[start + 2]) {
          edges = {
            left: Math.min(edges?.left ?? x, x), top: Math.min(edges?.top ?? y, y),
            right: Math.max(edges?.right ?? 0, x + 1), bottom: y + 1,
          };
        }
      }
    }

    return edges;
  }

  /**
   * LookTests.cs, FindLabel: the smallest area with all pixels of the label, of which it fills almost the half or more.
   * Fails if no pixel has its colour, or if there is another colour than those of the label and of the background.
   */
  findLabel(area: Edges, label: string, background: string): Edges {
    const ground = toRgb(background);
    const full = toRgb(label).map((part, i) => part - ground[i]!);
    const length = full.reduce((sum, part) => sum + part * part, 0);
    let largest = 0;
    let edges: Edges | undefined;
    for (let y = Math.floor(area.top); y < Math.ceil(area.bottom); y++) {
      for (let x = Math.floor(area.left); x < Math.ceil(area.right); x++) {
        const difference = this.at(x, y).map((part, i) => part - ground[i]!);
        const share = difference.reduce((sum, part, i) => sum + part * full[i]!, 0) / length;
        const rest = Math.hypot(...difference.map((part, i) => part - full[i]! * share));
        if (rest >= 12) {
          expect(rest, `${x}, ${y} has another colour: ${toHex(this.at(x, y))}`).toBeLessThan(12);
        }

        largest = Math.max(largest, share);
        if (share > 0.45) {
          edges = {
            left: Math.min(edges?.left ?? x, x), top: Math.min(edges?.top ?? y, y),
            right: Math.max(edges?.right ?? 0, x + 1), bottom: y + 1,
          };
        }
      }
    }

    expect(largest, `the colour ${label}`).toBeGreaterThanOrEqual(0.97);
    expect(largest, `the colour ${label}`).toBeLessThanOrEqual(1.03);
    return edges!;
  }
}
