import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { calcseum } from '../../tests/calcseum';
import { Screen } from './display-reader';
import type { Hp48gxKey } from './key';
import { OwnRom } from './own-rom';
import { chooseFile, display, findCode, findKey, model, open, readPicture } from './page';

/**
 * REQ-16: the computer keyboard, hp48gx-behaviour.md, section 6 (our own choice), as KeyboardTests.cs of the plugin.
 * Without a ROM file, the drawing shows the keys that are down; the key viewer of own-rom.ts shows what the emulator
 * hears; only the last test needs the original program, from `roms/gxrom-k` of Calcseum, and is skipped without it.
 */

type Modifiers = Partial<Pick<KeyboardEvent, 'ctrlKey' | 'altKey' | 'metaKey' | 'shiftKey' | 'repeat'>>;

/**
 * Sends a key event to Calcseum as a certain keyboard layout would. Calcseum passes it on to the model; the messages
 * keep their order.
 */
function sendKey(page: Page, type: 'keydown' | 'keyup', key: string, code: string, init: Modifiers = {}): Promise<boolean> {
  return page.evaluate(
    ([type, init]) => document.body.dispatchEvent(new KeyboardEvent(type, { ...init, bubbles: true, cancelable: true })),
    [type, { ...init, key, code }] as const,
  );
}

const downKeys = (page: Page) => model(page).locator('[data-down=true]');

/** Exactly these keys are down in the drawing. */
async function expectDown(page: Page, ...keys: Hp48gxKey[]): Promise<void> {
  await expect(downKeys(page)).toHaveCount(keys.length);
  for (const key of keys) {
    await expect(findKey(page, key)).toHaveAttribute('data-down', 'true');
  }
}

const shift = { shiftKey: true };

/** The keys with the white letters A to Z, in this order. */
const letterKeys: Hp48gxKey[] = [
  'A', 'B', 'C', 'D', 'E', 'F', 'Mth', 'Prg', 'Cst', 'Var', 'Up', 'Nxt', 'Tick', 'Sto', 'Eval', 'Left', 'Down', 'Right',
  'Sin', 'Cos', 'Tan', 'SquareRoot', 'Power', 'Reciprocal', 'ChangeSign', 'EnterExponent',
];

/** Each line of section 6: key, place on the keyboard, calculator key. */
const computerKeys: [key: string, code: string, expected: Hp48gxKey, init?: Modifiers][] = [
  ...Array.from('0123456789', (digit) => [digit, `Digit${digit}`, `Digit${digit}`] as [string, string, Hp48gxKey]),
  ...Array.from('0123456789', (digit) => [digit, `Numpad${digit}`, `Digit${digit}`] as [string, string, Hp48gxKey]),
  ['.', 'Period', 'Point'],
  [',', 'Comma', 'Point'],
  [',', 'NumpadDecimal', 'Point'], // German keyboard
  ['.', 'NumpadDecimal', 'Point'],
  ['+', 'BracketRight', 'Add'], // German keyboard
  ['-', 'Slash', 'Subtract'], // German keyboard
  ['*', 'BracketRight', 'Multiply', shift], // German keyboard
  ['/', 'Digit7', 'Divide', shift], // German keyboard
  ['+', 'Equal', 'Add', shift], // US keyboard
  ['-', 'Minus', 'Subtract'], // US keyboard
  ['*', 'Digit8', 'Multiply', shift], // US keyboard
  ['/', 'Slash', 'Divide'], // US keyboard
  ['+', 'NumpadAdd', 'Add'],
  ['-', 'NumpadSubtract', 'Subtract'],
  ['*', 'NumpadMultiply', 'Multiply'],
  ['/', 'NumpadDivide', 'Divide'],
  ...letterKeys.flatMap((key, index) => {
    const letter = String.fromCharCode(97 + index);
    const code = `Key${letter.toUpperCase()}`;
    return [[letter, code, key], [letter.toUpperCase(), code, key, shift]] as [string, string, Hp48gxKey, Modifiers?][];
  }),
  ["'", 'Quote', 'Tick'], // US keyboard
  ["'", 'Backslash', 'Tick', shift], // German keyboard
  [' ', 'Space', 'Space'],
  ['Enter', 'Enter', 'Enter'],
  ['Enter', 'NumpadEnter', 'Enter'],
  ['Backspace', 'Backspace', 'Backspace'],
  ['Delete', 'Delete', 'Delete'],
  ['ArrowLeft', 'ArrowLeft', 'Left'],
  ['ArrowRight', 'ArrowRight', 'Right'],
  ['ArrowUp', 'ArrowUp', 'Up'],
  ['ArrowDown', 'ArrowDown', 'Down'],
  ['PageUp', 'PageUp', 'LeftShift'],
  ['PageDown', 'PageDown', 'RightShift'],
  ['Home', 'Home', 'Alpha'],
  ['Escape', 'Escape', 'On'],
];

