import { expect, type Page, test } from '@playwright/test';
import { type Mg880Key, mg880Keys } from './key';
import {
  choose, click, clickAt, display, drawing, expectDisplay, expectReady, findCode, findKey, focusModel, label, locate, model,
  open, position, type PositionName, sendKey, setHidden,
} from './page';

/** The numbers of the requirements are those of epic-web-version. */

/** REQ-18, REQ-30, REQ-46 */
test('the model appears in the position CAL, with its label and marked in the menu', async ({ page }) => {
  await open(page);
  await expect(position(page, 'CAL')).toHaveAttribute('aria-checked', 'true');
  await expect(position(page, 'OFF')).toHaveAttribute('aria-checked', 'false');
  await expect(label(page).locator('p')).toHaveText([
    'Casio MG-880 1980', 'Model by Dimos Maginas Version 1.1.0', /^http:\/\/127\.0\.0\.1:\d+\/mg-880\/$/,
  ]);

  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByRole('button', { name: 'Casio MG-880' })).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('li.engine')).toHaveText('Simulator');
});

/** INV-6. The numbers: CQ-1 p. 14. */
test('calculates without a request', async ({ page }) => {
  let requests = 0;
  page.on('request', () => requests++);
  await open(page);
  const before = requests;
  await click(page, '1', '2', '+', '3', '-', '4', '5', '.', '6', '×', '8', '9', '÷', '7', '=');
  await expectDisplay(page, '-389.0571');
  expect(requests).toBe(before);
});

/** REQ-09, REQ-10. The numbers: SL-880. */
test.describe('4 − 6 = is −2', () => {
  const keys = ['4', '-', '6', '='] as const;

  test('by mouse', async ({ page }) => {
    await open(page);
    await click(page, ...keys);
    await expectDisplay(page, '-2.');
  });

  test('by the computer keyboard', async ({ page }) => {
    await open(page);
    for (const key of ['4', '-', '6', 'Enter']) {
      await page.keyboard.press(key);
    }

    await expectDisplay(page, '-2.');
  });

  test.describe('by touch', () => {
    test.use({ hasTouch: true, viewport: { width: 360, height: 640 } });

    test('in a small window', async ({ page }) => {
      await open(page);
      for (const key of keys) {
        await findKey(page, key).tap();
      }

      await expectDisplay(page, '-2.');
      await expect(model(page).locator('[data-down=true]')).toHaveCount(0);
      expect(await drawing(page).evaluate((svg) => getComputedStyle(svg).touchAction)).toBe('manipulation');

      await position(page, 'Melody').tap();
      await expect(position(page, 'Melody')).toHaveAttribute('aria-checked', 'true');
      await expectDisplay(page, '-2.');

      await position(page, 'CAL').tap();
      await expect(position(page, 'CAL')).toHaveAttribute('aria-checked', 'true');
      const third = await locate(page, 157, 610); // The middle third of the slot
      await page.touchscreen.tap(third.x, third.y);
      await expect(position(page, 'Melody')).toHaveAttribute('aria-checked', 'true');
      await expect(model(page).locator('[data-part=slider]')).toHaveAttribute('x', '143');
      await expectDisplay(page, '-2.');

      await position(page, 'OFF').tap();
      await expectDisplay(page, '');
      await position(page, 'CAL').tap();
      await expectDisplay(page, '0.');
    });
  });
});

/** REQ-09 */
test('each key is down from the press of the mouse until its release', async ({ page }) => {
  await open(page);
  for (const key of mg880Keys) {
    await findKey(page, key).hover();
    await page.mouse.down();
    await expect(model(page).locator('[data-down=true]')).toHaveAttribute('data-key', key);
    await page.mouse.up();
    await expect(model(page).locator('[data-down=true]')).toHaveCount(0);
  }
});

test('a key counts when the mouse goes down, and goes up although the mouse left it', async ({ page }) => {
  await open(page);
  await findKey(page, '5').hover();
  await page.mouse.down();
  await expectDisplay(page, '5.');
  await page.mouse.move(5, 300);
  await page.mouse.up();
  await expect(findKey(page, '5')).toHaveAttribute('data-down', 'false');
});

test('the right mouse button does nothing', async ({ page }) => {
  await open(page);
  await findKey(page, '5').click({ button: 'right' });
  await position(page, 'OFF').click({ button: 'right' });
  await click(page, '4');
  await expectDisplay(page, '4.');
});

/** REQ-10. Own choice, mg880-behaviour.md, Computer keyboard. */
test('a held computer key counts once', async ({ page }) => {
  await open(page);
  await page.keyboard.down('5');
  await page.keyboard.down('5'); // Playwright marks it as a repetition, as the browsers do.
  await page.keyboard.down('5');
  await expect(findKey(page, '5')).toHaveAttribute('data-down', 'true');
  await expectDisplay(page, '5.');

  await page.keyboard.up('5');
  await page.keyboard.press('6');
  await expectDisplay(page, '56.');
});

