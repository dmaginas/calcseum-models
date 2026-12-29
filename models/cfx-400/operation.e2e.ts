import { expect, type Page, test } from '@playwright/test';
import { type Cfx400Key, cfx400Keys } from './key';
import {
  click, clickAt, display, downKeys, drawing, expectDisplay, expectReady, findCode, findKey, focusModel, holdButton, holders,
  locate, model, name, open, openWithClock, sendKey, setHidden,
} from './page';
import { findKey as findNamedKey } from './shared-cases';

/** The numbers of the requirements are those of epic-casio-cfx400. The displays are in the notation of the shared cases. */

test.use({ timezoneId: 'UTC' });

const pass = (page: Page, milliseconds: number) => page.clock.runFor(milliseconds);

/** Presses computer keys one after the other: `*` is ×. The model has the focus. */
async function type(page: Page, keys: string): Promise<void> {
  for (const key of keys) {
    await page.keyboard.press(key);
  }
}

/** REQ-24: the list, the label of the showcase, and the menu, which has no entry for the sound yet. */
test('the watch stands in the showcase with its label', async ({ page }) => {
  await open(page);
  await expect(page.locator('footer p')).toHaveText([
    'Casio CFX-400 1985', 'Model by Dimos Maginas Version 1.0.0', /^http:\/\/127\.0\.0\.1:\d+\/cfx-400\/$/,
  ]);
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByRole('button', { name })).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('li.engine')).toHaveText('Simulator');
  await expect(page.getByRole('button', { name: 'Sound' })).toHaveCount(0);
});

/** REQ-24. Source: manual A p. 9. */
test.describe('10 − 7 × (3 + 6) = −53', () => {
  const keys = '10−7×L=3+6A==';

  test('by mouse', async ({ page }) => {
    await open(page);
    await click(page, `C${keys}`);
    await expectDisplay(page, '-53.');
  });

  test('by the computer keyboard', async ({ page }) => {
    await open(page);
    await focusModel(page);
    await type(page, 'c10-7*l=3+6a=');
    await page.keyboard.press('Enter');
    await expectDisplay(page, '-53.');
  });

  test.describe('by touch', () => {
    test.use({ hasTouch: true, viewport: { width: 360, height: 640 } });

    test('in a small window', async ({ page }) => {
      await open(page);
      for (const key of `C${keys}`) {
        await findKey(page, findNamedKey(key)).tap();
      }

      await expectDisplay(page, '-53.');
      await expect(downKeys(page)).toHaveCount(0);
      for (const key of cfx400Keys) {
        await expect(findKey(page, key)).toHaveCSS('touch-action', 'none');
      }
    });
  });
});

/** REQ-24. Source: manual A p. 2, p. 3. */
test('C steps through the five modes', async ({ page }) => {
  await openWithClock(page);
  for (const expected of ['C1', 'C2', 'AL 10:00 12:00:AM', 'ST 00 0:00 00', 'TU 6-30 10:00 00:AM']) {
    await click(page, 'C');
    await expectDisplay(page, expected);
  }
});

/** Decided 2026-12-28: `C1` for 1 s, then `0.`. */
test('the name of the mode ends after 1 s', async ({ page }) => {
  await openWithClock(page);
  await click(page, 'C');
  await pass(page, 900);
  await expectDisplay(page, 'C1');
  await pass(page, 150);
  await expectDisplay(page, '0.');
});

/** REQ-09, own choice: the local time runs on. */
test('the time runs on', async ({ page }) => {
  await openWithClock(page);
  await pass(page, 61_000);
  await expectDisplay(page, 'TU 6-30 10:01 01:AM');
});

