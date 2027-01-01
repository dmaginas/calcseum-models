import { expect, type Page, test } from '@playwright/test';
import { PNG } from 'pngjs';
import { describeScreen } from './display-text';
import { drawingSize } from './drawing';
import { type Ti30xKey, ti30xKeys } from './key';
import { keyPlaces } from './key-places';
import { click, display, drawing, findCode, findKey, label, locate, model, open, quarters } from './page';
import { screenHeight, screenWidth, statusHeight, type Ti30xScreen } from './screen';
import { findKeys } from './shared-cases';
import { Ti30xCalculator } from './ti30x-calculator';

/**
 * The size of the drawing in windows, and the drawing itself compared with the measurements in ti30x-look.md, as
 * LookTests.cs of the desktop plugin. Each test names its section.
 */

type Color = [red: number, green: number, blue: number];
interface Area { left: number; top: number; right: number; bottom: number }

const white = '#FFFFFF';
const onWhiteKey = '#171928';
const front = '#252734';
const gap = '#0F0F11';

/** REQ-26 */
for (const [width, height] of [[360, 640], [1024, 600], [1920, 1080]] as const) {
  test(`the calculator and the label fit into ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);

    const calculator = (await drawing(page).boundingBox())!;
    const card = (await label(page).locator('div').boundingBox())!;
    for (const box of [calculator, card]) {
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
    }

    expect(calculator.width / calculator.height).toBeCloseTo(800 / 1702, 2);
    expect(calculator.height).toBeLessThanOrEqual(790.1);
    expect(calculator.height).toBeGreaterThan(Math.min(height, 900) * 0.6);
    expect(card.y).toBeGreaterThanOrEqual(calculator.y + calculator.height);

    for (const frame of page.frames()) {
      const isScrollable = await frame.evaluate(() => {
        const { scrollWidth, scrollHeight, clientWidth, clientHeight } = document.documentElement;
        return scrollWidth > clientWidth || scrollHeight > clientHeight;
      });
      expect(isScrollable, frame.url()).toBe(false);
    }
  });
}

/** REQ-26, ti30x-look.md, Display: the dots touch each other at any size of the window. */
test.describe('dots', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'The pixels are compared only in Chromium');

  for (const [width, height] of [[360, 640], [800, 900], [1100, 700], [1920, 1080]] as const) {
    test(`no light line stands between them in ${width} × ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await open(page);

      // The lines of the editor are full rows of dots, and its marks and the menu's open tab are full areas.
      for (const keys of ['data 8 enter', 'data ▼']) {
        const screen = await pressBoth(page, keys);
        const pixels = PNG.sync.read(await page.screenshot());

        // The browser draws the frame of the model at whole pixels, and the drawing in it keeps its proportion.
        const frame = (await page.locator('iframe').boundingBox())!;
        const { scale, left, top } = await drawing(page).evaluate((svg) => {
          const { a, e, f } = (svg as unknown as SVGSVGElement).getScreenCTM()!;
          return { scale: a, left: e, top: f };
        });
        const [x, y] = [Math.round(frame.x) + left + 108 * scale, Math.round(frame.y) + top + 380 * scale];
        const [right, bottom] = [x + screenWidth * 3.04 * scale, y + (statusHeight + screenHeight) * 3 * scale];
        const [dotWidth, dotHeight] = [(right - x) / screenWidth, (bottom - y) / (statusHeight + screenHeight)];
        const dots = readDots(screen);
        let checked = 0;

        // A pixel between two dots is covered by both, so it is as dark as one inside of a dot, and a row of dots has the
        // same darkness everywhere. The edges beside free places are not compared: the browser draws them less exactly.
        for (let row = Math.ceil(y + statusHeight * dotHeight) + 1; row < bottom - 2; row++) {
          let before = { share: 0, light: 0 };
          for (let column = Math.ceil(x) + 1; column < right - 2; column++) {
            const share = findShare(dots, (column - x) / dotWidth, (row - y) / dotHeight - statusHeight, 1 / dotWidth, 1 / dotHeight);
            const light = pixels.data[(row * pixels.width + column) * 4 + 1]!;
            const place = `${keys}: pixel ${column}, ${row}, covered by ${share}`;
            if (share > 0.999) {
              checked++;
              expect(light, place).toBeLessThan(0x0c + 8);
            } else if (share > 0.2 && Math.abs(share - before.share) < 0.001) {
              checked++;
              expect(Math.abs(light - before.light), place).toBeLessThan(12);
            }

            before = { share, light };
          }
        }

        expect(checked).toBeGreaterThan(100);
      }
    });
  }

  /** The share of a pixel that dark dots cover; its corner and its size in dots. */
  function findShare(dots: boolean[][], left: number, top: number, width: number, height: number): number {
    let share = 0;
    for (let row = Math.floor(top); row < top + height; row++) {
      for (let column = Math.floor(left); column < left + width; column++) {
        if (dots[row]?.[column]) {
          share += Math.max(0, Math.min(row + 1, top + height) - Math.max(row, top)) / height
            * (Math.max(0, Math.min(column + 1, left + width) - Math.max(column, left)) / width);
        }
      }
    }

    return share;
  }
});

