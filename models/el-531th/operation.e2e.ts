import { expect, test } from '@playwright/test';
import { describeDisplay } from './display-text';
import { El531thCalculator } from './el531th-calculator';
import { type El531thKey, el531thKeys } from './key';
import {
  choose, click, display, drawing, expectDisplay, expectNumber, expectReady, findCode, findKey, focusModel, label, model, type Modifiers,
  open, readDisplay, sendKey, startText,
} from './page';

/** The numbers of the requirements are those of epic-web-version and of the plan of the story. */

/** The engine itself, which its own tests check with the shared cases. Its random numbers are not used here. */
function createMirror() {
  const calculator = new El531thCalculator(() => 0);
  return {
    press(...keys: El531thKey[]): string {
      keys.forEach((key) => calculator.press(key));
      return describeDisplay(calculator.display);
    },
  };
}

/**
 * Each key after a number. The second ON/C turns the calculator on again if the first one was OFF, after 2ndF; OFF
 * clears everything but the memories.
 */
const start: El531thKey[] = ['OnClear', 'OnClear', 'Digit2'];

/** REQ-30 */
test('the model appears with its label and marked in the menu', async ({ page }) => {
  await open(page);
  await expect(label(page).locator('p')).toHaveText([
    'Sharp EL-531TH 2010s', 'Model by Dimos Maginas Version 1.1.0', /^http:\/\/127\.0\.0\.1:\d+\/el-531th\/$/,
  ]);

  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByRole('button', { name: 'Sharp EL-531TH' })).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('li.engine')).toHaveText('Simulator');
});

/** REQ-23: el531th-behaviour.md, Display. INV-6: no request. */
test('starts with an empty upper line, 0., and DEG, and calculates without a request', async ({ page }) => {
  let requests = 0;
  page.on('request', () => requests++);
  await open(page);
  await expectDisplay(page, startText);
  const before = requests;
  await click(page, 'Digit1', 'Add', 'Digit2', 'Equals');
  await expectNumber(page, '3.');
  expect(requests).toBe(before);
});

/** REQ-09 */
test('each key and RESET are down from the press of the mouse until its release', async ({ page }) => {
  await open(page);
  await expect(model(page).locator('[data-key]')).toHaveCount(49);
  for (const key of el531thKeys) {
    await findKey(page, key).hover();
    await page.mouse.down();
    await expect(model(page).locator('[data-down=true]')).toHaveAttribute('data-key', key);
    await page.mouse.up();
    await expect(model(page).locator('[data-down=true]')).toHaveCount(0);
  }
});

/** REQ-09: each click presses its key, as the engine shows after the same keys. */
test('each click presses its key', async ({ page }) => {
  await open(page);
  const mirror = createMirror();

  // RESET and the keys that show a menu come last.
  const last: El531thKey[] = ['Mode', 'SetUp', 'Reset'];
  const keys = [...el531thKeys.filter((key) => !last.includes(key) && key !== 'OnClear'), ...last];
  for (const key of keys) {
    await test.step(key, async () => {
      await click(page, ...start, key);
      await expectDisplay(page, mirror.press(...start, key));
    });
  }
});

const shift = { shiftKey: true };

/** The keys of the letters, but E, which depends on ALPHA and HEX. */
const letterKeys: Record<string, El531thKey> = {
  a: 'Power', b: 'SquareRoot', c: 'Square', d: 'Cube', f: 'NaturalLogarithm', x: 'Recall', y: 'Store', m: 'MemoryAdd',
  s: 'Sine', o: 'Cosine', t: 'Tangent', h: 'Hyperbolic', l: 'Logarithm', p: 'Pi', n: 'ChangeSign',
};