test('a held computer key goes up when the window loses the focus', async ({ page }) => {
  await open(page);
  await sendKey(page, 'keydown', '5', 'Digit5');
  await expect(findKey(page, '5')).toHaveAttribute('data-down', 'true');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(findKey(page, '5')).toHaveAttribute('data-down', 'false');

  await sendKey(page, 'keydown', '5', 'Digit5', true);
  await sendKey(page, 'keyup', '5', 'Digit5');
  await sendKey(page, 'keydown', '6', 'Digit6');
  await expectDisplay(page, '56.');
});

/** REQ-18; mg880-look.md, Switch. */
test('the ovals and the thirds of the slot move the switch, and melody and CAL keep the number', async ({ page }) => {
  await open(page);
  await click(page, '7');
  const expectPosition = async (name: PositionName, text: string) => {
    await expect(position(page, name)).toHaveAttribute('aria-checked', 'true');
    await expect(model(page).locator('[aria-checked=true]')).toHaveCount(1);
    await expect(model(page).locator('[data-part=slider]')).toHaveAttribute('x', { OFF: '118', Melody: '143', CAL: '168' }[name]);
    await expectDisplay(page, text);
  };
  type Place = [x: number, y: number];
  const front: Place[] = [
    [100, 550], [200, 545], [67, 545], [112, 494], [27, 465], [60, 610], [230, 610], [300, 540], [340, 160],
  ];
  for (const [x, y] of front) {
    await clickAt(page, x, y);
    await expectPosition('CAL', '7.');
  }

  for (const [x, y] of [[246, 496], [177, 600]] as const) {
    await clickAt(page, x, y); // The current position changes nothing.
    await expectPosition('CAL', '7.');
  }

  // Firefox cuts the place of the mouse to whole pixels, so each one is 2 pixels away from the next third.
  const off: Place[] = [[67, 496], [30, 496], [112, 600], [137, 600]];
  const melody: Place[] = [[156.5, 496], [154, 504], [145, 600], [169, 638]];
  const calculator: Place[] = [[246, 496], [284, 496], [177, 600], [202, 580]];
  for (const i of off.keys()) {
    await clickAt(page, ...melody[i]!);
    await expectPosition('Melody', '7.');
    await clickAt(page, ...calculator[i]!);
    await expectPosition('CAL', '7.');
    await clickAt(page, ...off[i]!);
    await expectPosition('OFF', '');
    await click(page, '5');
    await expectPosition('OFF', '');
    await clickAt(page, ...melody[i]!);
    await expectPosition('Melody', '0.');
    await click(page, '7');
  }
});

/** REQ-18. Video A, 42 to 46 s; the other direction: own choice. */
test('a calculation goes on after a move between melody and CAL', async ({ page }) => {
  await open(page);
  await position(page, 'Melody').click();
  for (const name of ['CAL', 'Melody'] as const) {
    await click(page, '2', '+');
    await position(page, name).click();
    await click(page, '3', '=');
    await expectDisplay(page, '5.');
  }
});

/** REQ-04, REQ-18: on the return, the MG-880 starts again. */
test('after a change to another model and back, there are no earlier numbers', async ({ page }) => {
  await open(page);
  await click(page, '5', 'M+');
  await expectDisplay(page, 'M 5.');
  await choose(page, 'TI-Datamath');
  await expect(page.getByRole('group', { name: 'TI-Datamath' })).toBeVisible();
  await choose(page, 'Casio MG-880');
  await expectReady(page);
});