test('each computer key of section 6 holds its calculator key until it goes up', async ({ page }) => {
  await open(page);
  for (const [key, code, expected, init] of computerKeys) {
    await test.step(`${key} ${code}`, async () => {
      await sendKey(page, 'keydown', key, code, init);
      await expectDown(page, expected);
      await sendKey(page, 'keyup', key, code, init);
      await expectDown(page);
    });
  }
});

test('the keys on the keyboard of the page go down too', async ({ page }) => {
  await open(page);
  for (const [key, expected] of [['w', 'Power'], ['W', 'Power'], ['Escape', 'On'], ['PageUp', 'LeftShift']] as const) {
    await page.keyboard.down(key);
    await expectDown(page, expected);
    await page.keyboard.up(key);
    await expectDown(page);
  }
});

test('several computer keys hold all their keys: Esc and C together', async ({ page }) => {
  await open(page);
  await sendKey(page, 'keydown', 'Escape', 'Escape');
  await expectDown(page, 'On');
  await sendKey(page, 'keydown', 'c', 'KeyC');
  await expectDown(page, 'On', 'C');
  await sendKey(page, 'keyup', 'c', 'KeyC');
  await expectDown(page, 'On');
  await sendKey(page, 'keyup', 'Escape', 'Escape');
  await expectDown(page);
});

test('other computer keys and shortcuts press nothing', async ({ page }) => {
  await open(page);
  const others: [string, string, Modifiers?][] = [
    ['Tab', 'Tab'], ['End', 'End'], ['F1', 'F1'], ['Insert', 'Insert'], ['%', 'Digit5', shift], ['ß', 'Minus'],
    ['c', 'KeyC', { ctrlKey: true }], ['a', 'KeyA', { altKey: true }], ['e', 'KeyE', { metaKey: true }],
    ['@', 'KeyQ', { ctrlKey: true, altKey: true }], // AltGr on a German keyboard
    ['ArrowLeft', 'ArrowLeft', { altKey: true }], ['5', 'Digit5', { ctrlKey: true }],
  ];
  for (const [key, code, init] of others) {
    await sendKey(page, 'keydown', key, code, init);
  }

  await sendKey(page, 'keydown', '8', 'Digit8'); // The messages keep their order, so the other keys arrived before.
  await expectDown(page, 'Digit8');
  for (const [key, code, init] of others) {
    await sendKey(page, 'keyup', key, code, init);
  }

  await sendKey(page, 'keyup', '8', 'Digit8');
  await expectDown(page);
});

/** The user lets Ctrl go and still holds the letter, which the system then repeats. */
test('a shortcut does not become a key, and a repeated key counts once', async ({ page }) => {
  await open(page);
  await sendKey(page, 'keydown', 'c', 'KeyC', { ctrlKey: true });
  await sendKey(page, 'keydown', 'c', 'KeyC', { repeat: true });
  await sendKey(page, 'keydown', '8', 'Digit8');
  await expectDown(page, 'Digit8');
  await sendKey(page, 'keyup', 'c', 'KeyC');
  await sendKey(page, 'keyup', '8', 'Digit8');
  await expectDown(page);

  await sendKey(page, 'keydown', 'c', 'KeyC');
  await expectDown(page, 'C');
  await sendKey(page, 'keyup', 'c', 'KeyC');
  await expectDown(page);
});

/** The character of the key is another one when it goes up. */
test('a key goes up also if Shift went up first', async ({ page }) => {
  await open(page);
  await sendKey(page, 'keydown', '/', 'Digit7', shift);
  await expectDown(page, 'Divide');
  await sendKey(page, 'keyup', '7', 'Digit7');
  await expectDown(page);
});

test('after a shortcut with Meta, no key stays held', async ({ page }) => {
  await open(page);
  await sendKey(page, 'keydown', '5', 'Digit5');
  await expectDown(page, 'Digit5');
  await sendKey(page, 'keydown', 'Meta', 'MetaLeft', { metaKey: true });
  await sendKey(page, 'keyup', 'Meta', 'MetaLeft'); // macOS does not report that 5 goes up.
  await expectDown(page);
});