/** el531th-behaviour.md, Computer keyboard: key, place on the keyboard, calculator key, and a key after it. */
const computerKeys: [key: string, code: string, expected: El531thKey, init?: Modifiers, after?: El531thKey][] = [
  ...Array.from('0123456789', (digit) => [digit, `Digit${digit}`, `Digit${digit}`] as [string, string, El531thKey]),
  ...Array.from('0123456789', (digit) => [digit, `Numpad${digit}`, `Digit${digit}`] as [string, string, El531thKey]),
  ['.', 'Period', 'DecimalPoint'],
  [',', 'Comma', 'DecimalPoint'],
  [',', 'NumpadDecimal', 'DecimalPoint'], // German keyboard
  ['+', 'BracketRight', 'Add'], // German keyboard
  ['-', 'Slash', 'Subtract'], // German keyboard
  ['*', 'BracketRight', 'Multiply', shift], // German keyboard
  ['/', 'Digit7', 'Divide', shift], // German keyboard
  ['(', 'Digit8', 'OpenParenthesis', shift], // German keyboard
  [')', 'Digit9', 'CloseParenthesis', shift], // German keyboard
  ['=', 'Digit0', 'Equals', shift], // German keyboard
  ['*', 'Digit8', 'Multiply', shift], // US keyboard
  ['(', 'Digit9', 'OpenParenthesis', shift], // US keyboard
  [')', 'Digit0', 'CloseParenthesis', shift], // US keyboard
  ['=', 'Equal', 'Equals'], // US keyboard
  ['+', 'NumpadAdd', 'Add'],
  ['-', 'NumpadSubtract', 'Subtract'],
  ['*', 'NumpadMultiply', 'Multiply'],
  ['/', 'NumpadDivide', 'Divide'],
  ['Enter', 'Enter', 'Equals'],
  ['Enter', 'NumpadEnter', 'Equals'],
  ['ArrowLeft', 'ArrowLeft', 'Left'],
  ['ArrowRight', 'ArrowRight', 'Right'],
  ['ArrowUp', 'ArrowUp', 'Up'],
  ['ArrowDown', 'ArrowDown', 'Down'],
  ['Backspace', 'Backspace', 'Delete'],
  ['Delete', 'Delete', 'OnClear'],
  ['Home', 'Home', 'Home'],
  [' ', 'Space', 'Alpha', {}, 'Digit2'],
  ...Object.entries(letterKeys).flatMap(([letter, key]) => {
    const code = `Key${letter.toUpperCase()}`;
    return [[letter, code, key], [letter.toUpperCase(), code, key, shift]] as [string, string, El531thKey, Modifiers?][];
  }),
  ['e', 'KeyE', 'Exponent'],
  ['E', 'KeyE', 'Exponent', shift],
  ['z', 'KeyZ', 'SecondFunction', {}, 'Sine'],
  ['Z', 'KeyZ', 'SecondFunction', shift, 'Sine'],
];

/** REQ-10: each computer key gives the same display as a click on its calculator key. */
test('each computer key presses its calculator key', async ({ page }) => {
  await open(page);
  await focusModel(page);
  const mirror = createMirror();
  for (const [key, code, expected, init, after] of computerKeys) {
    await test.step(`${key} ${code}`, async () => {
      for (const startKey of ['Delete', 'Delete', '2']) {
        await page.keyboard.press(startKey);
      }

      await expectDisplay(page, mirror.press(...start));

      await sendKey(page, 'keydown', key, code, init);
      await expect(findKey(page, expected)).toHaveAttribute('data-down', 'true');
      await expectDisplay(page, mirror.press(expected));
      await sendKey(page, 'keyup', key, code, init);
      await expect(findKey(page, expected)).toHaveAttribute('data-down', 'false');
      if (after) {
        await click(page, after);
        await expectDisplay(page, mirror.press(after));
      }
    });
  }
});

/** REQ-10: E after a number is Exp, and while ALPHA is lit, the key of the memory E. */
test('E is Exp, or the memory E while ALPHA is lit', async ({ page }) => {
  await open(page);
  await focusModel(page);
  const mirror = createMirror();
  for (const key of ['1', '.', '5', 'e']) {
    await page.keyboard.press(key);
  }

  await expectDisplay(page, mirror.press('Digit1', 'DecimalPoint', 'Digit5', 'Exponent'));
  await page.keyboard.press('Delete');
  await page.keyboard.press(' ');
  await expectDisplay(page, mirror.press('OnClear', 'Alpha'));
  await expect(display(page)).toHaveAttribute('aria-label', /ALPHA/);
  await page.keyboard.down('E');
  await expect(findKey(page, 'Logarithm')).toHaveAttribute('data-down', 'true');
  await expectDisplay(page, mirror.press('Logarithm'));
  await page.keyboard.up('E');
});