/** REQ-18, REQ-19 */
test.describe('game', () => {
  /** Video B, round 1: the first six invaders. The others are invented so that the hits are possible. */
  const videoB = '29622941191151913111111111111111';

  /** From now on, the time passes only in `pass`. */
  async function stopClock(page: Page): Promise<void> {
    await page.clock.pauseAt(60_000);
    await focusModel(page);
  }

  const read = async (page: Page) => (await display(page).getAttribute('aria-label'))!;

  const pass = (page: Page, milliseconds: number) => page.clock.runFor(milliseconds);

  async function waitFor(page: Page, condition: (text: string) => boolean): Promise<void> {
    let text = '';
    for (let time = 0; time < 60_000; time += 50) {
      text = await read(page);
      if (condition(text)) {
        return;
      }

      await pass(page, 50);
    }

    throw new Error(`This did not come within a minute. The display shows "${text}".`);
  }

  /** Presses a key and waits until the page shows what it did. */
  async function press(page: Page, key: string, expected: string): Promise<void> {
    await page.keyboard.press(key);
    await expectDisplay(page, expected);
  }

  /** The label has no dark positions at its ends, and in this game the last position is never empty after an invader. */
  const findPlace = (text: string, invader: string) => {
    const at = text.indexOf(invader, 2);
    return at < 0 ? 0 : text.length - at;
  };

  /** Waits until the left one of the equal invaders is at a place, counted from the right from 1, and hits it. */
  async function hitAt(page: Page, invader: string, place: number): Promise<void> {
    await waitFor(page, (text) => text.length === 8 && findPlace(text, invader) === place);
    for (let text = await read(page); text[0] !== invader; text = await read(page)) {
      await press(page, '.', `${'0123456789n0'['0123456789n'.indexOf(text[0]!) + 1]}${text.slice(1)}`);
    }

    await press(page, '+', ''); // Dark after the hit
    await waitFor(page, (text) => text !== '');
  }

  async function openGame(page: Page, digits: string): Promise<void> {
    await page.clock.install({ time: 0 });
    await open(page, digits);
    await stopClock(page);
  }

  /** Video B: the points 40 + 40 + 50 + 60 + 30, and the end of the game. */
  async function replayVideoB(page: Page): Promise<void> {
    await press(page, 'g', '000000');
    await waitFor(page, (text) => text === '16-30');
    await waitFor(page, (text) => text === '0≡     2');
    await waitFor(page, (text) => text === '0=     4');
    await hitAt(page, '4', 3);
    await hitAt(page, '9', 3);
    await hitAt(page, '5', 2);
    await hitAt(page, '9', 1);
    await waitFor(page, (text) => text === '000190');
    await hitAt(page, '3', 4);
    await waitFor(page, (text) => text === '3-  111n');
    await waitFor(page, (text) => text === 'GAME OVER 1-000220');
  }

  const readStored = (page: Page) => findCode(page).evaluate(() => localStorage.getItem('mg-880.high-score'));

  test('the replay of video B ends with 220, and the high score is there after a reload', async ({ page }) => {
    await openGame(page, videoB);
    await replayVideoB(page);
    expect(await readStored(page)).toBe('000220');

    await page.reload();
    await page.clock.runFor(1000); // Calcseum may ask the model again.
    await expectReady(page);
    await focusModel(page);
    await press(page, 'g', '000220');
  });

  test('without the storage, the high score stays until the page is closed, and no message comes', async ({ page }) => {
    const errors: Error[] = [];
    page.on('pageerror', (error) => errors.push(error));
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('refused', 'SecurityError');
        },
      });
    });
    await page.clock.install({ time: 0 });
    // Calcseum forgets the last model too, so the test chooses it.
    await page.route('**/models.json', async (route) => {
      const response = await route.fetch();
      const list = await response.json();
      const model = list.models.find(({ name }: { name: string }) => name === 'Casio MG-880');
      await route.fulfill({ response, json: { ...list, models: [{ ...model, url: `${model.url}?digits=${videoB}` }] } });
    });
    await page.goto('/');
    await expectReady(page); // It is the first model by name.
    await stopClock(page);
    await replayVideoB(page);
    await press(page, 'g', '000220');
    expect(errors).toEqual([]);
  });

  test('the game stands still while the page is hidden', async ({ page }) => {
    await openGame(page, '12');
    await press(page, 'g', '000000');
    await waitFor(page, (text) => text === '0≡     1');
    await setHidden(page, true);
    await pass(page, 10_000);
    await expectDisplay(page, '0≡     1');
    await setHidden(page, false);
    await pass(page, 100);
    await expectDisplay(page, '0≡     1'); // It does not catch up.
    await waitFor(page, (text) => text === '0≡    12');
  });

  test('after 2 s without a frame, the game advances by 0.1 s only', async ({ page }) => {
    await openGame(page, '12');
    await press(page, 'g', '000000');
    await waitFor(page, (text) => text === '0≡     1');
    await page.clock.fastForward(2000); // Each timer fires at most once.
    await expectDisplay(page, '0≡     1');
    await pass(page, 900);
    await expectDisplay(page, '0≡     1');
    await waitFor(page, (text) => text === '0≡    12');
  });

  test('OFF ends the game without a new high score', async ({ page }) => {
    await openGame(page, '0');
    await press(page, 'g', '000000');
    await waitFor(page, (text) => text === '0≡     0');
    await press(page, '+', '');
    await position(page, 'OFF').click();
    await expectDisplay(page, '');
    await position(page, 'CAL').click();
    await expectDisplay(page, '0.');
    expect(await readStored(page)).toBeNull();
    await press(page, 'g', '000000');
  });
});

/** The signs of the constant and of the memory: SL-880. */
test('the display shows the signs K and M', async ({ page }) => {
  await open(page);
  const keys: Mg880Key[] = ['5', 'M+', '2', '3', '+', '+', '1', '2', '='];
  await click(page, ...keys);
  await expectDisplay(page, 'M K 35.');
});