/** Presses the keys on the page and on an engine of its own, which gives the dots. */
let mirror = new Ti30xCalculator(1);
test.beforeEach(() => {
  mirror = new Ti30xCalculator(1);
});

async function pressBoth(page: Page, keys: string): Promise<Ti30xScreen> {
  findKeys(keys).forEach((key) => mirror.press(key));
  await click(page, keys);
  await page.mouse.move(2, 2);
  await expect(display(page)).toHaveAttribute('aria-label', describeScreen(mirror.screen));
  return mirror.screen;
}

/** The dark dots of the text lines, with the cursor, which turns its dots over. */
function readDots(screen: Ti30xScreen): boolean[][] {
  const { cursor } = screen;
  return screen.dots.map((row, y) =>
    row.map((isDark, x) => isDark !== (cursor?.pattern[y - cursor.top]?.[x - cursor.left] ?? false)));
}

test.describe('drawing', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'The pixels are compared only in Chromium');

  // The calculator is then 1702 pixels high, so that a pixel is a unit of the drawing.
  test.use({ viewport: { width: 870, height: 1830 } });

  async function openAtDrawingSize(page: Page): Promise<Pixels> {
    await open(page);
    await page.addStyleTag({ content: 'main { --start-height: 1702px !important; }' });
    await expect.poll(async () => (await drawing(page).boundingBox())!.height).toBe(1702);
    const box = (await drawing(page).boundingBox())!;
    expect(box).toEqual({ x: Math.round(box.x), y: Math.round(box.y), ...drawingSize });
    return Pixels.of(page);
  }

  /** Keys: the columns and rows, and the quarters of the pad. */
  test('the keys are where the measurements say', async ({ page }) => {
    await openAtDrawingSize(page);
    await expect(model(page).locator('[data-key]')).toHaveCount(45);
    const columns = [102.5, 228.7, 355, 481.3, 607];
    const rows: [y: number, height: number, keys: (Ti30xKey | null)[]][] = [
      [690, 69, ['Second', 'Mode', 'Delete']],
      [791, 69, ['Logarithm', 'Math', 'Data']],
      [892, 69, ['PowerOfE', 'Exponent', 'Probability', 'Table', 'Clear']],
      [992, 69, ['Pi', 'Sine', 'Cosine', 'Tangent', 'Divide']],
      [1093, 69, ['Power', 'Fraction', 'OpenParenthesis', 'CloseParenthesis', 'Multiply']],
      [1194, 69, ['Square', null, null, null, 'Subtract']],
      [1295, 69, ['Variable', null, null, null, 'Add']],
      [1396, 69, ['Store', null, null, null, 'Toggle']],
      [1496, 69, ['On', null, null, null, 'Enter']],
      [1193, 77, [null, 'Digit7', 'Digit8', 'Digit9']],
      [1304.5, 77, [null, 'Digit4', 'Digit5', 'Digit6']],
      [1415.5, 77, [null, 'Digit1', 'Digit2', 'Digit3']],
      [1526.5, 77, [null, 'Digit0', 'DecimalPoint', 'Negative']],
    ];
    const places = new Map<Ti30xKey, [x: number, y: number, width: number, height: number]>([
      ['Left', [490, 700, 99.5, 149]], ['Right', [589.5, 700, 99.5, 149]], ['Up', [490, 700, 199, 74.5]],
      ['Down', [490, 774.5, 199, 74.5]],
    ]);
    for (const [y, height, keys] of rows) {
      keys.forEach((key, column) => key && places.set(key, [columns[column]!, y, 93, height]));
    }

    expect(new Set(places.keys())).toEqual(new Set(ti30xKeys));
    for (const { key, area } of keyPlaces) {
      const actual = [area.x, area.y, area.width, area.height];
      places.get(key)!.forEach((value, side) => expect(Math.abs(actual[side]! - value), `${key} ${side}`).toBeLessThan(0.11));
    }

    // The shape takes a click at the middle of each side, and nothing does a little outside of it.
    const pad = ['Left', 'Right', 'Up', 'Down'];
    for (const [key, [x, y, width, height]] of places) {
      if (!pad.includes(key)) {
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
          const at = (reach: number) => findKeyAt(page, x + width / 2 + dx * (width / 2 + reach), y + height / 2 + dy * (height / 2 + reach));
          expect(await at(-1.5), `${key} inside`).toBe(key);
          expect(await at(1.5), `${key} outside`).toBeNull();
        }
      }
    }
  });

  /** Which key takes the mouse at this place. */
  async function findKeyAt(page: Page, x: number, y: number): Promise<string | null> {
    return findCode(page).evaluate(
      ([x, y]) => document.elementFromPoint(x, y)?.closest<SVGElement>('[data-key]')?.dataset.key ?? null, [x, y] as const);
  }

  const clickPlaces: [x: number, y: number, key: Ti30xKey | null][] = [
    [492, 702, null], // Beside the round corners of the pad
    [687, 702, null],
    [492, 847, null],
    [687, 847, null],
    [103.5, 691, null], // Beside the round corner of 2nd
    [231, 1195.5, null], // Beside the rounder corner of 7
    [211, 725, null], // Between two keys
    [400, 480, null], // Display
    [276, 675, null], // The label quit
    [95, 1530, null], // Guard
    [400, 60, null], // Case
    [4, 900, null],
    [590, 703, 'Up'],
    [515, 705, 'Up'],
    [590, 770, 'Up'],
    [590, 846, 'Down'],
    [664, 844, 'Down'],
    [493, 775, 'Left'],
    [495, 717, 'Left'],
    [580, 775, 'Left'],
    [686, 775, 'Right'],
    [684, 832, 'Right'],
    [104, 725, 'Second'],
    [276, 1600, 'Digit0'],
  ];

  /** Keys: only the shape of a key takes a click. */
  test('only the shapes of the keys take a click', async ({ page }) => {
    await openAtDrawingSize(page);
    for (const [x, y, key] of clickPlaces) {
      expect(await findKeyAt(page, x, y), `${x}, ${y}`).toBe(key);
    }
  });

  const partColors: [x: number, y: number, color: string][] = [
    [400, 3, '#FAFAFA'], // White edge
    [4, 850, '#D9DBDA'],
    [795, 850, '#D9DBDA'],
    [400, 1693, '#D9DBDA'],
    [400, 18, front], // The front begins behind it
    [11, 850, front],
    [788, 850, front],
    [400, 1681, front],
    [400, 60, front],
    [20, 644, '#171923'], // Seam
    [780, 643, '#171923'],
    [400, 640, front],
    [145, 160, '#20090A'], // Solar cell
    [400, 102, '#20090A'],
    [400, 224, '#20090A'],
    [105, 160, '#20090A'],
    [694, 160, '#20090A'],
    [187, 160, '#3B2D2C'],
    [272, 160, '#3B2D2C'],
    [357, 160, '#3B2D2C'],
    [443, 160, '#3B2D2C'],
    [528, 160, '#3B2D2C'],
    [614, 160, '#3B2D2C'],
    [400, 550, '#AAAFA7'], // Display
    [95, 1530, front], // Guard beside the key on
    [560, 720, '#636D74'], // Arrow pad and its triangles
    [590, 775, '#636D74'],
    [530, 745, '#636D74'],
    [590, 723, '#8D969B'],
    [590, 826, '#8D969B'],
    [513, 775, '#8D969B'],
    [667, 775, '#8D969B'],
    [590, 698, '#0F0F11'], // Gap around it
    [487, 775, '#0F0F11'],
    [691, 775, '#0F0F11'],
    [590, 851, '#0F0F11'],
  ];

  const corners: [x: number, y: number, insideX: number, insideY: number, outside: string][] = [
    [30, 37, 41, 48, '#DDDDDD'], // Dark front
    [769, 37, 758, 48, '#DDDDDD'],
    [30, 1662, 41, 1651, '#D9DBDA'],
    [769, 1662, 758, 1651, '#D9DBDA'],
    [107, 104, 112, 109, front], // Solar cell
    [692, 104, 687, 109, front],
    [103, 226, 106, 223, front],
    [104, 365, 108, 369, front], // Display
    [695, 607, 691, 603, front],
  ];

  /** Drawing area and Colours, at a free spot of each part; the corners are round. */
  test('each part has its colour and its round corners', async ({ page }) => {
    const pixels = await openAtDrawingSize(page);
    for (const [x, y, color] of partColors) {
      expectColor(`${x}, ${y}`, color, pixels.at(x, y), 3);
    }

    for (const [x, y, insideX, insideY, outside] of corners) {
      expectColor(`outside ${x}, ${y}`, outside, pixels.at(x, y), 30);
      expect(isColor(outside, pixels.at(insideX, insideY), 12), `inside ${insideX}, ${insideY}`).toBe(false);
    }
  });

  /** Display: a soft shadow about 12 wide, darkest at the top. */
  test('the display has its shadow', async ({ page }) => {
    const pixels = await openAtDrawingSize(page);
    const middle = pixels.at(400, 550)[1];
    const top = pixels.at(400, 366)[1];
    const expectBetween = (x: number, y: number, low: number, high: number) => {
      expect(pixels.at(x, y)[1], `${x}, ${y}`).toBeGreaterThanOrEqual(low);
      expect(pixels.at(x, y)[1], `${x}, ${y}`).toBeLessThanOrEqual(high);
    };
    expectBetween(400, 366, 0x59, middle - 50);
    expectBetween(105, 550, top + 1, middle - 20);
    expectBetween(694, 550, top + 1, middle - 20);
    expectBetween(400, 606, top + 1, middle - 5);
    expectBetween(400, 384, middle - 8, middle);
  });

  /** Keys and Colours: the cap, its upper edge, and the narrow black gap; the block of white keys has round corners. */
  test('each key has its colours', async ({ page }) => {
    const pixels = await openAtDrawingSize(page);
    const grey: Ti30xKey[] = ['Divide', 'Multiply', 'Subtract', 'Add', 'Toggle', 'Enter'];
    for (const { key, area } of keyPlaces) {
      if (quarters[key]) {
        continue;
      }

      const [cap, edge] = key === 'Second' ? ['#619FCD', '#A7D6F4']
        : grey.includes(key) ? ['#606A72', '#606A72']
          : /^Digit|DecimalPoint|Negative/.test(key) ? ['#D3D6D6', '#F0F2F1'] : ['#262836', '#797980'];
      const [middle, right, bottom] = [area.x + area.width / 2, area.x + area.width, area.y + area.height];
      expectColor(`${key} cap`, cap!, pixels.at(middle, bottom - 5), 3);
      expectColor(`${key} edge`, edge!, pixels.at(middle, Math.ceil(area.y)), 8);
      expectColor(`${key} gap below`, gap, pixels.at(middle, bottom + 2), 3);
      expectColor(`${key} gap beside`, gap, pixels.at(right + 2, area.y + area.height / 2), 3);
    }

    for (const [x, y, otherX, otherY] of [
      [232.5, 1197.5, 317.5, 1197.5], // 7: its upper left corner, and its upper right one
      [570, 1197.5, 485.5, 1197.5], // 9
      [232.5, 1599, 317.5, 1599], // 0
      [570, 1599, 485.5, 1599], // (−)
    ] as const) {
      expect(pixels.at(x, y)[1], `${x}, ${y}`).toBeLessThan(0x40);
      expect(pixels.at(otherX, otherY)[1], `${otherX}, ${otherY}`).toBeGreaterThan(0xc0);
    }
  });

  /** Front: the names are at their places, and nothing else stands there, so neither a logo nor a manufacturer. */
  test('the front has only its names', async ({ page }) => {
    const pixels = await openAtDrawingSize(page);
    for (const [left, right, top, bottom] of [
      [243, 436, 251, 298.5], // TI-30X
      [455, 555, 249, 299], // Plus
      [329, 474, 317, 343], // MathPrint
      [337, 463, 1628, 1650], // Calcseum
    ] as const) {
      const found = pixels.findBounds({ left: left - 8, top: top - 8, right: right + 8, bottom: bottom + 8 }, ([, green]) => green > 0x90);
      expectNear(`${left}, ${top}`, found, { left, top, right, bottom }, 2);
    }

    const find = (x: number, y: number, width: number, height: number) => pixels.findBounds(
      { left: x, top: y, right: x + width, bottom: y + height }, (color) => !isColor(front, color, 20) && color[1] > 0x40);
    expectNear('below the keys', find(110, 1612, 580, 65), { left: 337, top: 1628, right: 463, bottom: 1650 }, 2);
    expectNear('above the display', find(20, 230, 760, 132), { left: 243, top: 249, right: 555, bottom: 343 }, 2);
    expect(find(100, 25, 600, 73), 'above the solar cell').toBeUndefined();
    expect(find(20, 612, 760, 50), 'below the display').toBeUndefined();
  });

  const keyLabels: [key: Ti30xKey, color: string, left: number, right: number, top: number, bottom: number][] = [
    ['Second', '#32313C', 124, 172, 713, 737],
    ['Mode', white, 239, 313, 712, 736],
    ['Delete', white, 361, 440, 712, 736],
    ['Logarithm', white, 116, 183, 812, 842],
    ['Math', white, 242, 307, 812, 836],
    ['Data', white, 373, 428, 812, 836],
    ['Up', '#8D969B', 580, 600, 714.5, 727.5],
    ['Down', '#8D969B', 580, 600, 821.5, 834.5],
    ['Left', '#8D969B', 504.5, 517.5, 765, 785],
    ['Right', '#8D969B', 662.5, 675.5, 765, 785],
    ['PowerOfE', white, 111, 189, 903, 934],
    ['Exponent', white, 260, 291, 911, 936],
    ['Probability', white, 370, 426, 898, 947],
    ['Table', white, 494, 558, 911, 936],
    ['Clear', white, 621, 682, 911, 936],
    ['Pi', white, 125, 169, 1002, 1044],
    ['Sine', white, 252, 304, 1000, 1049],
    ['Cosine', white, 379, 437, 1000, 1049],
    ['Tangent', white, 503, 560, 1000, 1049],
    ['Divide', white, 635, 668, 1010, 1043],
    ['Power', white, 128, 169, 1104, 1137],
    ['Fraction', white, 263, 285, 1104, 1146],
    ['OpenParenthesis', white, 398, 403, 1110, 1140],
    ['CloseParenthesis', white, 522, 530, 1110, 1140],
    ['Multiply', white, 635, 668, 1113, 1142],
    ['Square', white, 128, 169, 1203, 1237],
    ['Subtract', white, 635, 668, 1226.5, 1230.5],
    ['Variable', white, 109, 189, 1305, 1347],
    ['Add', white, 635, 668, 1313, 1346],
    ['Store', white, 117, 183, 1418, 1438],
    ['Toggle', white, 615, 687, 1418, 1438],
    ['On', white, 134, 167, 1517, 1540],
    ['Enter', white, 618, 684, 1517, 1540],
    ['Digit7', onWhiteKey, 262, 288, 1210.5, 1252.5],
    ['Digit8', onWhiteKey, 388.5, 414.5, 1210.5, 1252.5],
    ['Digit9', onWhiteKey, 515, 541, 1210.5, 1252.5],
    ['Digit4', onWhiteKey, 262, 288, 1322, 1364],
    ['Digit5', onWhiteKey, 388.5, 414.5, 1322, 1364],
    ['Digit6', onWhiteKey, 515, 541, 1322, 1364],
    ['Digit1', onWhiteKey, 268, 282, 1433, 1475], // The 1 is narrower.
    ['Digit2', onWhiteKey, 388.5, 414.5, 1433, 1475],
    ['Digit3', onWhiteKey, 515, 541, 1433, 1475],
    ['Digit0', onWhiteKey, 262, 288, 1544, 1586],
    ['DecimalPoint', onWhiteKey, 395.5, 406.5, 1572.5, 1583.5],
    ['Negative', onWhiteKey, 502, 550, 1550, 1581],
  ];

  /** On the keys: the edges of the ink. Photo B gives the rows 1 to 3 more exactly than photo F the others. */
  test('the labels on the keys are at their places', async ({ page }) => {
    const pixels = await openAtDrawingSize(page);
    for (const [key, color, left, right, top, bottom] of keyLabels) {
      const search = { left: left - 6, top: top - 6, right: right + 6, bottom: bottom + 6 };
      const background = pixels.at(search.left, search.top)[1];
      const findShare = ([, green]: Color) => (green - background) / (parse(color)[1] - background);
      let strongest: Color = pixels.at(search.left, search.top);
      const found = pixels.findBounds(search, (pixel) => {
        if (findShare(pixel) > findShare(strongest)) {
          strongest = pixel;
        }

        return findShare(pixel) > 0.4;
      });
      expectNear(key, found, { left, top, right, bottom }, top < 960 ? 2 : 3);
      expectColor(`${key} label`, color, strongest, 8);
    }
  });

  /** Above the keys: light blue and centred, in the range of its row. */
  test('the labels above the keys are at their places', async ({ page }) => {
    const pixels = await openAtDrawingSize(page);
    const isBlue = ([red, green, blue]: Color) => blue - red > 35 && green > 0x60;

    // The half circles of the contrast keys have their triangle beside them, and stat-reg/distr has its own edges.
    const ranges: Partial<Record<Ti30xKey, [number, number]>> = { Data: [335, 467], Subtract: [621, 660], Add: [638, 680] };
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
    for (const [top, bottom, keys] of rows) {
      const tolerance = top < 900 ? 2 : 3;
      const found = keys.map((key) => {
        const { area } = keyPlaces.find((place) => place.key === key)!;
        const bounds = pixels.findBounds(
          { left: area.x - 23, top: top - 3, right: area.x + area.width + 23, bottom: bottom + 3 }, isBlue)!;
        expect(bounds, key).toBeDefined();
        const half = (bounds.right - bounds.left) / 2;
        const middle = area.x + area.width / 2;
        const [left, right] = ranges[key] ?? [middle - half, middle + half];
        expect(Math.abs(left - bounds.left), `${key} left`).toBeLessThanOrEqual(tolerance);
        expect(Math.abs(right - bounds.right), `${key} right`).toBeLessThanOrEqual(tolerance);
        return bounds;
      });
      expect(Math.abs(top - Math.min(...found.map((bounds) => bounds.top))), `row ${top}`).toBeLessThanOrEqual(tolerance);
      expect(Math.abs(bottom - Math.max(...found.map((bounds) => bounds.bottom))), `row ${bottom}`).toBeLessThanOrEqual(tolerance);
    }
  });

  /** Keys, own choice: a pressed key moves down and gets darker. */
  test('a pressed key looks pressed', async ({ page }) => {
    const before = await openAtDrawingSize(page);
    for (const [key, computerKey] of [['Digit7', '7'], ['Sine', 's'], ['Second', 'z'], ['Enter', 'Enter']] as const) {
      const { area } = keyPlaces.find((place) => place.key === key)!;
      const free = [area.x + 8, area.y + area.height - 12] as const;
      const edge = [area.x + area.width / 2, area.y + 1.5] as const;
      const place = await locate(page, ...free);
      await page.mouse.move(place.x, place.y);
      const presses = [
        [() => page.keyboard.down(computerKey), () => page.keyboard.up(computerKey)],
        [() => page.mouse.down(), () => page.mouse.up()],
      ] as const;
      for (const [press, release] of presses) {
        await press();
        await expect(findKey(page, key)).toHaveAttribute('data-down', 'true');
        const down = await Pixels.of(page);
        expect(down.at(...free)[1], key).toBeLessThan(before.at(...free)[1] - 6);
        expectColor(`${key} edge`, gap, down.at(...edge), 3);
        await release();
        await expect(findKey(page, key)).toHaveAttribute('data-down', 'false');
        expect((await Pixels.of(page)).at(...free)).toEqual(before.at(...free));
      }
    }
  });

  /** Keys, own choice: of the pad, only the pressed quarter gets darker, and nothing moves. */
  test('only the pressed quarter of the pad gets darker', async ({ page }) => {
    await openAtDrawingSize(page);
    for (const key of ['Left', 'Right', 'Up', 'Down'] as const) {
      await page.keyboard.down(`Arrow${key}`);
      await expect(findKey(page, key)).toHaveAttribute('data-down', 'true');
      const pixels = await Pixels.of(page);
      for (const [quarter, place] of Object.entries(quarters)) {
        expectColor(`${quarter} while ${key} is down`, quarter === key ? '#4A5257' : '#636D74', pixels.at(...place), 3);
      }

      expectColor('gap', gap, pixels.at(590, 851), 3);
      await page.keyboard.up(`Arrow${key}`);
    }
  });

  /** Display: the entry of photo B. Each dot of the engine is at its place, and above them only DEG and ▲. */
  test('the entry of the photo has its dots', async ({ page }) => {
    await openAtDrawingSize(page);
    const screen = await pressBoth(page, '2nd √ 4 5 ▶ + 1 n/d 2 ▶ 2nd √ 8 0 enter');
    expect(screen.lines[0]).toBe('√{45}+{1/2}√{80}|5√{5}');
    const lit = (await Pixels.of(page)).readLitDots();
    expect(lit.slice(statusHeight)).toEqual(readDots(screen));
    expectDots(lit, 'DEG', [98, 109, 0, 4], screen.moreAbove ? [172, 176] : undefined);
  });

  const signs: [sign: string, keys: string, left: number, right: number, top: number, bottom: number][] = [
    ['2ND', '2nd', 3, 15, 0, 4],
    ['FIX', 'mode ▼ ▼ ▶ enter clear', 27, 37, 0, 4],
    ['H', 'mode ▼ ▼ ▼ ▼ ▶ enter clear', 41, 44, 0, 4],
    ['B', 'mode ▼ ▼ ▼ ▼ ▶ ▶ enter clear', 46, 49, 0, 4],
    ['O', 'mode ▼ ▼ ▼ ▼ ▶ ▶ ▶ enter clear', 50, 53, 0, 4],
    ['SCI', 'mode ▼ ▶ enter clear', 72, 82, 0, 4],
    ['ENG', 'mode ▼ ▶ ▶ enter clear', 84, 96, 0, 4],
    ['▸', 'x', 162, 164, 0, 4],
    ['▲', '1 enter 2 enter 3 enter 4 enter', 172, 176, 0, 2],
  ];

  /** Display: the columns and rows of each sign; the unit tests check all of them together with the marks of the lists. */
  test('the signs of the status line are at their places', async ({ page }) => {
    await openAtDrawingSize(page);
    for (const [sign, keys, left, right, top, bottom] of signs) {
      await pressBoth(page, '2nd reset 2 clear');
      await pressBoth(page, keys);
      await expect(display(page)).toHaveAttribute('aria-label', new RegExp(`${sign}.* \\|`));
      expectDots((await Pixels.of(page)).readLitDots(), sign, [left, right, top, bottom], [98, 109]);
    }

    for (const [sign, keys, left, right] of [['RAD', '▶', 113, 126], ['GRAD', '▶ ▶', 139, 157]] as const) {
      await pressBoth(page, `2nd reset 2 clear mode ${keys} enter clear`);
      expectDots((await Pixels.of(page)).readLitDots(), sign, [left, right, 0, 4]);
    }
  });

  /** The bounds of the lit dots of the status line, without those of another sign. */
  function expectDots(lit: boolean[][], sign: string, bounds: [number, number, number, number], without?: [number, number]): void {
    const dots = lit.slice(0, statusHeight).flatMap((row, y) => row.flatMap((isLit, x) =>
      (isLit && !(without && x >= without[0] && x <= without[1]) ? [{ x, y }] : [])));
    const [columns, rows] = [dots.map(({ x }) => x), dots.map(({ y }) => y)];
    expect([Math.min(...columns), Math.max(...columns), Math.min(...rows), Math.max(...rows)], sign).toEqual(bounds);
  }

  /** Display: when the calculator is off, the display is empty. */
  test('the display that is off is empty', async ({ page }) => {
    await openAtDrawingSize(page);
    await pressBoth(page, '5 2nd off');
    await expect(display(page)).toHaveAttribute('aria-label', 'off');
    expect((await Pixels.of(page)).readLitDots().flat()).not.toContain(true);
  });
});