/** REQ-10: the decision of the user on 2026-12-26, el531th-behaviour.md, Computer keyboard. */
test.describe('Tab presses no key and moves the focus', () => {
  test('from Calcseum', async ({ page }) => {
    await open(page);
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('BODY');
    await page.keyboard.press('Tab');
    await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY');
    await page.keyboard.press('5');
    await expectDisplay(page, createMirror().press('Digit5'));
    await expect(display(page)).not.toHaveAttribute('aria-label', /2ndF/);
  });

  test('from the model', async ({ page }) => {
    await open(page);
    await focusModel(page);
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('IFRAME');
    expect(await findCode(page).evaluate(() => document.hasFocus())).toBe(true);
    await page.keyboard.press('Tab');
    await expect.poll(() => findCode(page).evaluate(() => document.hasFocus())).toBe(false);
    await click(page, 'Digit5');
    await expectDisplay(page, createMirror().press('Digit5'));
    await expect(display(page)).not.toHaveAttribute('aria-label', /2ndF/);
  });
});

test('other computer keys and shortcuts do nothing', async ({ page }) => {
  await open(page);
  await click(page, 'Digit7');
  const others: [string, string, Modifiers?][] = [
    ['q', 'KeyQ'], ['g', 'KeyG'], ['Escape', 'Escape'], ['End', 'End'], ['Tab', 'Tab'],
    ['5', 'Digit5', { ctrlKey: true }], ['e', 'KeyE', { altKey: true }], ['z', 'KeyZ', { metaKey: true }],
    ['Enter', 'Enter', { altKey: true }],
  ];
  for (const [key, code, init] of others) {
    await sendKey(page, 'keydown', key, code, init);
    await sendKey(page, 'keyup', key, code, init);
  }

  await sendKey(page, 'keydown', '8', 'Digit8'); // The messages keep their order, so the other keys arrived before.
  await sendKey(page, 'keyup', '8', 'Digit8');
  await expectDisplay(page, createMirror().press('Digit7', 'Digit8'));
});

/** REQ-10. Own choice, el531th-behaviour.md, Computer keyboard. */
test('a held computer key counts once', async ({ page }) => {
  await open(page);
  await page.keyboard.down('5');
  await page.keyboard.down('5'); // Playwright marks it as a repetition, as the browsers do.
  await page.keyboard.down('5');
  await expect(findKey(page, 'Digit5')).toHaveAttribute('data-down', 'true');
  await expectNumber(page, '5.');

  await page.keyboard.up('5');
  await expect(findKey(page, 'Digit5')).toHaveAttribute('data-down', 'false');
  await page.keyboard.press('6');
  await expectNumber(page, '56.');
});

test('a held computer key goes up when the window loses the focus', async ({ page }) => {
  await open(page);
  await sendKey(page, 'keydown', '5', 'Digit5');
  await expect(findKey(page, 'Digit5')).toHaveAttribute('data-down', 'true');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(findKey(page, 'Digit5')).toHaveAttribute('data-down', 'false');

  await sendKey(page, 'keydown', '5', 'Digit5', { repeat: true });
  await sendKey(page, 'keyup', '5', 'Digit5');
  await sendKey(page, 'keydown', '6', 'Digit6');
  await expectNumber(page, '56.');
});

test('after a shortcut with Meta, no key stays held', async ({ page }) => {
  await open(page);
  await sendKey(page, 'keydown', 'Meta', 'MetaLeft', { metaKey: true });
  await sendKey(page, 'keydown', '5', 'Digit5', { metaKey: true }); // macOS does not report that it goes up.
  await sendKey(page, 'keyup', 'Meta', 'MetaLeft');

  await sendKey(page, 'keydown', '5', 'Digit5');
  await expectNumber(page, '5.');
  await expect(findKey(page, 'Digit5')).toHaveAttribute('data-down', 'true');
});

test('a key counts when the mouse goes down, and goes up although the mouse left it', async ({ page }) => {
  await open(page);
  await findKey(page, 'Digit5').hover();
  await page.mouse.down();
  await expectNumber(page, '5.');
  await page.mouse.move(5, 300);
  await page.mouse.up();
  await expect(findKey(page, 'Digit5')).toHaveAttribute('data-down', 'false');
});