test.describe('held', () => {
  test.use({ hasTouch: true });

  for (const holder of holders) {
    test.describe(`by ${holder}`, () => {
      test.skip(({ browserName }) => holder === 'touch' && browserName !== 'chromium', 'Only Chromium can hold a touch');

      /** REQ-10. Decided 2026-12-28: after 2 s; shown in the first half of each second, dark in the second half. */
      test('B starts the setting, and the seconds flash', async ({ page }) => {
        await openWithClock(page);
        const button = await holdButton(page, holder, 'B');
        await expect(findKey(page, 'B')).toHaveAttribute('data-down', 'true');
        await pass(page, 1900);
        await expectDisplay(page, 'TU 6-30 10:00 01:AM');
        await pass(page, 150);
        await expectDisplay(page, 'TU 6-30 10:00 02:AM Second');

        const seconds = model(page).locator('[data-place="time-4"], [data-place="time-5"]');
        await expect(seconds).not.toHaveCount(0);
        await pass(page, 500);
        await expect(seconds).toHaveCount(0);
        await pass(page, 500);
        await expect(seconds).not.toHaveCount(0);

        await button.release();
        await expect(downKeys(page)).toHaveCount(0);
        await click(page, 'B');
        await expectDisplay(page, 'TU 6-30 10:00 03:AM');
      });

      /** REQ-10, own choice: released before 2 s. */
      test('B does nothing if it goes up before', async ({ page }) => {
        await openWithClock(page);
        const button = await holdButton(page, holder, 'B');
        await pass(page, 1900);
        await button.release();
        await expect(downKeys(page)).toHaveCount(0);
        await pass(page, 1100);
        await expectDisplay(page, 'TU 6-30 10:00 03:AM');
      });

      /** REQ-16. Source: manual A p. 2. */
      test('L lights the display', async ({ page }) => {
        await openWithClock(page);
        const button = await holdButton(page, holder, 'L');
        await expectDisplay(page, 'TU 6-30 10:00 00:AM Light');
        await pass(page, 5000);
        await expectDisplay(page, 'TU 6-30 10:00 05:AM Light');
        await button.release();
        await expectDisplay(page, 'TU 6-30 10:00 05:AM');
      });
    });
  }

  /** REQ-21, own choice: B goes up when the menu opens, so no setting starts. */
  test('B goes up when the menu opens', async ({ page }) => {
    await openWithClock(page);
    await holdButton(page, 'computer key', 'B');
    await expect(findKey(page, 'B')).toHaveAttribute('data-down', 'true');
    await pass(page, 1000);
    await page.getByRole('button', { name: 'Menu' }).click();
    await expect(downKeys(page)).toHaveCount(0);
    await pass(page, 2000);
    await expectDisplay(page, 'TU 6-30 10:00 03:AM');
  });

  /** REQ-21, own choice: the light goes out when the window loses the keyboard. */
  test('L goes up when the window loses the focus', async ({ page }) => {
    await openWithClock(page);
    await sendKey(page, 'keydown', { key: 'l', code: 'KeyL' });
    await expectDisplay(page, 'TU 6-30 10:00 00:AM Light');
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await pass(page, 50); // Calcseum looks a moment later where the focus is.
    await expectDisplay(page, 'TU 6-30 10:00 00:AM');
  });
});

/** REQ-14, own choice: 1 h back on the clock of the computer while the stopwatch runs for 60 s. */
test('the stopwatch does not follow the clock of the computer', async ({ page }) => {
  await openWithClock(page);
  await click(page, 'CCCCA');
  await pass(page, 30_000);
  await page.clock.setSystemTime(new Date('2026-06-30T09:00:30.100Z'));
  await pass(page, 30_000);
  await click(page, 'L'); // The split time counts at the press, not at the last frame.
  await expectDisplay(page, 'ST 00 0:01 00:Split');
  await click(page, 'C'); // To the time
  await expectDisplay(page, 'TU 6-30 9:01 00:AM');
});

/** REQ-09, REQ-14, own choice: the page is hidden for 60 s. */
test('at the return of a hidden page, the time and the stopwatch are right', async ({ page }) => {
  await openWithClock(page);
  await click(page, 'CCCCA');
  await pass(page, 1050);
  await expectDisplay(page, /^ST 0\d 0:00 01$/);
  await setHidden(page, true);
  await pass(page, 59_950);
  await expectDisplay(page, /^ST 0\d 0:00 01$/); // Nothing is drawn meanwhile.
  await setHidden(page, false);
  await expectDisplay(page, 'ST 00 0:01 01');
  await click(page, 'C');
  await expectDisplay(page, 'TU 6-30 10:01 01:AM');
});

/** Sets the alarm to 10:01 and turns it on; the watch shows the time again. */
async function setAlarm(page: Page): Promise<void> {
  await click(page, 'CCCB10A01BLC');
  await expectDisplay(page, 'TU 6-30 10:00 00:AM Alarm');
}

