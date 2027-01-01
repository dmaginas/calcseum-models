import { expect, type Frame, type Page } from '@playwright/test';
import { describeScreen } from './display-text';
import { drawingSize } from './drawing';
import type { Ti30xKey } from './key';
import { findKeys } from './shared-cases';
import { Ti30xCalculator } from './ti30x-calculator';

/** Helpers for the browser tests of the TI-30X Plus. It stands in the showcase of Calcseum, in a frame of its own. */
export const name = 'TI-30X Plus MathPrint';

/** Opens Calcseum with its shipped list; the TI-30X Plus is the last model, so the page shows it at once. */
export async function open(page: Page): Promise<void> {
  await page.addInitScript((name) => {
    try {
      if (window === top) {
        localStorage.setItem('calcseum.last-model', name);
      }
    } catch {
      // The test refuses the storage.
    }
  }, name);
  await page.goto('/');
  await expectReady(page);
}

export async function expectReady(page: Page): Promise<void> {
  await expect(page.locator('footer strong')).toHaveText(name);
  await expect(page.locator('iframe')).toBeVisible(); // Only now it gets the keys of the page.
  await expect(display(page)).toBeVisible();
}

/**
 * Opens the calculator. From now on, the time passes only in `page.clock`.
 * @param hasTimers False for a browser that stops the timers, as it can for a hidden page.
 */
export async function openWithClock(page: Page, hasTimers = true): Promise<void> {
  const start = new Date('2027-01-01T10:00:00Z');
  await page.clock.install({ time: new Date(start.getTime() - 60_000) });
  if (!hasTimers) {
    await page.addInitScript(() => {
      if (window !== top) {
        window.setInterval = (() => 0) as unknown as typeof window.setInterval;
      }
    });
  }

  await open(page);
  await page.clock.pauseAt(start);
}

/** What the page of the model contains. */
export const model = (page: Page) => page.frameLocator('iframe');

/** The page of the model itself, to run code in it. */
export const findCode = (page: Page): Frame => page.frames().find((frame) => frame.parentFrame() === page.mainFrame())!;

export const display = (page: Page) => model(page).getByRole('img');

export const findKey = (page: Page, key: Ti30xKey) => model(page).locator(`[data-key="${key}"]`);

/** All keys that are drawn as pressed. */
export const downKeys = (page: Page) => model(page).locator('[data-down=true]');

/** The label of the showcase. */
export const label = (page: Page) => page.locator('footer');

export const drawing = (page: Page) => model(page).getByRole('group', { name });

/** The signs and the lines of the display, see display-text.ts: `DEG | {1/2}|{1/2}; `. */
export async function expectDisplay(page: Page, text: string | RegExp): Promise<void> {
  await expect(display(page)).toHaveAttribute('aria-label', text);
}

/** At the start, and after a reload with an empty history. */
export const startText = 'DEG | ';

/** The display that the engine shows after these keys. */
export function calculate(...keys: Ti30xKey[]): string {
  const calculator = new Ti30xCalculator(1);
  keys.forEach((key) => calculator.press(key));
  return describeScreen(calculator.screen);
}

/** Clicks the keys, written as in the shared cases. */
export async function click(page: Page, keys: string): Promise<void> {
  for (const key of findKeys(keys)) {
    await clickKey(page, key);
  }
}

export async function clickKey(page: Page, key: Ti30xKey): Promise<void> {
  const place = await locateKey(page, key);
  await page.mouse.click(place.x, place.y);
}

/** A place on the key that takes it: the middle of the bounds, but for a quarter of the pad a place between both. */
export async function locateKey(page: Page, key: Ti30xKey): Promise<{ x: number; y: number }> {
  const place = quarters[key];
  if (place) {
    return locate(page, ...place);
  }

  const box = (await findKey(page, key).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** ti30x-look.md, Keys: a place in each quarter of the arrow pad. */
export const quarters: Partial<Record<Ti30xKey, [x: number, y: number]>> = {
  Left: [540, 775], Right: [640, 775], Up: [590, 745], Down: [590, 805],
};

/** Chooses a model or an entry of the model in the menu. */
export async function choose(page: Page, entry: string): Promise<void> {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('listitem').getByRole('button', { name: entry }).click();
}

/** Hides the page of the model, or shows it again, as another tab of the browser would. */
export const setHidden = (page: Page, hidden: boolean): Promise<void> =>
  findCode(page).evaluate((hidden) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);

/** The place in the window for a place in the drawing. */
export async function locate(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  const box = (await drawing(page).boundingBox())!;
  return { x: box.x + (x * box.width) / drawingSize.width, y: box.y + (y * box.height) / drawingSize.height };
}

/**
 * Clicks on the free front, so that the browser gives the keys of the computer directly to the model. Else they go
 * through a message of Calcseum and arrive a moment later.
 */
export async function focusModel(page: Page): Promise<void> {
  const place = await locate(page, 400, 60);
  await page.mouse.click(place.x, place.y);
}

export type Modifiers = Partial<Pick<KeyboardEvent, 'ctrlKey' | 'altKey' | 'metaKey' | 'shiftKey' | 'repeat'>>;

/**
 * Sends a key event to Calcseum as a certain keyboard layout would. The message of Calcseum to the model arrives a moment
 * later.
 */
export function sendKey(
  page: Page, type: 'keydown' | 'keyup', key: string, code: string, init: Modifiers = {},
): Promise<boolean> {
  return page.evaluate(
    ([type, init]) =>
      document.body.dispatchEvent(new KeyboardEvent(type, { ...init, bubbles: true, cancelable: true })),
    [type, { ...init, key, code }] as const,
  );
}
