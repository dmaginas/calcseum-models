import { expect, type Page, test } from '@playwright/test';
import { PNG } from 'pngjs';
import { modelsPort } from '../../tests/ports.ts';
import { DisplaySigns, type DisplaySign, type El531thDisplay } from './display';
import { type El531thKey, el531thKeys } from './key';
import { drawing, expectDisplay, findCode, findKey, label, model, open, sendKey, startText } from './page';

/** The size of the drawing in windows, and the drawing itself compared with the measurements in el531th-look.md. */

/** REQ-08, REQ-30, REQ-31 */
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

    expect(calculator.width / calculator.height).toBeCloseTo(800 / 1610, 2);
    expect(calculator.height).toBeLessThanOrEqual(790.1);
    expect(calculator.height).toBeGreaterThan(Math.min(height, 900) * 0.6);
    expect(card.y).toBeGreaterThanOrEqual(calculator.y + calculator.height);
    await expect(label(page)).toHaveText(/Sharp EL-531TH\s*2010s/);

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
  });
}

test.describe('drawing', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'The pixels are compared only in Chromium');

  // The calculator is then 1610 pixels high, so that a pixel is a unit of the drawing.
  test.use({ viewport: { width: 870, height: 1738 } });

  const area = { x: 35, y: 52, width: 800, height: 1610 };

  const enlarge = (page: Page) => page.addStyleTag({ content: 'main { --start-height: 1610px !important; }' });

  async function openAtDrawingSize(page: Page): Promise<void> {
    await open(page);
    await enlarge(page);
    expect(await drawing(page).boundingBox()).toEqual(area);
  }

  /** el531th-look.md, Keys: x, y, width, and height of the outer edges. */
  const measuredKeys: (readonly [El531thKey, number, number, number, number])[] = [
    ...(['Home', 'OnClear'] as const).map((key, i) => [key, [65.8, 615.8][i]!, 514.3, 118.4, 45.3] as const),
    ...(['SecondFunction', 'Mode'] as const).map((key, i) => [key, [65.8, 615.8][i]!, 684, 118.4, 45.3] as const),
    ...(['Alpha', 'SetUp', 'Delete'] as const).map((key, i) => [key, [203.3, 340.8, 478.3][i]!, 755.9, 118.4, 45.3] as const),
    ...([
      ['Hyperbolic', 'Sine', 'Cosine', 'Tangent', 'Pi', 'AngularUnit'],
      ['Power', 'SquareRoot', 'Square', 'Cube', 'Logarithm', 'NaturalLogarithm'],
      ['Exponent', 'Fraction', 'Sexagesimal', 'Recall', 'Store', 'MemoryAdd'],
    ] as const).flatMap((row, i) =>
      row.map((key, column) => [key, [81.3, 191.3, 301.3, 411.3, 521.3, 631.3][column]!, [842.7, 934.5, 1026.4][i]!, 87.4, 54.3] as const)),
    ...([
      ['Digit7', 'Digit8', 'Digit9'], ['Digit4', 'Digit5', 'Digit6'], ['Digit1', 'Digit2', 'Digit3'],
      ['Digit0', 'DecimalPoint', 'ChangeSign'],
    ] as const).flatMap((row, i) =>
      row.map((key, column) => [key, [81.3, 221.3, 361.3][column]!, [1121.3, 1235.1, 1348.9, 1463.3][i]!, 115.4, 84.3] as const)),
    ...([['OpenParenthesis', 'CloseParenthesis'], ['Multiply', 'Divide'], ['Add', 'Subtract']] as const).flatMap((row, i) =>
      row.map((key, column) => [key, [507.3, 625.3][column]!, [1132.8, 1246.6, 1360.4][i]!, 93.4, 61.3] as const)),
    ['Equals', 507.3, 1475.3, 211.4, 61.3],
    ['Up', 305, 539, 192, 48],
    ['Down', 305, 657, 192, 48],
    ['Left', 143, 600, 159, 44],
    ['Right', 500, 600, 159, 44],
    ['Reset', 694, 763.5, 30, 30], // The square that takes a click
  ];

  test('the keys are where the measurements say', async ({ page }) => {
    await openAtDrawingSize(page);
    await expect(model(page).locator('[data-key]')).toHaveCount(49);
    expect(new Set(measuredKeys.map(([key]) => key))).toEqual(new Set(el531thKeys));
    for (const [key, x, y, width, height] of measuredKeys) {
      const box = await findKey(page, key).locator('[data-part=shape]').evaluate((element) => {
        const { x, y, width, height } = (element as unknown as SVGPathElement).getBBox();
        return { x, y, width, height };
      });
      for (const [side, expected] of Object.entries({ x, y, width, height })) {
        // The curves of the arrow keys do not quite reach their control points.
        const tolerance = ['Up', 'Down', 'Left', 'Right'].includes(key) ? 1 : 0.05;
        expect(Math.abs(box[side as keyof typeof box] - expected), `${key} ${side}`).toBeLessThan(tolerance);
      }
    }
  });

  /** el531th-look.md, Colours, at a free spot of each part. */
  test('each part has its colour', async ({ page }) => {
    await openAtDrawingSize(page);
    const pixels = await Pixels.of(page);
    const parts: [name: string, x: number, y: number, color: string][] = [
      ['outside of the white edge', 400, 1, '#D4D4D4'],
      ['white edge', 400, 15, '#FFFFFF'],
      ['white edge at the bottom', 400, 1607, '#D4D4D4'],
      ['upper part', 400, 160, '#F6F6F5'],
      ['thin dark line', 24, 200, '#303030'],
      ['black field', 40, 1300, '#282A29'],
      ['dark field around the arrow keys', 139, 622, '#101010'],
      ['space between the arrow keys', 400, 622, '#282A29'],
      ['arrow key', 360, 560, '#FFFFFF'],
      ['lower edge of an arrow key', 360, 585.5, '#D8D8D8'],
      ['triangle on an arrow key', 401, 561, '#686868'],
      ['cap of a function', 90, 870, '#2D2E2F'],
      ['cap of a round key', 75, 537, '#2D2E2F'],
      ['cap of a digit', 96, 1163, '#161616'],
      ['cap of =', 530, 1505, '#161616'],
      ['RESET', 709, 778, '#0A0A0A'],
      ['ring of 2ndF', 73, 707, '#EB911F'],
      ['ring of ALPHA', 211, 778, '#70DAAA'],
      ['orange field', 508, 1230, '#C07A24'],
      ['rim of the LCD', 88, 303, '#4E5A46'],
      ['LCD at the upper left', 96, 213, '#BBC7AF'],
      ['LCD at the lower right', 706, 403, '#9FAD93'],
      ['upper bar of the 0', 608, 316, '#0A0C0A'],
      ['decimal point of 0.', 625, 397, '#0A0C0A'],
    ];
    for (const [name, x, y, color] of parts) {
      expectColor(name, color, pixels.at(x, y), 3);
    }
  });

  /** el531th-look.md, Colours: the light edge of a cap, at the top and at the bottom. */
  test('the edge of a cap is lighter at the top', async ({ page }) => {
    await openAtDrawingSize(page);
    const pixels = await Pixels.of(page);
    expectColor('top', '#8E8F91', pixels.at(139, 1122), 4);
    expectColor('bottom', '#454647', pixels.at(139, 1204), 4);
  });

  /** el531th-look.md, Labels and Colours. The pixel that differs most from the background counts. */
  test('the labels have their colours', async ({ page }) => {
    await openAtDrawingSize(page);
    const pixels = await Pixels.of(page);
    const labels: [name: string, left: number, top: number, right: number, bottom: number, color: string][] = [
      ['Calcseum', 95, 98, 255, 122, '#505050'],
      ['EL-531TH', 594, 445, 705, 463, '#6C6C6C'],
      ['OFF', 655, 494, 695, 510, '#D58725'],
      ['CA', 659, 663, 691, 680, '#D58725'],
      ['STAT VAR', 217, 735, 308, 752, '#D2D1CF'],
      ['ON/C', 641, 525, 708, 549, '#FF66AA'],
      ['ALPHA', 227, 769, 298, 788, '#6DC99C'],
      ['HOME', 89, 527, 161, 547, '#D2D1CF'],
      ['8', 262, 1138, 296, 1189, '#FFFFFF'],
      ['A', 150, 913, 168, 931, '#6DC99C'],
      ['RANDOM', 80, 1099, 154, 1116, '#D58725'],
    ];
    for (const [name, left, top, right, bottom, color] of labels) {
      expectColor(name, color, pixels.findFurthest(left - 3, top - 3, right + 3, bottom + 3), 6);
    }
  });

  /** el531th-look.md, On the keys and Beside the keys: the outer edges of some labels. */
  test('the labels are at their places and have their sizes', async ({ page }) => {
    await openAtDrawingSize(page);
    const pixels = await Pixels.of(page);
    const labels: [name: string, left: number, top: number, right: number, bottom: number][] = [
      ['Calcseum', 95.6, 98.6, 254.4, 121.4],
      ['HOME', 89, 527, 161, 547],
      ['MODE', 639, 696.7, 711, 717],
      ['DRG', 648, 860, 702, 880],
      ['( ', 548, 1143, 561, 1184],
      ['=', 592, 1493, 634, 1516],
      ['RESET', 631, 770.8, 692, 786.5],
      ['MDF', 86, 1441.7, 131, 1457.4],
    ];
    for (const [name, left, top, right, bottom] of labels) {
      expectNear(name, pixels.findDrawing(left - 3, top - 3, right + 3, bottom + 3, 40), { left, top, right, bottom });
    }
  });

  /** el531th-look.md, Drawing area: the case fills the area, but not its round corners. A pixel is a unit there. */
  test('the corners of the case are round', async ({ page }) => {
    await openAtDrawingSize(page);
    const findPart = (x: number, y: number) =>
      findCode(page).evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName, [x, y] as const);
    for (const [x, y] of [[1, 1], [798, 1], [1, 1608], [798, 1608]] as const) {
      expect(await findPart(x, y), `${x}, ${y}`).toBe('svg');
    }

    for (const [x, y] of [[400, 1], [1, 800], [798, 800], [400, 1608], [30, 40], [770, 1570]] as const) {
      expect(await findPart(x, y), `${x}, ${y}`).toBe('path');
    }
  });

  /** el531th-look.md, Keys, own choice: a pressed key moves down by 3 and gets darker. */
  test('a pressed key looks pressed', async ({ page }) => {
    await openAtDrawingSize(page);
    const free = [360, 560] as const; // On ▲, beside its triangle
    const edge = [401, 540] as const; // Its upper edge, which moves away
    const before = await Pixels.of(page);
    const presses: [() => Promise<void>, () => Promise<void>][] = [
      [() => page.keyboard.down('ArrowUp'), () => page.keyboard.up('ArrowUp')],
      [() => page.mouse.down(), () => page.mouse.up()],
    ];
    await findKey(page, 'Up').hover();
    for (const [press, release] of presses) {
      await press();
      await expect(findKey(page, 'Up')).toHaveAttribute('data-down', 'true');
      const down = await Pixels.of(page);
      expect(down.at(...free)[0]).toBeLessThan(before.at(...free)[0] - 40);
      expect(down.at(...edge)[0]).toBeLessThan(50);

      await release();
      await expect(findKey(page, 'Up')).toHaveAttribute('data-down', 'false');
      const after = await Pixels.of(page);
      expect(after.at(...free)).toEqual(before.at(...free));
      expect(after.at(...edge)).toEqual(before.at(...edge));
    }
  });

  /** el531th-look.md, Display: unlit segments are invisible. */
  test('at the start, only DEG and 0. are lit', async ({ page }) => {
    await openAtDrawingSize(page);
    await expectDisplay(page, startText);
    const pixels = await Pixels.of(page);
    const lcd = (left: number, top: number, right: number, bottom: number) =>
      findInLcd(pixels, left, top, right, bottom);
    expect(lcd(12, 34, 600, 100), 'upper line').toBeUndefined();
    expect(lcd(12, 104, 490, 200), 'other digits').toBeUndefined();
    expect(lcd(12, 10, 340, 32), 'signs before DEG').toBeUndefined();
    expectNear('DEG', lcd(340, 10, 620, 32), { left: 348, top: 16, right: 384, bottom: 29 });
  });

  /** The display alone, which shows each content. */
  test.describe('display', () => {
    async function openDisplay(page: Page): Promise<void> {
      const server = `http://127.0.0.1:${modelsPort}`;
      const entry = {
        name: 'Display', year: '2010s', url: `${server}/el-531th/test-display/`, width: 800, height: 1610, startHeight: 790,
      };
      await page.route('**/models.json', (route) => route.fulfill({ json: { ownServers: [server], models: [entry] } }));
      await page.goto('/'); // The first one by name is shown, because the HP-35 is missing.
      await expect(page.locator('footer strong')).toHaveText('Display');
      await expect(page.locator('iframe')).toBeVisible();
      await enlarge(page);
      expect(await model(page).locator('svg').boundingBox()).toEqual(area);
    }

    const empty: El531thDisplay = { equation: '', cursorPlace: null, cursorForm: 'Insert', number: '', exponent: '', signs: 0 };

    async function show(page: Page, content: Partial<El531thDisplay>): Promise<Pixels> {
      const text = JSON.stringify(content);
      await sendKey(page, 'keydown', text, '');
      await expect(model(page).locator('svg')).toHaveAttribute('data-content', text);
      return Pixels.of(page);
    }

    /** el531th-look.md, Display, Signs. */
    test('each sign is at its place', async ({ page }) => {
      await openDisplay(page);
      const signs: [DisplaySign, number, number, number, number][] = [
        ['SecondFunction', 74, 16, 116, 29], ['Hyperbolic', 130, 16, 164, 29], ['Alpha', 165.5, 16, 225, 29],
        ['Fix', 239, 16, 266, 29], ['Sci', 268, 16, 296, 29], ['Eng', 299, 16, 334, 29], ['Deg', 348, 16, 384, 29],
        ['Rad', 386, 16, 423, 29], ['Grad', 372, 16, 423, 29], ['Statistics', 535, 12, 588, 30], ['Memory', 599, 12, 617, 30],
        ['MoreLeft', 10, 36, 36, 51], ['MoreRight', 590, 36, 616, 51], ['MoreAbove', 10, 59, 36, 69],
        ['MoreBelow', 10, 77, 36, 87],
      ];
      for (const [sign, left, top, right, bottom] of signs) {
        const pixels = await show(page, { signs: DisplaySigns[sign] });
        expectNear(sign, findInLcd(pixels, 6, 8, 622, 100), { left, top, right, bottom });
      }

      // All signs together, as text for screen readers.
      await show(page, { ...empty, signs: signs.reduce((all, [sign]) => all | DisplaySigns[sign], 0) });
      await expect(model(page).locator('g[role=img]')).toHaveAttribute(
        'aria-label', '2ndF HYP ALPHA FIX SCI ENG DEG RAD GRAD STAT M ← → ▲ ▼ |  | ',
      );
    });

    /** el531th-look.md, Upper line: the first and the last place, and the triangle of the cursor. */
    test('the upper line has 12 places of dots', async ({ page }) => {
      await openDisplay(page);
      for (const [place, left] of [[0, 43], [11, 43 + 11 * 44.87]] as const) {
        const pixels = await show(page, { equation: `${' '.repeat(place)}E` });
        expectNear(`E at ${place}`, findInLcd(pixels, 6, 32, 622, 100), {
          left, top: 35, right: left + 6 * 0.45 + 4 * 7.28 + 7.2, bottom: 94.7,
        });
      }

      const pixels = await show(page, { equation: '1', cursorPlace: 0, cursorForm: 'Insert' });
      const middle = 43 + (4 * 7.28 + 7.2) / 2;
      expectNear('triangle', findInLcd(pixels, 6, 95, 622, 102), { left: middle - 8, top: 95, right: middle + 8, bottom: 99 });
      await expect(model(page).locator('g[role=img]')).toHaveAttribute('aria-label', ' | 1 | ');
    });

    /** el531th-look.md, Lower line. */
    test('the digits of the lower line are slanted and have their places', async ({ page }) => {
      await openDisplay(page);
      const slant = 42.5 * Math.tan((6 * Math.PI) / 180);
      for (const [number, middle] of [['8', 518], [`8${' '.repeat(9)}`, 69.5]] as const) {
        const pixels = await show(page, { number });
        expectNear(`8 at ${middle}`, findInLcd(pixels, 6, 102, 545, 204), {
          left: middle - 17 - slant, top: 109, right: middle + 17 + slant, bottom: 194,
        });
      }

      let pixels = await show(page, { number: '-8888888888' });
      expectNear('sign before 10 digits', findInLcd(pixels, 4, 102, 44, 204), { left: 10, top: 146, right: 37, bottom: 154 });

      pixels = await show(page, { number: '8.' });
      expectNear('decimal point', findInLcd(pixels, 534, 180, 560, 204), { left: 536, top: 189, right: 543, bottom: 199 });
    });

    /** el531th-look.md, Lower line: the exponent and ×10. */
    test('the exponent stands at the right with ×10', async ({ page }) => {
      await openDisplay(page);
      const pixels = await show(page, { number: '1.', exponent: '-8' });
      expectNear('digit', findInLcd(pixels, 585, 102, 622, 150), { left: 595, top: 107.5, right: 615, bottom: 147 });
      expectNear('sign', findInLcd(pixels, 545, 118, 570, 135), { left: 551, top: 124, right: 563, bottom: 129 });
      expectNear('×10', findInLcd(pixels, 545, 152, 590, 180), { left: 549, top: 156, right: 584, bottom: 176 });
      await expect(model(page).locator('g[role=img]')).toHaveAttribute('aria-label', ' |  | 1. ×10^-8');
    });
  });
});

