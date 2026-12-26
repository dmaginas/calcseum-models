import { expect, type Page, test } from '@playwright/test';
import { PNG } from 'pngjs';
import { modelsPort } from '../../tests/ports.ts';
import { type Mg880Key, mg880Keys } from './key';
import { click, drawing, expectDisplay, findKey, label, model, open, position, sendKey } from './page';

/**
 * The size of the drawing in windows, and the drawing itself compared with the measurements in mg880-look.md. The numbers are
 * those of LookTests.cs of the desktop app.
 */

/** REQ-08, REQ-30, REQ-31 */
for (const [width, height, expected] of [[360, 640], [1024, 600], [1920, 1080, 558]] as const) {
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

    expect(calculator.width / calculator.height).toBeCloseTo(680 / 1140, 2);
    expect(calculator.height).toBeLessThanOrEqual(558.1);
    expect(calculator.height).toBeGreaterThan(Math.min(height, 900) * 0.6);
    expect(card.y).toBeGreaterThanOrEqual(calculator.y + calculator.height);
    await expect(label(page)).toHaveText(/Casio MG-880\s*1980/);
    if (expected) {
      expect(calculator.height).toBeCloseTo(expected, 1);
    }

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

  // The calculator is then 1140 pixels high, so that a pixel is a unit of the drawing.
  test.use({ viewport: { width: 750, height: 1268 } });

  const enlarge = (page: Page) => page.addStyleTag({ content: 'main { --start-height: 1140px !important; }' });

  async function openAtDrawingSize(page: Page): Promise<void> {
    await open(page);
    await enlarge(page);
    expect(await drawing(page).boundingBox()).toEqual({ x: 35, y: 52, width: 680, height: 1140 });
  }

  /** mg880-look.md, Keys. */
  test('the keys are where the measurements say', async ({ page }) => {
    await openAtDrawingSize(page);
    const rows: [y: number, height: number, keys: (Mg880Key | undefined)[]][] = [
      [609.5, 65, [undefined, undefined, 'MR', 'M-', 'M+']],
      [720.5, 75, ['GAME', '7', '8', '9', '÷']],
      [831.5, 75, ['%', '4', '5', '6', '×']],
      [942.5, 75, ['C', '1', '2', '3', '-']],
      [1053, 75, ['AC', '0', '.', '=', '+']],
    ];
    await expect(model(page).locator('[data-key]')).toHaveCount(23);
    for (const [y, height, keys] of rows) {
      for (const [column, key] of keys.entries()) {
        if (key) {
          const x = [98, 219, 340, 461, 582][column]!;
          expect(await findFrame(page, key), key).toEqual({ x: x - 48, y: y - height / 2, width: 96, height });
        }
      }
    }
  });

  /** mg880-look.md, Colours, at a free spot of each part. The lines of the brushed front change it a little. */
  test('each part has its colour', async ({ page }) => {
    await openAtDrawingSize(page);
    const pixels = await Pixels.of(page);
    const parts: [name: string, x: number, y: number, color: string][] = [
      ['black edge at the top', 340, 5, '#22221E'],
      ['black edge at the bottom', 340, 1135, '#22221E'],
      ['front', 500, 550, '#C8CAC7'],
      ['light strip at the left', 12, 700, '#E9EAE6'],
      ['light strip at the right', 667, 700, '#E9EAE6'],
      ['panel around the display', 340, 35, '#B4B6AF'],
      ['bezel', 340, 53, '#191A16'],
      ['grey frame', 340, 74, '#6E776F'],
      ['LCD', 130, 160, '#A3A88F'],
      ['thin line', 340, 301, '#2A2B2A'],
      ['brown stripe', 340, 438, '#7A7458'],
      ['oval OFF', 67, 474, '#7A7458'],
      ['oval of the melody mode', 156, 474, '#E04E0A'],
      ['oval CAL', 246, 474, '#40609A'],
      ['oval of the melody mode, below', 156, 510, '#E04E0A'],
      ['slot', 120, 610, '#22221E'],
      ['foot of the badge', 575, 407, '#40609A'],
      ['left note', 555, 377, '#E04E0A'],
      ['right note', 591, 371, '#E04E0A'],
      ['left edge of the front', 0, 700, '#A3A5A2'],
      ['right edge of the front', 679, 700, '#A3A5A2'],
      ['square at a line of the switch', 132, 561, '#2A2B2A'],
      ['head of the melody sign', 154, 504, '#F2F2EE'],
      ['slider', 173, 610, '#3A3933'],
      ['ridge of the slider', 182, 610, '#8A8C86'],
      ['point of 0.', 541, 188, '#1E231F'],
      ['upper bar of the 0', 524, 134, '#1E231F'],
    ];
    for (const [name, x, y, color] of parts) {
      expectColor(name, color, pixels.at(x, y), 5);
    }
  });

  /** mg880-look.md, Keys and Colours. */
  test('each key has its colours', async ({ page }) => {
    await openAtDrawingSize(page);
    const pixels = await Pixels.of(page);
    for (const key of mg880Keys) {
      const { x, y, width, height } = await findFrame(page, key);
      const middle = Math.floor(y + height / 2);
      const [cap, edge] = key === 'GAME' ? ['#3C6CC0', '#6D93D6'] : ['#5C5B52', '#7D7C72'];
      expectColor(`${key}, cap`, cap!, pixels.at(x + 13, middle));
      expectColor(`${key}, frame at the left`, '#22221E', pixels.at(x + 3, middle));
      expectColor(`${key}, frame at the right`, '#22221E', pixels.at(x + width - 4, middle));
      expectColor(`${key}, lighter edge`, edge!, pixels.at(x + 7, middle));
      expectColor(`${key}, label`, '#F2F2EE', pixels.findFurthest(x + 12, y + 12, x + width - 12, y + height - 12));
    }
  });

  /**
   * mg880-look.md, Colours. These strokes are too thin to fill a pixel for certain, so the pixel that differs most from the
   * background counts, and it may still contain a little of it.
   */
  test('the thin strokes have their colours', async ({ page }) => {
    await openAtDrawingSize(page);
    const pixels = await Pixels.of(page);
    const strokes: [name: string, x: number, y: number, width: number, height: number, color: string, tolerance?: number][] = [
      ['GAME beside CAL', 291, 487, 55, 18, '#7483A0'],
      ['outline of the panel', 26, 150, 8, 4, '#6F716C', 18], // 1.5 wide on the edge between two pixels
      ['OFF', 48, 487, 38, 18, '#F2F2EE'],
      ['CAL', 226, 487, 40, 18, '#F2F2EE'],
      ['GAME in the badge', 537, 393, 79, 14, '#F2F2EE'],
      ['Calcseum', 48, 358, 127, 27, '#2A2B2A'],
      ['MG-880', 423, 362, 76, 20, '#2A2B2A'],
      ['ELECTRONIC CALCULATOR', 179, 363, 222, 18, '#2A2B2A'],
      ['AUTO POWER-OFF', 475, 488, 153, 18, '#2A2B2A'],
      ['MELODY', 62, 653, 72, 18, '#2A2B2A'],
    ];
    for (const [name, x, y, width, height, color, tolerance = 4] of strokes) {
      expectColor(name, color, pixels.findFurthest(x, y, x + width, y + height), tolerance);
    }
  });

  /** mg880-look.md, Front labels, Switch, and Keys. */
  test('each label of the front is at its place and has its size', async ({ page }) => {
    await openAtDrawingSize(page);
    const pixels = await Pixels.of(page);
    const labels: [name: string, left: number, top: number, right: number, bottom: number][] = [
      ['Calcseum', 51, 361, 172, 382],
      ['ELECTRONIC CALCULATOR', 182, 366, 398, 378],
      ['upright line', 411, 364, 413, 380],
      ['MG-880', 426, 365, 496, 379],
      ['GAME in the badge', 540, 394.5, 613, 405.5],
      ['OFF', 51, 490, 83, 502],
      ['melody sign', 148, 483, 166, 509],
      ['CAL', 229, 490, 263, 502],
      ['GAME beside CAL', 294, 490, 343, 502],
      ['AUTO POWER-OFF', 478, 491, 625, 503],
      ['MELODY', 65.5, 656, 130.5, 668],
      ['GAME', 73.5, 762, 122.5, 774],
      ['Si above 7', 212, 665, 226, 677],
      ['Do above 8', 329.5, 665, 350.5, 677],
      ['Re above 9', 451, 665, 471, 677],
      ['Fa above 4', 210.5, 776, 227.5, 788],
      ['Sol above 5', 328, 776, 352, 788],
      ['La above 6', 452.5, 776, 469.5, 788],
      ['Do above 1', 208.5, 886, 229.5, 898],
      ['Re above 2', 330, 886, 350, 898],
      ['Mi above 3', 452.5, 886, 469.5, 898],
      ['Si above 0', 212, 997, 226, 1009],
      ['La above the point', 331.5, 988, 348.5, 1000],
      ['ON', 86, 1095, 110, 1107],
      ['AIM', 325.5, 1095, 354.5, 1107],
      ['FIRE', 566, 1095, 598, 1107],
    ];
    for (const [name, left, top, right, bottom] of labels) {
      expectNear(name, pixels.findDrawing(left - 3, top - 3, right + 3, bottom + 3, 25), { left, top, right, bottom });
    }
  });

  /** mg880-look.md, Keys. */
  test('each label of a key is in its centre and has its size', async ({ page }) => {
    await openAtDrawingSize(page);
    const pixels = await Pixels.of(page);
    const sizes: Record<Mg880Key, [width: number, height: number]> = {
      '0': [30, 27], '1': [9, 27], '2': [30, 27], '3': [30, 27], '4': [30, 27], '5': [30, 27], '6': [30, 27], '7': [30, 27],
      '8': [30, 27], '9': [30, 27], MR: [58, 22], 'M-': [58, 22], 'M+': [58, 22], AC: [44, 27], C: [28, 27], '%': [40, 26],
      '÷': [37, 28], '×': [28, 28], '-': [33, 4.5], '=': [33, 18], '+': [35, 28], '.': [6, 6], GAME: [27, 27],
    };
    for (const key of mg880Keys) {
      const frame = await findFrame(page, key);
      const [x, y] = [frame.x + frame.width / 2, frame.y + frame.height / 2];
      const [width, height] = sizes[key];
      const actual = pixels.findDrawing(frame.x + 10, frame.y + 10, frame.x + frame.width - 10, frame.y + frame.height - 10, 50);
      expectNear(key, actual, { left: x - width / 2, top: y - height / 2, right: x + width / 2, bottom: y + height / 2 });
    }
  });

  /** mg880-look.md, Keys: around the blue key, AIM, and FIRE, interrupted nowhere. */
  test('the thin blue frames are closed', async ({ page }) => {
    await openAtDrawingSize(page);
    const pixels = await Pixels.of(page);
    for (const [left, top, right, bottom] of [[43, 672, 153, 779], [285, 1004, 395, 1112], [527, 1004, 637, 1112]] as const) {
      for (let x = left; x < right; x++) {
        expectColor(`${x}, ${top}`, '#40609A', pixels.at(x, top));
        expectColor(`${x}, ${bottom - 1}`, '#40609A', pixels.at(x, bottom - 1));
      }

      for (let y = top; y < bottom; y++) {
        expectColor(`${left}, ${y}`, '#40609A', pixels.at(left, y));
        expectColor(`${right - 1}, ${y}`, '#40609A', pixels.at(right - 1, y));
      }
    }
  });

  /** mg880-look.md, Drawing area: the case fills the area, but not its round corners. */
  test('the corners of the case are round', async ({ page }) => {
    await openAtDrawingSize(page);
    const pixels = await Pixels.of(page);
    const isCase = (x: number, y: number) => pixels.at(x, y)[0] < 0x40;
    for (const [x, inside] of [[0, 5], [679, 674]] as const) {
      for (const [y, insideY] of [[0, 5], [1139, 1134]] as const) {
        expect(isCase(x, y), `${x}, ${y}`).toBe(false);
        expect(isCase(inside, insideY), `${inside}, ${insideY}`).toBe(true);
      }
    }
  });

  /** mg880-look.md, Keys, own choice: the cap of a pressed key moves down and gets darker. */
  test('a pressed key looks pressed', async ({ page }) => {
    await openAtDrawingSize(page);
    const free = [190, 740] as const; // On the key 7, beside its label
    const edge = [219, 691] as const; // Its upper edge, which moves away
    const before = await Pixels.of(page);
    const presses: [() => Promise<void>, () => Promise<void>][] = [
      [() => page.keyboard.down('7'), () => page.keyboard.up('7')],
      [() => page.mouse.down(), () => page.mouse.up()],
    ];
    await findKey(page, '7').hover();
    for (const [press, release] of presses) {
      await press();
      await expect(findKey(page, '7')).toHaveAttribute('data-down', 'true');
      const down = await Pixels.of(page);
      expect(down.at(...free)[0]).toBeLessThan(before.at(...free)[0] - 15);
      expect(down.at(...edge)[0]).toBeLessThan(50);

      await release();
      await expect(findKey(page, '7')).toHaveAttribute('data-down', 'false');
      const after = await Pixels.of(page);
      expect(after.at(...free)).toEqual(before.at(...free));
      expect(after.at(...edge)).toEqual(before.at(...edge));
    }
  });

  /** mg880-look.md, Switch. The slider beside its ridge, where it is only in one position, and the ridge. */
  test('the slider is at the position of the switch', async ({ page }) => {
    await openAtDrawingSize(page);
    const readSlider = async () => {
      const pixels = await Pixels.of(page);
      return [
        [122, 152, 192].map((x) => pixels.at(x, 610)[0] > 45),
        [132, 157, 182].map((x) => pixels.at(x, 610)[0] > 120),
      ];
    };
    expect(await readSlider()).toEqual(Array(2).fill([false, false, true]));
    await position(page, 'Melody').click();
    await expect(position(page, 'Melody')).toHaveAttribute('aria-checked', 'true');
    expect(await readSlider()).toEqual([[false, true, false], [false, true, false]]);
    await position(page, 'OFF').click();
    await expectDisplay(page, '');
    expect(await readSlider()).toEqual(Array(2).fill([true, false, false]));
  });

  /** mg880-look.md, Display: unlit segments are invisible, and OFF leaves the LCD empty. */
  test('the switched off display is empty', async ({ page }) => {
    await openAtDrawingSize(page);
    const findDrawing = async () => (await Pixels.of(page)).findDrawing(118, 90, 562, 203, 3);
    await click(page, '5', 'M+');
    await expectDisplay(page, 'M 5.');
    expect(await findDrawing()).toBeDefined();
    await position(page, 'OFF').click();
    await expectDisplay(page, '');
    expect(await findDrawing()).toBeUndefined();
  });

  /** The display alone, which shows each text. */
  test.describe('display', () => {
    async function openDisplay(page: Page): Promise<void> {
      const server = `http://127.0.0.1:${modelsPort}`;
      const entry = {
        name: 'Display', year: '1980', url: `${server}/mg-880/test-display/`, width: 680, height: 1140, startHeight: 558,
      };
      await page.route('**/models.json', (route) => route.fulfill({ json: { ownServers: [server], models: [entry] } }));
      await page.goto('/'); // The first one by name is shown, because the HP-35 is missing.
      await expect(page.locator('footer strong')).toHaveText('Display');
      await expect(page.locator('iframe')).toBeVisible();
      await enlarge(page);
      expect(await model(page).locator('svg').boundingBox()).toEqual({ x: 35, y: 52, width: 680, height: 1140 });
    }

    async function show(page: Page, content: string): Promise<Pixels> {
      await sendKey(page, 'keydown', content, '');
      await expect(model(page).locator('svg')).toHaveAttribute('data-content', content);
      return Pixels.of(page);
    }

    /**
     * mg880-look.md, Display: a at the top, b and c on the right, d at the bottom, e and f on the left, g in the middle. The
     * bars of `≡` and `=`: mg880-behaviour.md, Game.
     */
    const segments: [text: string, lit: string][] = [
      ['0', 'abcdef'], ['1', 'bc'], ['2', 'abdeg'], ['3', 'abcdg'], ['4', 'bcfg'], ['5', 'acdfg'], ['6', 'acdefg'],
      ['7', 'abcf'], ['8', 'abcdefg'], ['9', 'abcdfg'], ['E', 'adefg'], ['n', 'ceg'], ['≡', 'adg'], ['=', 'dg'], ['-', 'g'],
      [' ', ''], [' .', '.'], ['8.', '.abcdefg'],
    ];

    /** The middle of each segment, from the measures of a digit: 36 wide with its slant, 61 high from y 131. */
    function readSegments(pixels: Pixels, position: number): string {
      const center = 194 + 47.2 * position;
      const points: [string, number, number][] = [
        ['a', 0, 134.5], ['b', 10.2, 147], ['c', 10.2, 176], ['d', 0, 188.5], ['e', -10.2, 176], ['f', -10.2, 147], ['g', 0, 161.5],
      ];
      const isLit = (x: number, y: number) => pixels.at(x, y)[0] < 80;
      return (isLit(center + 17, 188) ? '.' : '') + points
        .filter(([, x, y]) => isLit(center + x + (161.5 - y) * Math.tan((8 * Math.PI) / 180), y))
        .map(([name]) => name)
        .join('');
    }

    test('each character lights its segments at each position', async ({ page }) => {
      await openDisplay(page);
      for (const [text, lit] of segments) {
        const pixels = await show(page, text.repeat(8));
        for (let i = 0; i < 8; i++) {
          expect(readSegments(pixels, i), `${text} at ${i}`).toBe(lit);
        }
      }

      for (let i = 0; i < 8; i++) {
        const pixels = await show(page, `${' '.repeat(i)}8.`);
        const expected = Array.from({ length: 8 }, (_, other) => (other === i ? '.abcdefg' : ''));
        expect(expected.map((_, other) => readSegments(pixels, other))).toEqual(expected);
      }
    });

    test('the digits are slanted and have their size', async ({ page }) => {
      await openDisplay(page);
      for (const [i, center] of [[0, 194], [7, 524]] as const) {
        const pixels = await show(page, `${' '.repeat(i)}8`);
        const digit = pixels.findDrawing(116, 126, 564, 204, 60);
        expectNear(`digit ${i}`, digit, { left: center - 18, top: 131, right: center + 18, bottom: 192 });

        // From the middle of the upper bar to that of the lower one.
        const findMiddle = (y: number) => {
          const { left, right } = pixels.findDrawing(center - 22, y, center + 22, y + 1, 60)!;
          return (left + right) / 2;
        };
        expect(Math.abs(findMiddle(132) - findMiddle(190) - 58 * Math.tan((8 * Math.PI) / 180))).toBeLessThanOrEqual(1.5);
      }
    });

    test('each sign is above the digits', async ({ page }) => {
      await openDisplay(page);
      const row = [116, 95, 564, 129, 60] as const;
      expect((await show(page, '88888888')).findDrawing(...row)).toBeUndefined();
      for (const [sign, left, right] of [['GAME OVER', 163, 318], ['M', 390, 410], ['K', 461.5, 478.5]] as const) {
        const pixels = await show(page, `88888888|${sign}`);
        await expect(model(page).locator('g[role=img]')).toHaveAttribute('aria-label', `${sign} 88888888`);
        expectNear(sign, pixels.findDrawing(...row), { left, top: 99, right, bottom: 119 });
      }
    });
  });
});

/** The frame of a key in the drawing. */
function findFrame(page: Page, key: Mg880Key) {
  return findKey(page, key).locator('rect').first().evaluate((element) => {
    const { x, y, width, height } = (element as unknown as SVGRectElement).getBBox();
    return { x, y, width, height };
  });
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
    return new Pixels(PNG.sync.read(await page.screenshot({ clip: { x: 35, y: 52, width: 680, height: 1140 } })));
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