test.describe('a held computer key goes up when the keyboard is lost', () => {
  test('the window of Calcseum loses the focus', async ({ page }) => {
    await open(page);
    await sendKey(page, 'keydown', '5', 'Digit5');
    await sendKey(page, 'keydown', 'Escape', 'Escape');
    await expectDown(page, 'Digit5', 'On');
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await expectDown(page);
  });

  test('the page of the model loses the focus', async ({ page }) => {
    await open(page);
    await sendKey(page, 'keydown', '5', 'Digit5');
    await expectDown(page, 'Digit5');
    await findCode(page).evaluate(() => window.dispatchEvent(new Event('blur')));
    await expectDown(page);
  });

  test('the menu opens', async ({ page }) => {
    await open(page);
    await sendKey(page, 'keydown', '5', 'Digit5');
    await expectDown(page, 'Digit5');
    await page.getByRole('button', { name: 'Menu' }).click();
    await expectDown(page);
    await page.keyboard.press('Escape'); // It closes the menu and presses no key.
    await expect(page.locator('li.engine')).toHaveCount(0);
    await sendKey(page, 'keyup', '5', 'Digit5');
    await expectDown(page);
  });
});

test('a key held by the mouse and a computer key goes up when both let go', async ({ page }) => {
  await open(page);
  await sendKey(page, 'keydown', '5', 'Digit5');
  await findKey(page, 'Digit5').hover();
  await page.mouse.down();
  await sendKey(page, 'keyup', '5', 'Digit5');
  await expectDown(page, 'Digit5');
  await page.mouse.up();
  await expectDown(page);
});

/** The key viewer of own-rom.ts: a dark pixel for each key that is down, and always the one at the bottom right. */
test('the emulator hears the computer keys while they are down', async ({ page }) => {
  const expectDarkCount = (count: number) =>
    expect.poll(async () => (await readPicture(page)).darkCount).toBe(count);

  await open(page);
  await chooseFile(page, { name: 'own.bin', content: OwnRom.create() });
  await expect(display(page)).toBeVisible();
  await expectDarkCount(1);

  await sendKey(page, 'keydown', '5', 'Digit5');
  await sendKey(page, 'keydown', '5', 'Digit5', { repeat: true });
  await expectDarkCount(2);
  await sendKey(page, 'keydown', 'Escape', 'Escape');
  await expectDarkCount(3);
  await sendKey(page, 'keyup', '5', 'Digit5');
  await expectDarkCount(2);
  await sendKey(page, 'keyup', 'Escape', 'Escape');
  await expectDarkCount(1);
});

/** REQ-16: only with the original program in Calcseum. UG 3-2 (power) and UG 5-16 (ON-C clears the stack). */
test.describe('the original program', () => {
  const romPath = join(calcseum, 'roms/gxrom-k');
  test.skip(!existsSync(romPath), 'roms/gxrom-k is not in the folder of Calcseum');
  test.setTimeout(300_000); // The reader learns the fonts in an emulator of its own first.

  /** Waits until the display stays the same while the program is not busy. */
  async function waitUntilIdle(page: Page): Promise<void> {
    let before = '';
    let calm = 0;
    while (calm < 5) {
      await page.waitForTimeout(100);
      const pixels = (await display(page).getAttribute('data-pixels')) ?? '';
      const isBusy = (Number(await display(page).getAttribute('data-annunciators')) & 16) !== 0;
      calm = pixels === before && !isBusy ? calm + 1 : 0;
      before = pixels;
    }
  }

  test('only from the keyboard: 4.7 Enter 2.1 W shows 25.7872779682, and Esc with C clears the stack', async ({ page }) => {
    const { OriginalProgram } = await import('./original-program');
    const reader = OriginalProgram.reader;
    const read = async () => reader.read(new Screen([await readPicture(page)]));
    const lastLines = async (count: number) => (await read()).lines.slice(-count).map((line) => line.text);

    /** Each key goes down and up on the keyboard of the page, which Calcseum passes on to the model. */
    async function type(...keys: string[]): Promise<void> {
      for (const key of keys) {
        await page.keyboard.press(key);
        await page.waitForTimeout(100);
      }
    }

    await open(page);
    await chooseFile(page, { name: 'gxrom-k', content: new Uint8Array(readFileSync(romPath)) });
    await expect.poll(async () => {
      const text = await read();
      return text.menu.some(text.isLabel('NO'));
    }, { timeout: 30_000 }).toBe(true);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur()); // Enter would press the menu button.

    // NO clears the memory; the program takes keys only after it (hp48gx-hardware.md, 12.1).
    await type('f');
    await page.waitForTimeout(5000);
    await waitUntilIdle(page);
    await type('Escape');
    await waitUntilIdle(page);

    await type('4', '.', '7', 'Enter', '2', '.', '1', 'w');
    await expect.poll(async () => (await read()).shows('25.7872779682'), { timeout: 30_000 }).toBe(true);

    await page.keyboard.down('Escape');
    await page.waitForTimeout(200);
    await page.keyboard.down('c');
    await page.waitForTimeout(200);
    await page.keyboard.up('c');
    await page.keyboard.up('Escape');
    await expectDown(page);
    await expect.poll(() => lastLines(4), { timeout: 30_000 }).toEqual(['4:', '3:', '2:', '1:']);
  });
});