/** What the page shows of the drawing, where a pixel is a unit. */
class Pixels {
  readonly #image: PNG;

  private constructor(image: PNG) {
    this.#image = image;
  }

  static async of(page: Page): Promise<Pixels> {
    const box = (await drawing(page).boundingBox())!;
    return new Pixels(PNG.sync.read(await page.screenshot({ clip: box })));
  }

  at(x: number, y: number): Color {
    const start = (Math.floor(y) * this.#image.width + Math.floor(x)) * 4;
    const { data } = this.#image;
    return [data[start]!, data[start + 1]!, data[start + 2]!];
  }

  /** The smallest area with all pixels of this property. */
  findBounds(area: Area, isWanted: (color: Color) => boolean): Area | undefined {
    let found: Area | undefined;
    for (let y = Math.ceil(area.top); y < Math.floor(area.bottom); y++) {
      for (let x = Math.ceil(area.left); x < Math.floor(area.right); x++) {
        if (isWanted(this.at(x, y))) {
          found = {
            left: Math.min(found?.left ?? x, x), top: found?.top ?? y, right: Math.max(found?.right ?? 0, x + 1), bottom: y + 1,
          };
        }
      }
    }

    return found;
  }

  /** The dark dots of the display, with the status line; the middle of each counts. */
  readLitDots(): boolean[][] {
    return Array.from({ length: statusHeight + screenHeight }, (_, row) =>
      Array.from({ length: screenWidth }, (_, column) => this.at(108 + (column + 0.5) * 3.04, 380 + (row + 0.5) * 3)[1] < 85));
  }
}

const parse = (color: string): Color =>
  [1, 3, 5].map((start) => Number.parseInt(color.slice(start, start + 2), 16)) as Color;

const isColor = (expected: string, actual: Color, tolerance: number): boolean =>
  parse(expected).every((value, i) => Math.abs(value - actual[i]!) <= tolerance);

function expectColor(name: string, expected: string, actual: Color, tolerance: number): void {
  expect(isColor(expected, actual, tolerance), `${name}: ${actual} instead of ${parse(expected)}`).toBe(true);
}

function expectNear(name: string, actual: Area | undefined, expected: Area, tolerance: number): void {
  expect(actual, name).toBeDefined();
  for (const side of ['left', 'top', 'right', 'bottom'] as const) {
    expect(Math.abs(actual![side] - expected[side]), `${name} ${side}: ${actual![side]} instead of ${expected[side]}`)
      .toBeLessThanOrEqual(tolerance);
  }
}