/** The edges of what is drawn in an area of the LCD, from its upper left corner. */
function findInLcd(pixels: Pixels, left: number, top: number, right: number, bottom: number): Edges | undefined {
  const edges = pixels.findDrawing(86 + left, 203 + top, 86 + right, 203 + bottom, 40);
  return edges && { left: edges.left - 86, top: edges.top - 203, right: edges.right - 86, bottom: edges.bottom - 203 };
}

type Color = [red: number, green: number, blue: number];

interface Edges {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function expectNear(name: string, actual: Edges | undefined, expected: Edges): void {
  const isNear = actual !== undefined
    && (['left', 'top', 'right', 'bottom'] as const).every((side) => Math.abs(actual[side] - expected[side]) <= 2);
  expect(isNear, `${name}: ${JSON.stringify(actual)} instead of ${JSON.stringify(expected)}`).toBe(true);
}

function expectColor(name: string, expected: string, actual: Color, tolerance = 2): void {
  const parts = [1, 3, 5].map((start) => parseInt(expected.slice(start, start + 2), 16));
  const isNear = parts.every((part, i) => Math.abs(part - actual[i]!) <= tolerance);
  expect(isNear, `${name}: ${actual} instead of ${parts}`).toBe(true);
}

/** The pixels of the drawing. */
class Pixels {
  readonly #image: PNG;

