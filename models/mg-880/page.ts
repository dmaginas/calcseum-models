import { expect, type Frame, type Page } from '@playwright/test';
import { drawingSize } from './drawing';
import type { Mg880Key } from './key';

/** Helpers for the browser tests of the MG-880. It stands in the showcase of Calcseum, in a frame of its own. */
const name = 'Casio MG-880';

/**
 * Opens Calcseum with its shipped list; the MG-880 is the last model, so the page shows it at once.
 * @param digits The invaders of the game, else they are random.
 */
export async function open(page: Page, digits?: string): Promise<void> {
  await page.addInitScript((name) => {
    try {
      if (window === top) {
        localStorage.setItem('calcseum.last-model', name);
      }
    } catch {
      // The test refuses the storage.
    }
  }, name);
  if (digits !== undefined) {
    await page.route('**/models.json', async (route) => {
      const response = await route.fetch();
      const list = await response.json();
      list.models.find((model: { name: string }) => model.name === name).url += `?digits=${digits}`;
      await route.fulfill({ response, json: list });
    });
  }

  await page.goto('/');
  await expectReady(page);
}

export async function expectReady(page: Page): Promise<void> {
  await expect(page.locator('footer strong')).toHaveText(name);
  await expect(page.locator('iframe')).toBeVisible(); // Only now it gets the keys of the page.
  await expectDisplay(page, '0.');
}

/** What the page of the model contains. */
export const model = (page: Page) => page.frameLocator('iframe');

/** The page of the model itself, to run code in it. */
export const findCode = (page: Page): Frame => page.frames().find((frame) => frame.parentFrame() === page.mainFrame())!;

export const display = (page: Page) => model(page).getByRole('img');

/** The positions of the switch, as the drawing names them. */
export type PositionName = 'OFF' | 'Melody' | 'CAL';

export const position = (page: Page, name: PositionName) => model(page).getByRole('radio', { name });

export const findKey = (page: Page, key: Mg880Key) => model(page).locator(`[data-key="${key}"]`);

/** The label of the showcase. */
export const label = (page: Page) => page.locator('footer');

export const drawing = (page: Page) => model(page).getByRole('group', { name });

/** The lit signs and the text, without dark positions: `K 35.` */
export async function expectDisplay(page: Page, text: string): Promise<void> {
  await expect(display(page)).toHaveAttribute('aria-label', text);
}

export async function click(page: Page, ...keys: Mg880Key[]): Promise<void> {
  for (const key of keys) {
    await findKey(page, key).click();
  }
}

/** Chooses a model or an entry of the model in the menu. */
export async function choose(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('listitem').getByRole('button', { name }).click();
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

export async function clickAt(page: Page, x: number, y: number): Promise<void> {
  const place = await locate(page, x, y);
  await page.mouse.click(place.x, place.y);
}

/**
 * Clicks on the free front, so that the browser gives the keys of the computer directly to the model. Else they go through
 * a message of Calcseum and arrive a moment later.
 */
export const focusModel = (page: Page) => clickAt(page, 340, 320);

/** Sends a key event to Calcseum as a certain keyboard would. The message to the model arrives a moment later. */
export function sendKey(page: Page, type: 'keydown' | 'keyup', key: string, code: string, repeat = false): Promise<boolean> {
  return page.evaluate(
    ([type, init]) =>
      document.body.dispatchEvent(new KeyboardEvent(type, { ...init, bubbles: true, cancelable: true })),
    [type, { key, code, repeat }] as const,
  );
}
