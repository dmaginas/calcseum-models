import { expect, type Page, test } from '@playwright/test';
import { drawingSize } from './drawing';
import { type Ti30xKey, ti30xKeys } from './key';
import {
  calculate, choose, click, display, downKeys, drawing, expectDisplay, expectReady, findCode, findKey, focusModel,
  label, locate, locateKey, model, type Modifiers, name, open, openWithClock, quarters, sendKey, setHidden, startText,
} from './page';
import { findKeys } from './shared-cases';
import { stateName } from './state-store';

/**
 * The operation in the showcase: mouse, touch, computer keyboard, time, and kept state. The numbers of the requirements
 * are those of epic-ti30x-plus; page numbers are those of the guidebook.
 */

/** REQ-31 */
test('the label names the model, its author, its version, and its address', async ({ page }) => {
  await open(page);
  await expect(label(page).locator('p')).toHaveText([
    `${name} 2018`, 'Model by Dimos Maginas Version 1.0.0', /^https?:\/\/.+\/ti-30x-plus\/$/,
  ]);
  await expectDisplay(page, startText);
});

/** REQ-31, own calculation: each way of typing. */
test.describe('1/2 + 1/3 = 5/6', () => {
  const keys = '1 n/d 2 ▶ + 1 n/d 3 ▶ enter';

  test('by mouse', async ({ page }) => {
    await open(page);
    await click(page, keys);
    await expectDisplay(page, calculate(...findKeys(keys)));
    await expectDisplay(page, /\| \{1\/2\}\+\{1\/3\}\|\{5\/6\}; $/);
  });

  test('by the computer keyboard, with the focus in the page and in the model', async ({ page }) => {
    await open(page);
    const type = async () => {
      for (const key of ['1', 'f', '2', 'ArrowRight', '+', '1', 'F', '3', 'Enter']) {
        await page.keyboard.press(key);
      }
    };
    await type();
    await expectDisplay(page, /\{1\/2\}\+\{1\/3\}\|\{5\/6\}; $/);
    await focusModel(page);
    await type();
    await expectDisplay(page, /\{1\/2\}\+\{1\/3\}\|\{5\/6\}; \{1\/2\}\+\{1\/3\}\|\{5\/6\}; $/);
  });

  test.describe('by touch', () => {
    test.use({ hasTouch: true, viewport: { width: 360, height: 640 } });

    test('in a small window', async ({ page }) => {
      await open(page);
      for (const key of findKeys(keys)) {
        const place = await locateKey(page, key);
        await page.touchscreen.tap(place.x, place.y);
      }

      await expectDisplay(page, /\{1\/2\}\+\{1\/3\}\|\{5\/6\}; $/);
      await expect(downKeys(page)).toHaveCount(0);
      expect(await drawing(page).evaluate((svg) => getComputedStyle(svg).touchAction)).toBe('manipulation');
    });
  });
});

/** REQ-31, p. 39 */
test('the regression of the guidebook is y = 3x + 2', async ({ page }) => {
  await open(page);
  await click(page, 'data 1 ▼ 2 ▼ 3 ▼ 4 ▼ 5 ▼ ▶ 5 ▼ 8 ▼ 11 ▼ 14 ▼ 17 enter 2nd quit 2nd data ▼ ▼ ▼ enter ▼ ▼ ▼ ▼ enter');
  await expectDisplay(page, /\| ax\+b:L1,L2,1; ›1:a=3; 2:b=2; 3↓r²=1$/);
});

/** REQ-31: each key of the drawing is the key of the engine. Mode shows a page that other keys do not leave, so 2nd quit ends it. */
test('each click presses its key and draws it pressed', async ({ page }) => {
  await open(page);
  const pressed: Ti30xKey[] = [];
  for (const key of ti30xKeys) {
    await test.step(key, async () => {
      for (const next of [...findKeys('2nd quit 7'), key]) {
        const place = await locateKey(page, next);
        await page.mouse.move(place.x, place.y);
        await page.mouse.down();
        pressed.push(next);
        await expect(downKeys(page)).toHaveCount(1);
        await expect(findKey(page, next)).toHaveAttribute('data-down', 'true');
        await page.mouse.up();
      }

      await expect(downKeys(page)).toHaveCount(0);
      await expectDisplay(page, calculate(...pressed));
    });
  }
});

const shift = { shiftKey: true };