/** REQ-24, own choice: an alarm that begins while the page is hidden for 3 s is not made up. */
test('the alarm of a hidden page does not begin', async ({ page }) => {
  await openWithClock(page);
  await setAlarm(page);
  await pass(page, 58_000);
  await setHidden(page, true);
  await pass(page, 3000);
  await setHidden(page, false);
  await expectDisplay(page, 'TU 6-30 10:01 01:AM Alarm');
  await click(page, 'A');
  await expectDisplay(page, 'TU 6-30 10:01 01:Alarm'); // The key acts as usual: 24 hours.
});

/** The counterpart: the key only ends an alarm that began on a page that is shown (decided 2026-12-29). */
test('a key only ends the alarm of a page that is shown', async ({ page }) => {
  await openWithClock(page);
  await setAlarm(page);
  await pass(page, 61_000);
  await click(page, 'A');
  await expectDisplay(page, 'TU 6-30 10:01 01:AM Alarm');
  await click(page, 'A');
  await expectDisplay(page, 'TU 6-30 10:01 01:Alarm');
});

/** REQ-10, own choice: when the page is hidden, all keys go up, so a held B starts no setting meanwhile. */
test('a held key goes up when the page is hidden', async ({ page }) => {
  await openWithClock(page);
  await holdButton(page, 'mouse', 'B');
  await setHidden(page, true);
  await expect(downKeys(page)).toHaveCount(0);
  await pass(page, 3000);
  await setHidden(page, false);
  await expectDisplay(page, 'TU 6-30 10:00 03:AM');
  await page.mouse.up();
});

test.describe('kept state', () => {
  const readStored = (page: Page) => findCode(page).evaluate(() => localStorage.getItem('cfx-400.state'));

  /** Sets the clock 5 min ahead, 24 hours, the memory to 5, and the alarm to 7:30, and turns the alarm on. */
  async function change(page: Page): Promise<void> {
    const button = await holdButton(page, 'mouse', 'B');
    await pass(page, 2050);
    await button.release();
    await click(page, 'AA05B' + 'A' + 'C5L×' + 'CC' + 'CCC' + 'B7A30BL' + 'C');
    await expectDisplay(page, /^TU 6-30 10:05 02:Alarm$/);
  }

  async function expectChanged(page: Page): Promise<void> {
    await expectDisplay(page, /^TU 6-30 10:05 \d\d:Alarm$/);
    await click(page, 'CCC');
    await expectDisplay(page, 'AL 10:05 7:30:Alarm');
    await click(page, 'CC' + 'CL÷');
    await expectDisplay(page, '5.:M Alarm');
  }

  /** REQ-17, own choice */
  test('comes back after a reload', async ({ page }) => {
    await openWithClock(page);
    await change(page);
    expect(JSON.parse((await readStored(page))!)).toEqual({
      difference: 300_000, is24Hour: true, unit: 'Deg', memory: '5E0', alarm: 450, isAlarmOn: true, isSignalOn: false,
    });
    await page.reload();
    await pass(page, 1000); // Calcseum may ask the model again.
    await expectReady(page);
    await expectChanged(page);
  });

  /** REQ-18, decided 2026-12-28 */
  test('is replaced by a new watch if it is damaged', async ({ page }) => {
    const errors: Error[] = [];
    page.on('pageerror', (error) => errors.push(error));
    await page.addInitScript(() => {
      if (window !== top) {
        localStorage.setItem('cfx-400.state', 'abc');
      }
    });
    await openWithClock(page);
    await click(page, 'CL÷');
    await expectDisplay(page, '0.');
    expect(errors).toEqual([]);
  });

  /** REQ-17, own choice: without the storage, the values stay until the page is closed, and no message comes. */
  test('stays on the page if the browser refuses the storage', async ({ page }) => {
    const errors: Error[] = [];
    page.on('pageerror', (error) => errors.push(error));
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('refused', 'SecurityError');
        },
      });
    });
    // Calcseum forgets the last model too, so the CFX-400 is the only one.
    await page.route('**/models.json', async (route) => {
      const response = await route.fetch();
      const list = await response.json();
      const models = list.models.filter((model: { name: string }) => model.name === name);
      await route.fulfill({ response, json: { ...list, models } });
    });
    await openWithClock(page);
    await change(page);
    await expectChanged(page);
    expect(errors).toEqual([]);
  });
});

