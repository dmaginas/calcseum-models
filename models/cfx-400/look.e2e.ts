import { expect, type Page, test } from '@playwright/test';
import { PNG } from 'pngjs';
import { drawingSize, origin } from './drawing';
import type { Cfx400Key } from './key';
import { clickAt, downKeys, drawing, expectDisplay, findCode, model, open, openWithClock } from './page';

/**
 * The size of the watch in windows, and its drawing compared with cfx400-look.md. The checks and their numbers are those of
 * LookTests.cs of the desktop plugin; the places of the labels and segments are checked in the unit tests of the drawing.
 */

test.use({ timezoneId: 'UTC' });

/** REQ-20: the whole watch, in proportion, and at most as high as the desktop app at its start. */
for (const [width, height] of [[360, 640], [1920, 1080]] as const) {
  test(`the watch fits into ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    const box = (await drawing(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
    expect(box.width / box.height).toBeCloseTo(drawingSize.width / drawingSize.height, 2);
    expect(box.height).toBeLessThanOrEqual(600.1);
    expect(box.width).toBeGreaterThan(Math.min(width, 542) * 0.85);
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

/** REQ-20: a press counts on the keys and buttons only, and beside a button up to 20 inside the case (own choice). */
test('only keys and buttons take a click', async ({ page }) => {
  await open(page);
  const places: [x: number, y: number, key?: Cfx400Key][] = [
    [170, 5], [170, 100], [100, 30], [46, 60], [170, 202], [170, 230],
    [67, 262, 'Digit7'], [273, 377, 'Add'], [-5, 60, 'B'], [-15, 145, 'C'], [10, 145, 'C'], [355, 62, 'L'], [355, 150, 'A'],
  ];
  await findCode(page).evaluate(() => {
    const pressed: string[] = [];
    Object.assign(window, { pressed });
    new MutationObserver((changes) => {
      for (const { target } of changes) {
        const { key, down } = (target as SVGElement).dataset;
        if (down === 'true') {
          pressed.push(key!);
        }
      }
    }).observe(document.body, { subtree: true, attributeFilter: ['data-down'] });
  });
  for (const [x, y] of places) {
    await clickAt(page, x, y);
    await expect(downKeys(page)).toHaveCount(0);
  }

  const pressed = await findCode(page).evaluate(() => (window as unknown as { pressed: string[] }).pressed);
  expect(pressed).toEqual(places.flatMap(([, , key]) => key ?? []));
});

test.describe('drawing', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'The pixels are compared only in Chromium');

  // The watch is then 1275 pixels high, so that a unit of the drawing has 3 pixels and each line at least 3.
  test.use({ viewport: { width: 1300, height: 1450 } });

  const enlarge = (page: Page) => page.addStyleTag({ content: 'main { --start-height: 1275px !important; }' });

  /** Reads the colours of the window now, at places in the units of cfx400-look.md. */
  async function readPixels(page: Page): Promise<(x: number, y: number) => string> {
    const box = (await drawing(page).boundingBox())!;
    const scale = box.width / drawingSize.width;
    expect(scale).toBeCloseTo(3, 1);
    const image = PNG.sync.read(await page.screenshot());
    return (x, y) => {
      const start = (Math.floor(box.y + y * scale) * image.width + Math.floor(box.x + (x + origin) * scale)) * 4;
      return `#${image.data.toString('hex', start, start + 3).toUpperCase()}`;
    };
  }

  const toRgb = (color: string) => [1, 3, 5].map((start) => Number.parseInt(color.slice(start, start + 2), 16));

  function expectColor(name: string, actual: string, expected: string): void {
    const isNear = toRgb(actual).every((part, i) => Math.abs(part - toRgb(expected)[i]!) <= 3);
    expect(isNear, `${name} is ${actual} and not ${expected}`).toBe(true);
  }

  const readGreen = (color: string) => toRgb(color)[1]!;

  /** cfx400-look.md, Colours, at a free spot of each part, x and y in its units. The places are those of LookTests.cs of Calcseum. */
  const partColors: readonly [x: number, y: number, color: string][] = [
    [170, 4, '#CFCFCA'], [10, 300, '#CFCFCA'], [170, 194, '#CFCFCA'], // Upper part, lower part, bar
    [170, 203, '#F2F2EE'], [170, 211.5, '#F2F2EE'], [170, 208.5, '#7E807C'], // Stripes of the bar, the line between them
    [170, 9.75, '#EDEDE8'], [170, 25, '#262624'], [170, 16.75, '#D8D8D0'], [32.75, 100, '#D8D8D0'], // Bevel, panel, silver line
    [65, 140, '#DADBC8'], [270, 45, '#CFCDB4'], // LCD, its indicator row
    [308, 53, '#7FD6CF'], [308, 82, '#F2F2EE'], [308, 113, '#7FD6CF'], [308, 142, '#E2A070'], // Colour strips
    [46, 43, '#F2F2EE'], [46, 149, '#F2F2EE'], [298, 44, '#F2F2EE'], [298, 153, '#F2F2EE'], // Squares
    [170, 229.5, '#A89F6A'], [23.5, 300, '#A89F6A'], [29.5, 300, '#2E302F'], [170, 239, '#2E302F'], // Rim, key panel
    [101.5, 277, '#B8B595'], [98, 281, '#B8B595'], [33, 300, '#B8B595'], [98, 277, '#2E302F'], // Grid, free spot of the key 7
    [-10, 145, '#C8C8C2'], [350, 62, '#C8C8C2'], [350, 150, '#C8C8C2'], [-4, 60, '#C8C8C2'], // Buttons
  ];

  /** Drawing area: nothing is drawn beside the bar, the buttons, and the round corners. */
  const freePlaces: readonly [x: number, y: number][] =
    [[4, 202], [336, 202], [-15, 100], [-6, 50], [355, 100], [1, 1], [339, 1], [2, 423], [338, 423]];

  test('each part has its colour, and beside the watch is the showcase', async ({ page }) => {
    await open(page);
    await enlarge(page);
    const at = await readPixels(page);
    for (const [x, y, color] of partColors) {
      expectColor(`${x}, ${y}`, at(x, y), color);
    }

    await findCode(page).addStyleTag({ content: 'svg * { visibility: hidden; }' });
    const showcase = await readPixels(page);
    for (const [x, y] of freePlaces) {
      expectColor(`${x}, ${y}`, at(x, y), showcase(x, y));
    }
  });

  /** REQ-20, own choice: a pressed cell gets lighter, a pressed button darker, and both are as before afterwards. */
  test('a pressed key looks pressed', async ({ page }) => {
    await openWithClock(page);
    await enlarge(page);
    const before = await readPixels(page);
    for (const [key, x, y, change] of [['7', 95, 277, 1], ['c', -10, 145, -1]] as const) {
      await page.keyboard.down(key);
      await expect(downKeys(page)).toHaveCount(1);
      const pressed = await readPixels(page);
      expect((readGreen(pressed(x, y)) - readGreen(before(x, y))) * change, key).toBeGreaterThan(15);
      await page.keyboard.up(key);
      await expect(downKeys(page)).toHaveCount(0);
      const after = await readPixels(page);
      expect(after(x, y)).toBe(before(x, y));
    }
  });

  /** REQ-16; cfx400-look.md, Colours, own choice: no source shows the colour of the light. */
  test('the light changes the colour of the display', async ({ page }) => {
    await openWithClock(page);
    await enlarge(page);
    await page.keyboard.down('l');
    await expectDisplay(page, 'TU 6-30 10:00 00:AM Light');
    const lit = await readPixels(page);
    expectColor('display', lit(65, 100), '#F5DC82');
    expectColor('indicator row', lit(65, 50), '#EACB68');
    await page.keyboard.up('l');
    await expectDisplay(page, 'TU 6-30 10:00 00:AM');
    const dark = await readPixels(page);
    expectColor('display', dark(65, 100), '#DADBC8');
    expectColor('indicator row', dark(65, 50), '#CFCDB4');
  });
});