/** ti30x-behaviour.md, Computer keyboard: key, place on the keyboard, and calculator key. Z: the decision of 2027-01-01. */
const computerKeys: [key: string, code: string, expected: Ti30xKey, init?: Modifiers][] = [
  ...Array.from('0123456789', (digit) => [digit, `Digit${digit}`, `Digit${digit}`] as [string, string, Ti30xKey]),
  ...Array.from('0123456789', (digit) => [digit, `Numpad${digit}`, `Digit${digit}`] as [string, string, Ti30xKey]),
  ['.', 'Period', 'DecimalPoint'],
  [',', 'Comma', 'DecimalPoint'],
  [',', 'NumpadDecimal', 'DecimalPoint'], // German keyboard
  ['+', 'BracketRight', 'Add'], // German keyboard
  ['-', 'Slash', 'Subtract'], // German keyboard
  ['*', 'BracketRight', 'Multiply', shift], // German keyboard
  ['/', 'Digit7', 'Divide', shift], // German keyboard
  ['(', 'Digit8', 'OpenParenthesis', shift], // German keyboard
  [')', 'Digit9', 'CloseParenthesis', shift], // German keyboard
  ['=', 'Digit0', 'Enter', shift], // German keyboard
  ['=', 'Equal', 'Enter'], // US keyboard
  ['+', 'NumpadAdd', 'Add'],
  ['-', 'NumpadSubtract', 'Subtract'],
  ['*', 'NumpadMultiply', 'Multiply'],
  ['/', 'NumpadDivide', 'Divide'],
  ['Enter', 'Enter', 'Enter'],
  ['Enter', 'NumpadEnter', 'Enter'],
  ['ArrowLeft', 'ArrowLeft', 'Left'],
  ['ArrowRight', 'ArrowRight', 'Right'],
  ['ArrowUp', 'ArrowUp', 'Up'],
  ['ArrowDown', 'ArrowDown', 'Down'],
  ['Backspace', 'Backspace', 'Delete'],
  ['Delete', 'Delete', 'Clear'],
  ['Escape', 'Escape', 'Clear'],
  ['Home', 'Home', 'On'],
  ['^', 'Digit6', 'Power', shift], // US keyboard
  ['!', 'Digit1', 'Probability', shift],
  ...Object.entries({
    a: 'Toggle', b: 'Table', c: 'Cosine', d: 'Data', e: 'Exponent', f: 'Fraction', l: 'Logarithm', m: 'Math', n: 'Negative',
    o: 'Mode', p: 'Pi', q: 'Square', r: 'Store', s: 'Sine', t: 'Tangent', w: 'PowerOfE', x: 'Variable', y: 'Power',
    z: 'Second',
  } as const).flatMap(([letter, key]) => {
    const code = `Key${letter.toUpperCase()}`;
    return [[letter, code, key], [letter.toUpperCase(), code, key, shift]] as [string, string, Ti30xKey, Modifiers?][];
  }),
];

/** REQ-27: the calculator key goes down, and the display is that of the engine. */
test('each computer key presses its calculator key', async ({ page }) => {
  await open(page);
  const pressed: Ti30xKey[] = [];
  const press = async (key: string, code: string, expected: Ti30xKey, init?: Modifiers) => {
    await sendKey(page, 'keydown', key, code, init);
    pressed.push(expected);
    await expect(findKey(page, expected)).toHaveAttribute('data-down', 'true');
    await expect(downKeys(page)).toHaveCount(1);
    await sendKey(page, 'keyup', key, code, init);
    await expect(downKeys(page)).toHaveCount(0);
  };
  for (const [key, code, expected, init] of computerKeys) {
    await test.step(`${key} ${code}`, async () => {
      await press('z', 'KeyZ', 'Second'); // quit, so that no page or menu stays open.
      await press('o', 'KeyO', 'Mode');
      await press('8', 'Digit8', 'Digit8');
      await press(key, code, expected, init);
      await expectDisplay(page, calculate(...pressed));
    });
  }
});

/** REQ-27, own choices Computer keyboard: shortcuts and all other keys do nothing. */
test('other computer keys and shortcuts do nothing', async ({ page }) => {
  await open(page);
  await click(page, '7');
  const others: [string, string, Modifiers?][] = [
    ['g', 'KeyG'], ['End', 'End'], ['F1', 'F1'], ['Tab', 'Tab'], ['c', 'KeyC', { ctrlKey: true }],
    ['5', 'Digit5', { ctrlKey: true }], ['e', 'KeyE', { altKey: true }], ['z', 'KeyZ', { metaKey: true }],
  ];
  for (const [key, code, init] of others) {
    await sendKey(page, 'keydown', key, code, init);
    await sendKey(page, 'keyup', key, code, init);
  }

  await sendKey(page, 'keydown', '8', 'Digit8'); // The messages keep their order, so the other keys arrived before.
  await expectDisplay(page, 'DEG | 78');
});