test('the right mouse button does nothing', async ({ page }) => {
  await open(page);
  await findKey(page, 'Digit5').click({ button: 'right' });
  await click(page, 'Digit4');
  await expectNumber(page, '4.');
});

/** REQ-09, REQ-10: e² from cosh 1.5 + sinh 1.5 = e^1.5. The number: the matrix of the plan. */
test.describe('( hyp cos 1.5 + hyp sin 1.5 ) x² = is 20.08553692', () => {
  const keys: El531thKey[] = [
    'OpenParenthesis', 'Hyperbolic', 'Cosine', 'Digit1', 'DecimalPoint', 'Digit5', 'Add', 'Hyperbolic', 'Sine', 'Digit1',
    'DecimalPoint', 'Digit5', 'CloseParenthesis', 'Square', 'Equals',
  ];

  test('by mouse', async ({ page }) => {
    await open(page);
    await click(page, ...keys);
    await expectNumber(page, '20.08553692');
  });

  test('by the computer keyboard', async ({ page }) => {
    await open(page);
    for (const key of ['(', 'h', 'o', '1', '.', '5', '+', 'H', 'S', '1', ',', '5', ')', 'c', 'Enter']) {
      await page.keyboard.press(key);
    }

    await expectNumber(page, '20.08553692');
  });

  test.describe('by touch', () => {
    test.use({ hasTouch: true, viewport: { width: 360, height: 640 } });

    test('in a small window', async ({ page }) => {
      await open(page);
      for (const key of keys) {
        await findKey(page, key).tap();
      }

      await expectNumber(page, '20.08553692');
      await expect(model(page).locator('[data-down=true]')).toHaveCount(0);
      expect(await drawing(page).evaluate((svg) => getComputedStyle(svg).touchAction)).toBe('manipulation');
    });
  });
});

/** REQ-24: G p. 26, with the upper line and the sign of the base. */
test('1AC in HEX is 110101100 in BIN', async ({ page }) => {
  await open(page);
  await click(page, 'SecondFunction', 'Multiply', 'Digit1', 'Power', 'Square');
  await expectDisplay(page, 'DEG HEX |  | 1AC');
  await click(page, 'SecondFunction', 'Divide');
  await expectDisplay(page, 'DEG BIN | 1AC▶BIN | 110101100');
});

/** REQ-24: M [13]. */
test('the mean of seven data is 75.71428571', async ({ page }) => {
  await open(page);
  await click(page, 'Mode', 'Digit1', 'Digit0');
  await expectDisplay(page, 'DEG STAT | Stat 0 | 0.');
  await click(page, 'Digit9', 'Digit5', 'MemoryAdd', 'Digit8', 'Digit0', 'MemoryAdd', 'MemoryAdd');
  await click(page, 'Digit7', 'Digit5', 'Store', 'Digit3', 'MemoryAdd', 'Digit5', 'Digit0', 'MemoryAdd');
  await expectDisplay(page, 'DEG STAT | DATA SET= | 5.');
  await click(page, 'Recall', 'Digit4');
  await expectDisplay(page, 'DEG STAT | ẋ= | 75.71428571');
});

/** REQ-10: Z is 2ndF, so Z S is sin⁻¹; T stays tan. The numbers: the matrix of the plan. */
test('Z S 0.8 Enter is 53.13010235, and T 45 Enter is 1', async ({ page }) => {
  await open(page);
  for (const key of ['Z', 'S', '0', '.', '8', 'Enter']) {
    await page.keyboard.press(key);
  }

  await expectNumber(page, '53.13010235');
  await page.keyboard.press('Delete');
  for (const key of ['T', '4', '5', 'Enter']) {
    await page.keyboard.press(key);
  }

  await expectNumber(page, '1.');
});

/** REQ-04: on the return, the EL-531TH starts again. */
test('after a change to another model and back, there are no earlier numbers', async ({ page }) => {
  await open(page);
  await click(page, 'Digit5', 'Digit7');
  await expectNumber(page, '57.');
  await choose(page, 'TI-Datamath');
  await expect(page.getByRole('group', { name: 'TI-Datamath' })).toBeVisible();
  await choose(page, 'Sharp EL-531TH');
  await expectReady(page);
  expect(await readDisplay(page)).toBe(startText);
});