  private constructor(image: PNG) {
    this.#image = image;
  }

  static async of(page: Page): Promise<Pixels> {
    return new Pixels(PNG.sync.read(await page.screenshot({ clip: { x: 35, y: 52, width: 800, height: 1610 } })));
  }

  at(x: number, y: number): Color {
    const start = (Math.floor(y) * this.#image.width + Math.floor(x)) * 4;
    const { data } = this.#image;
    return [data[start]!, data[start + 1]!, data[start + 2]!];
  }

  /** The colour in the area that differs most in brightness from its upper left corner. */
  findFurthest(left: number, top: number, right: number, bottom: number): Color {
    const background = this.at(left, top)[1];
    let furthest = this.at(left, top);
    for (let y = Math.floor(top); y < bottom; y++) {
      for (let x = Math.floor(left); x < right; x++) {
        const color = this.at(x, y);
        if (Math.abs(color[1] - background) > Math.abs(furthest[1] - background)) {
          furthest = color;
        }
      }
    }

    return furthest;
  }

  /** The edges of all pixels in the area that differ in brightness from its upper left corner. */
  findDrawing(left: number, top: number, right: number, bottom: number, difference: number): Edges | undefined {
    const background = this.at(Math.ceil(left), Math.ceil(top))[1];
    let edges: Edges | undefined;
    for (let y = Math.ceil(top); y < bottom; y++) {
      for (let x = Math.ceil(left); x < right; x++) {
        if (Math.abs(this.at(x, y)[1] - background) > difference) {
          edges ??= { left: x, top: y, right: x + 1, bottom: y + 1 };
          edges = {
            left: Math.min(edges.left, x), top: edges.top, right: Math.max(edges.right, x + 1), bottom: y + 1,
          };
        }
      }
    }

    return edges;
  }
}