/** REQ-24. Decided 2026-12-29: for a finger, B has an area of 42 × 38 units; the mouse needs the 30 × 24 of the desktop. */
test.describe('the area of B', () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 640 } });

  for (const [x, y] of [[-18, 43], [20, 43], [-18, 77], [20, 77]] as const) {
    test(`at ${x}, ${y} takes a finger and no mouse`, async ({ page }) => {
      await open(page);
      await click(page, 'C5');
      await expectDisplay(page, '5.');
      await clickAt(page, x, y);
      await click(page, '6');
      await expectDisplay(page, '56.');
      const place = await locate(page, x, y);
      await page.touchscreen.tap(place.x, place.y);
      await expectDisplay(page, '0.');
    });
  }

  test('ends outside of it, and leaves the other buttons alone', async ({ page }) => {
    await open(page);
    await click(page, 'C5');
    for (const [x, y] of [[26, 60], [10, 35], [10, 84]] as const) {
      const place = await locate(page, x, y);
      await page.touchscreen.tap(place.x, place.y);
    }

    await click(page, '6');
    await expectDisplay(page, '56.');
  });
});

/** REQ-21: each line of the table in cfx400-behaviour.md, Computer keyboard (decided 2026-12-28). */
test('each computer key presses its key', async ({ page }) => {
  await open(page);
  const lines: [key: string, code: string, expected: Cfx400Key][] = [
    ...cfx400Keys.slice(0, 10).flatMap((key, digit): [string, string, Cfx400Key][] => [
      [String(digit), `Digit${digit}`, key], [String(digit), `Numpad${digit}`, key],
    ]),
    ['.', 'Period', 'Point'], [',', 'Comma', 'Point'],
    ['+', 'NumpadAdd', 'Add'], ['-', 'Minus', 'Subtract'], ['*', 'NumpadMultiply', 'Multiply'], ['/', 'Slash', 'Divide'],
    ['Enter', 'Enter', 'Equals'], ['=', 'Equal', 'Equals'],
    ['b', 'KeyB', 'B'], ['B', 'KeyB', 'B'], ['Backspace', 'Backspace', 'B'],
    ['c', 'KeyC', 'C'], ['C', 'KeyC', 'C'], ['Delete', 'Delete', 'C'],
    ['l', 'KeyL', 'L'], ['L', 'KeyL', 'L'], ['a', 'KeyA', 'A'], ['A', 'KeyA', 'A'],
  ];
  for (const [key, code, expected] of lines) {
    await sendKey(page, 'keydown', { key, code });
    await expect(downKeys(page), `${key} ${code}`).toHaveCount(1);
    await expect(downKeys(page)).toHaveAttribute('data-key', expected);
    await sendKey(page, 'keyup', { key, code });
    await expect(downKeys(page)).toHaveCount(0);
  }
});

/** REQ-21, own choice, decided 2026-12-28: a held key counts once, and a key with Ctrl does nothing. */
test('Ctrl+C and a repeated key do nothing', async ({ page }) => {
  await openWithClock(page);
  await focusModel(page);
  await page.keyboard.press('Control+c');
  await expectDisplay(page, 'TU 6-30 10:00 00:AM');
  await page.keyboard.press('c');
  await expectDisplay(page, 'C1');
  await page.keyboard.down('5');
  await page.keyboard.down('5'); // Playwright marks it as a repetition, as the browsers do.
  await page.keyboard.up('5');
  await page.keyboard.press('6');
  await expectDisplay(page, '56.');
});

/** REQ-20, own choice: each key and button is down from the press of the mouse until its release, also if the mouse left it. */
test('each key is down while the mouse holds it', async ({ page }) => {
  await open(page);
  for (const key of cfx400Keys) {
    await findKey(page, key).hover();
    await page.mouse.down();
    await expect(downKeys(page)).toHaveAttribute('data-key', key);
    await page.mouse.move(5, 300);
    await page.mouse.up();
    await expect(downKeys(page)).toHaveCount(0);
  }
});

/** Own choice: only the left mouse button presses a key. */
test('the right mouse button does nothing', async ({ page }) => {
  await open(page);
  await click(page, 'C4');
  await findKey(page, 'Digit5').click({ button: 'right' });
  await click(page, '6');
  await expectDisplay(page, '46.');
});

/** INV-3: the watch calculates in the browser. */
test('works without a request', async ({ page }) => {
  let requests = 0;
  page.on('request', () => requests++);
  await open(page);
  const before = requests;
  await click(page, 'C2×3=');
  await expectDisplay(page, '6.');
  expect(requests).toBe(before);
  await expect(drawing(page)).toBeVisible();
  await expect(display(page)).toHaveCount(1);
});
