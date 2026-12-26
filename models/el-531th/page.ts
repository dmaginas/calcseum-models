import { expect, type Frame, type Page } from '@playwright/test';
import { drawingSize } from './drawing';
import type { El531thKey } from './key';

/** Helpers for the browser tests of the EL-531TH. It stands in the showcase of Calcseum, in a frame of its own. */
export const name = 'Sharp EL-531TH';

/** Opens Calcseum with its shipped list and the EL-531TH as the last model, so the page shows it at once. */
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
  await expectDisplay(page, startText);
}

/** What the page of the model contains. */
export const model = (page: Page) => page.frameLocator('iframe');

/** The page of the model itself, to run code in it. */
export const findCode = (page: Page): Frame => page.frames().find((frame) => frame.parentFrame() === page.mainFrame())!;

export const display = (page: Page) => model(page).getByRole('img');

export const findKey = (page: Page, key: El531thKey) => model(page).locator(`[data-key="${key}"]`);

/** The label of the showcase. */
export const label = (page: Page) => page.locator('footer');

export const drawing = (page: Page) => model(page).getByRole('group', { name });

/**
 * The label of the display, see display-text.ts: the lit signs, the upper line, and the lower line with its exponent,
 * separated by ` | `, for example `DEG M | 0.32÷ | 1.6 ×10^19`.
 */
export async function expectDisplay(page: Page, text: string): Promise<void> {
  await expect(display(page)).toHaveAttribute('aria-label', text);
}

/** At the start: no equation, `0.`, and DEG. */
export const startText = 'DEG |  | 0.';

/** Only the lower line, with its exponent. */
export async function expectNumber(page: Page, number: string): Promise<void> {
  const escaped = number.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  await expect(display(page)).toHaveAttribute('aria-label', new RegExp(`\\| ${escaped}$`));
}

export const readDisplay = async (page: Page): Promise<string> => (await display(page).getAttribute('aria-label'))!;

export async function click(page: Page, ...keys: El531thKey[]): Promise<void> {
  for (const key of keys) {
    await findKey(page, key).click();
  }
}

/** Chooses a model or an entry of the model in the menu. */
export async function choose(page: Page, entry: string): Promise<void> {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('listitem').getByRole('button', { name: entry }).click();
}

/** The place in the window for a place in the drawing. */
export async function locate(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  const box = (await drawing(page).boundingBox())!;
  return { x: box.x + (x * box.width) / drawingSize.width, y: box.y + (y * box.height) / drawingSize.height };
}

export async function clickAt(page: Page, x: number, y: number): Promise<void> {
  const place = await locate(page, x, y);
  await page.mouse.click(place.x, place.y);
}

/**
 * Clicks on the free front, so that the browser gives the keys of the computer directly to the model. Else they go
 * through a message of Calcseum and arrive a moment later.
 */
export const focusModel = (page: Page) => clickAt(page, 400, 150);

export type Modifiers = Partial<Pick<KeyboardEvent, 'ctrlKey' | 'altKey' | 'metaKey' | 'shiftKey' | 'repeat'>>;

/**
 * Sends a key event to Calcseum as a certain keyboard layout would, and tells whether the browser may still react to it.
 * The message of Calcseum to the model arrives a moment later.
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