/** REQ-27, decided 2027-01-01: Tab moves the focus, so that the menu stays reachable without a mouse. */
test.describe('Tab moves the focus and presses no key', () => {
  test('from Calcseum', async ({ page }) => {
    await open(page);
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('BODY');
    await page.keyboard.press('Tab');
    await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY');
    await page.keyboard.press('5');
    await expectDisplay(page, 'DEG | 5');
  });

  test('from the model', async ({ page }) => {
    await open(page);
    await focusModel(page);
    expect(await findCode(page).evaluate(() => document.hasFocus())).toBe(true);
    await page.keyboard.press('Tab');
    await expect.poll(() => findCode(page).evaluate(() => document.hasFocus())).toBe(false);
    await click(page, '5');
    await expectDisplay(page, 'DEG | 5');
  });
});

test.describe('held keys', () => {
  /** REQ-27, own choice: a held key that the system repeats counts once. */
  test('X held types one x', async ({ page }) => {
    await open(page);
    await page.keyboard.down('x');
    await page.keyboard.down('x'); // Playwright marks it as a repetition, as the browsers do.
    await page.keyboard.down('x');
    await expect(findKey(page, 'Variable')).toHaveAttribute('data-down', 'true');
    await expectDisplay(page, 'DEG ▸ | x');
    await page.keyboard.up('x');
    await expect(downKeys(page)).toHaveCount(0);
    await page.keyboard.press('x');
    await expectDisplay(page, 'DEG ▸ | y');
  });

  test('go up when the menu opens', async ({ page }) => {
    await open(page);
    await page.keyboard.down('x');
    await expect(downKeys(page)).toHaveCount(1);
    await page.getByRole('button', { name: 'Menu' }).click();
    await expect(downKeys(page)).toHaveCount(0);
  });

  test('go up when the page loses the keyboard', async ({ page }) => {
    await open(page);
    await sendKey(page, 'keydown', 'x', 'KeyX');
    await expect(downKeys(page)).toHaveCount(1);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await expect(downKeys(page)).toHaveCount(0);
  });

  test('go up after a shortcut with Meta', async ({ page }) => {
    await open(page);
    await sendKey(page, 'keydown', 'Meta', 'MetaLeft', { metaKey: true });
    await sendKey(page, 'keydown', '5', 'Digit5', { metaKey: true }); // macOS does not report that it goes up.
    await sendKey(page, 'keyup', 'Meta', 'MetaLeft');
    await sendKey(page, 'keydown', '5', 'Digit5');
    await expectDisplay(page, 'DEG | 5');
  });

  test('go up although the mouse left them', async ({ page }) => {
    await open(page);
    const place = await locateKey(page, 'Digit5');
    await page.mouse.move(place.x, place.y);
    await page.mouse.down();
    await expectDisplay(page, 'DEG | 5');
    await page.mouse.move(5, 300);
    await page.mouse.up();
    await expect(downKeys(page)).toHaveCount(0);
  });

  test('the right mouse button presses none', async ({ page }) => {
    await open(page);
    await findKey(page, 'Digit5').click({ button: 'right' });
    await click(page, '4');
    await expectDisplay(page, 'DEG | 4');
  });
});

