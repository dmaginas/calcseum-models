import { expect, type Frame, type Page } from '@playwright/test';
import { drawingSize, origin } from './drawing';
import type { Cfx400Key } from './key';
import { findKey as findNamedKey } from './shared-cases';

/** Helpers for the browser tests of the CFX-400. It stands in the showcase of Calcseum, in a frame of its own. */
export const name = 'Casio CFX-400';

/**
 * Tuesday, 30 June 2026. The tests run in UTC. The watch draws only at a frame, about each 16 ms, so the start is a little
 * after the full second: after whole seconds, the last frame has the right second too.
 */
export const startTime = '2026-06-30T10:00:00.100Z';

/** Opens Calcseum with its shipped list; the CFX-400 is the last model, so the page shows it at once. */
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

/** Opens the watch at `startTime`. From now on, the time passes only in `page.clock`. */
export async function openWithClock(page: Page): Promise<void> {
  await page.clock.install({ time: new Date(new Date(startTime).getTime() - 60_000) });
  await open(page);
  await page.clock.pauseAt(new Date(startTime));
  await expectDisplay(page, 'TU 6-30 10:00 00:AM');
}

/** What the page of the model contains. */
export const model = (page: Page) => page.frameLocator('iframe');

/** The page of the model itself, to run code in it. */
export const findCode = (page: Page): Frame => page.frames().find((frame) => frame.parentFrame() === page.mainFrame())!;

export const display = (page: Page) => model(page).getByRole('img');

export const findKey = (page: Page, key: Cfx400Key) => model(page).locator(`[data-key="${key}"]`);

/** All keys that are down. */
export const downKeys = (page: Page) => model(page).locator('[data-down=true]');

export const drawing = (page: Page) => model(page).getByRole('group', { name });

/** The display in the notation of the shared cases, see display-text.ts. */
export async function expectDisplay(page: Page, text: string | RegExp): Promise<void> {
  await expect(display(page)).toHaveAttribute('aria-label', text);
}

/** Clicks the keys, written as in the shared cases. */
export async function click(page: Page, keys: string): Promise<void> {
  for (const key of keys) {
    await findKey(page, findNamedKey(key)).click();
  }
}

/** Hides the page of the model, or shows it again, as another tab of the browser would. */
export const setHidden = (page: Page, hidden: boolean): Promise<void> =>
  findCode(page).evaluate((hidden) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);

/** The place in the window for a place in the units of cfx400-look.md. */
export async function locate(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  const box = (await drawing(page).boundingBox())!;
  const scale = box.width / drawingSize.width;
  return { x: box.x + (x + origin) * scale, y: box.y + y * scale };
}

export async function clickAt(page: Page, x: number, y: number): Promise<void> {
  const place = await locate(page, x, y);
  await page.mouse.click(place.x, place.y);
}

/**
 * Clicks on the free case, so that the browser gives the keys of the computer directly to the model. Else they go through a
 * message of Calcseum and arrive a moment later.
 */
export const focusModel = (page: Page) => clickAt(page, 170, 202);

interface KeyInit {
  key: string;
  code: string;
  ctrlKey?: boolean;
}

/** Sends a key event to Calcseum as a certain keyboard would. The message to the model arrives a moment later. */
export function sendKey(page: Page, type: 'keydown' | 'keyup', init: KeyInit): Promise<boolean> {
  return page.evaluate(
    ([type, init]) =>
      document.body.dispatchEvent(new KeyboardEvent(type, { ...init, bubbles: true, cancelable: true })),
    [type, init] as const,
  );
}

export const holders = ['mouse', 'touch', 'computer key'] as const;

/** Holds a button by mouse, by touch, which only Chromium can, or by the computer key with its letter. */
export async function holdButton(page: Page, holder: (typeof holders)[number], button: 'B' | 'C' | 'L' | 'A') {
  if (holder === 'computer key') {
    await focusModel(page);
    await page.keyboard.down(button.toLowerCase());
    return { release: () => page.keyboard.up(button.toLowerCase()) };
  }

  const box = (await findKey(page, button).locator('[data-part=area]').boundingBox())!;
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  if (holder === 'mouse') {
    await page.mouse.move(middle.x, middle.y);
    await page.mouse.down();
    return { release: () => page.mouse.up() };
  }

  const client = await page.context().newCDPSession(page);
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [middle] });

  // A finger never stays completely still.
  await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: middle.x + 3, y: middle.y + 3 }] });
  return { release: () => client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) };
}