/** REQ-26, REQ-31, decided 2027-01-01: a finger in a gap presses the nearest key, the mouse nothing. Places of ti30x-look.md. */
test.describe('touch', () => {
  test.use({ hasTouch: true, viewport: { width: 800, height: 1000 } });

  /** Notes the keys that go down. */
  async function recordKeys(page: Page): Promise<() => Promise<string[]>> {
    await drawing(page).evaluate((svg) => {
      const pressed: string[] = [];
      Object.assign(window, { pressed });
      new MutationObserver((changes) => {
        for (const { target } of changes) {
          const { down, key } = (target as SVGElement).dataset;
          if (down === 'true') {
            pressed.push(key!);
          }
        }
      }).observe(svg, { subtree: true, attributeFilter: ['data-down'] });
    });
    return () => findCode(page).evaluate(() => (window as unknown as { pressed: string[] }).pressed.splice(0));
  }

  const places: [what: string, x: number, y: number, key: Ti30xKey][] = [
    ['left of the gap between 2nd and mode', 208, 725, 'Second'],
    ['right of the gap between 2nd and mode', 216, 725, 'Mode'],
    ['above the gap between ln log and e□ 10□', 149, 867, 'Logarithm'],
    ['below the gap between ln log and e□ 10□', 149, 884, 'PowerOfE'],
    ['left of 2nd', 96, 725, 'Second'],
    ['below 0', 276, 1610, 'Digit0'],
    ['right of enter', 706, 1530, 'Enter'],
    ['above the gap between 7 and 4', 276, 1282, 'Digit7'],
    ['below the gap between 7 and 4', 276, 1295, 'Digit4'],
    ['beside the upper left corner of the pad, above', 494, 701, 'Up'],
    ['beside the upper left corner of the pad, at the side', 491, 704, 'Left'],
    ['beside the upper right corner of the pad', 688, 704, 'Right'],
    ['beside the lower right corner of the pad', 685, 848, 'Down'],
    ['left of the pad', 484, 775, 'Left'],
    ['right of the pad', 694, 775, 'Right'],
    ['above the pad', 590, 694, 'Up'],
    ['below the pad', 590, 855, 'Down'],
  ];

  test('a finger beside a key presses the nearest one, the mouse nothing', async ({ page }) => {
    await open(page);
    const readKeys = await recordKeys(page);
    for (const [what, x, y, key] of places) {
      const place = await locate(page, x, y);
      await page.mouse.click(place.x, place.y);
      expect(await readKeys(), `click ${what}`).toEqual([]);
      await page.touchscreen.tap(place.x, place.y);
      expect(await readKeys(), `touch ${what}`).toEqual([key]);
    }
  });

  /** REQ-26 */
  test('each quarter of the arrow pad is its arrow key', async ({ page }) => {
    await open(page);
    const readKeys = await recordKeys(page);
    for (const [key, [x, y]] of Object.entries(quarters)) {
      const place = await locate(page, x, y);
      await page.mouse.click(place.x, place.y);
      expect(await readKeys()).toEqual([key]);
      await page.touchscreen.tap(place.x, place.y);
      expect(await readKeys()).toEqual([key]);
    }
  });

  /** REQ-26 */
  test('a key is drawn pressed while a finger holds it', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Playwright can hold a finger down only in Chromium');
    await open(page);
    const client = await page.context().newCDPSession(page);
    for (const key of ['Digit7', 'Left'] as const) {
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [await locateKey(page, key)] });
      await expect(findKey(page, key)).toHaveAttribute('data-down', 'true');
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await expect(downKeys(page)).toHaveCount(0);
    }
  });
});

/** REQ-23, p. 1, and own choices of story 6, Three minutes. */
test.describe('three minutes after the last key, it is off', () => {
  const minutes = (count: number) => count * 60_000;

  for (const isHidden of [false, true]) {
    test(`on a ${isHidden ? 'hidden' : 'visible'} page, and on brings the entry back`, async ({ page }) => {
      await openWithClock(page);
      await click(page, '1 2 +');
      await expectDisplay(page, 'DEG | 12+');
      await setHidden(page, isHidden);
      await page.clock.runFor(minutes(3) - 2000);
      await expectDisplay(page, 'DEG | 12+');
      await page.clock.runFor(3000);
      await expectDisplay(page, 'off');
      await setHidden(page, false);
      await click(page, '3');
      await expectDisplay(page, 'off');
      await click(page, 'on 3');
      await expectDisplay(page, 'DEG | 12+3');
    });
  }

  test('also when no timer ran: a key finds it off', async ({ page }) => {
    await openWithClock(page, false);
    await click(page, '1 2 +');
    await page.clock.fastForward(minutes(3));
    await expectDisplay(page, 'DEG | 12+');
    await click(page, '3');
    await expectDisplay(page, 'off');
    await click(page, 'on');
    await expectDisplay(page, 'DEG | 12+');
  });

  test('also when no timer ran: the page that is visible again shows it', async ({ page }) => {
    await openWithClock(page, false);
    await click(page, '1 2 +');
    await setHidden(page, true);
    await page.clock.fastForward(minutes(3));
    await setHidden(page, false);
    await expectDisplay(page, 'off');
  });

  test('also when the computer slept: then only the time of day goes on', async ({ page }) => {
    await openWithClock(page);
    await click(page, '1 2 +');
    await findCode(page).evaluate(() => {
      const fellAsleepAt = performance.now();
      performance.now = () => fellAsleepAt;
    });
    await page.clock.runFor(minutes(3));
    await expectDisplay(page, 'off');
  });

  test('a key that does nothing gives three more minutes', async ({ page }) => {
    await openWithClock(page);
    await click(page, '5');
    await page.clock.runFor(minutes(3) - 1000);
    await click(page, '▶'); // At the end of the entry.
    await expectDisplay(page, 'DEG | 5');
    await page.clock.runFor(minutes(3) - 1000);
    await expectDisplay(page, 'DEG | 5');
    await page.clock.runFor(2000);
    await expectDisplay(page, 'off');
  });
});

/** REQ-24, REQ-25, own choices of story 6. */
test.describe('kept state', () => {
  const readStored = (page: Page) => findCode(page).evaluate((name) => localStorage.getItem(name), stateName);

  /** Sets RADIAN and FIX 2, stores 5 into x, fills L1, gives L2 a formula, and defines f(x). */
  const changes = 'mode ▶ enter ▼ ▼ ▶ ▶ ▶ enter clear 5 sto→ x enter '
    + 'data 1 ▼ 2 enter ▶ sto→ 3 × data 1 enter 2nd quit '
    + 'table 1 clear x x² enter 2nd quit 7 + 1 enter 9';

  /** What each part shows; the steps end on the home screen. */
  const looks = ['▲', 'clear clear x enter', '2nd quit data', 'clear 2nd quit table 1', '2nd quit'];

  test('all comes back after a reload, with an empty home screen', async ({ page }) => {
    await open(page);
    await click(page, changes);
    await expectDisplay(page, /^FIX RAD .*7\+1\|8\.00; 9$/);
    await page.reload();
    await expectReady(page);
    await expectDisplay(page, 'FIX RAD ▲ | ');

    const shown: string[] = [];
    for (const keys of looks) {
      await click(page, keys);
      shown.push((await display(page).getAttribute('aria-label'))!);
    }

    expect(shown[0]).toContain('7+1|8.00');
    expect(shown[1]).toMatch(/x\|5\.00; $/);
    expect(shown[2]).toContain('1.00|3.00|');
    expect(shown[2]).toContain('2.00|6.00|');
    expect(shown[3]).toContain('f(x)=x²');

    // The formula of L2 still follows L1.
    await click(page, 'data 4 enter');
    await expectDisplay(page, /4\.00\|›?12\.00\|/);
  });

  test('of two windows, the last change stays', async ({ page, context }) => {
    await open(page);
    const other = await context.newPage();
    await open(other);
    await click(page, '1 sto→ x enter');
    await click(other, '2 sto→ x enter');
    await click(page, '3'); // No change of the state.
    for (const window of [page, other]) {
      await window.reload();
      await expectReady(window);
      await click(window, 'x enter');
      await expectDisplay(window, /x\|2; $/);
    }
  });

  test('comes back after a change to another model', async ({ page }) => {
    await open(page);
    await click(page, '5 sto→ x enter 7');
    await choose(page, 'TI-Datamath');
    await expect(page.getByRole('group', { name: 'TI-Datamath' })).toBeVisible();
    await choose(page, name);
    await expectReady(page);
    await expectDisplay(page, 'DEG ▲ | ');
    await click(page, 'x enter');
    await expectDisplay(page, /x\|5; $/);
  });

  for (const damaged of ['abc', '{"format": 2}']) {
    test(`that is damaged gives a reset calculator: ${damaged}`, async ({ page }) => {
      const errors: Error[] = [];
      page.on('pageerror', (error) => errors.push(error));
      await open(page);
      await click(page, '5 sto→ x enter');
      await findCode(page).evaluate(([name, text]) => localStorage.setItem(name, text), [stateName, damaged] as const);
      await page.reload();
      await expectReady(page);
      await expectDisplay(page, startText);
      expect(await readStored(page)).toBe(damaged);
      await click(page, 'x enter');
      await expectDisplay(page, /x\|0; $/);
      expect(errors).toEqual([]);
    });
  }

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
    // Calcseum forgets the last model too, so the TI-30X Plus is the only one.
    await page.route('**/models.json', async (route) => {
      const response = await route.fetch();
      const list = await response.json();
      const models = list.models.filter((model: { name: string }) => model.name === name);
      await route.fulfill({ response, json: { ...list, models } });
    });
    await open(page);
    await click(page, '5 sto→ x enter x + 1 enter');
    await expectDisplay(page, /x\+1\|6; $/);
    expect(errors).toEqual([]);
  });
});

/** ti30x-behaviour.md, Entry: the key for a fifth level makes the cursor chequered for about two seconds (own choice). */
test('the chequered cursor ends after two seconds', async ({ page }) => {
  await openWithClock(page);
  const readDots = () => model(page).getByTestId('dots').getAttribute('d');
  await click(page, 'n/d n/d n/d n/d');
  const normal = await readDots();
  await click(page, 'n/d');
  await expectDisplay(page, /FULL/);
  expect(await readDots()).not.toBe(normal);
  await page.clock.runFor(2100);
  await expect.poll(readDots).toBe(normal);
});

/** REQ-26 */
test('the drawing has the size of the list', () => {
  expect(drawingSize).toEqual({ width: 800, height: 1702 });
});
