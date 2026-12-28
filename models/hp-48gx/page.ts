import { expect, type Frame, type Page } from '@playwright/test';
import type { PictureLike } from './display-reader';
import { drawingSize } from './drawing';
import type { Hp48gxKey } from './key';

/** Helpers for the browser tests of the HP 48GX. It stands in the showcase of Calcseum, in a frame of its own. */
export const name = 'HP 48GX';

export const chooseText = 'Choose ROM file…';
export const removeText = 'Remove ROM file';
export const loadText = 'Load object…';
export const saveText = 'Save object…';
export const soundText = 'Sound';

/** The entries of the slots, with the sizes of hp48gx-hardware.md, 12.6. */
export const newCardText = (slot: number, size: string) => `Slot ${slot}: New RAM card ${size}`;
export const cardFileText = (slot: number) => `Slot ${slot}: Card from file…`;
export const saveCardText = (slot: number) => `Slot ${slot}: Save card…`;
export const removeCardText = (slot: number) => `Slot ${slot}: Remove card`;
export const usedSlotTexts = (slot: number) => [saveCardText(slot), removeCardText(slot)];
export const emptySlot1Texts = [...['32 KB', '128 KB'].map((size) => newCardText(1, size)), cardFileText(1)];
export const emptySlot2Texts = [
  ...['32 KB', '128 KB', '512 KB', '1 MB', '2 MB', '4 MB'].map((size) => newCardText(2, size)), cardFileText(2),
];

/** The entries of a program that runs, before those of the slots; and all of them with both slots empty. */
export const programTexts = [chooseText, removeText, loadText, saveText];
export const programTextsWithEmptySlots = [...programTexts, ...emptySlot1Texts, ...emptySlot2Texts];

export const noFileLine = 'No program: no ROM file chosen';

/** Opens Calcseum with its shipped list and the HP 48GX as the last model, so the page shows it at once. */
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
  await expectNotice(page);
}

/** What the page of the model contains. */
export const model = (page: Page) => page.frameLocator('iframe');

/** The page of the model itself, to run code in it. */
export const findCode = (page: Page): Frame => page.frames().find((frame) => frame.parentFrame() === page.mainFrame())!;

/** The picture in its canvas; it is there only while a program runs. */
export const display = (page: Page) => model(page).getByRole('img', { name: 'Display' });

export const findKey = (page: Page, key: Hp48gxKey) => model(page).locator(`[data-key="${key}"]`);

export const drawing = (page: Page) => model(page).getByRole('group', { name });

/** Without a valid ROM file, the display says so, and there is no picture. */
export async function expectNotice(page: Page): Promise<void> {
  // The lines are outlines of letters; each is a picture with its text as name.
  await expect(model(page).getByRole('img', { name: 'ROM FILE MISSING' })).toBeVisible();
  await expect(model(page).getByRole('img', { name: 'Choose it in the menu' })).toBeVisible();
  await expect(display(page)).toHaveCount(0);
}

/** The picture that the page shows, from the text of the canvas. */
export async function readPicture(page: Page): Promise<PictureLike & { darkCount: number }> {
  const canvas = display(page);
  const pixels = (await canvas.getAttribute('data-pixels')) ?? '';
  const annunciators = Number(await canvas.getAttribute('data-annunciators'));
  if (pixels.length !== 131 * 64) {
    throw new Error(`The display has ${pixels.length} pixels.`);
  }

  return {
    annunciators,
    isDark: (x, y) => pixels[y * 131 + x] === '1',
    darkCount: [...pixels].filter((pixel) => pixel === '1').length,
  };
}

/** The number of keys that the display shows, for the programs of own-rom.ts that count them. */
export async function expectCount(page: Page, count: number): Promise<void> {
  await expect(display(page)).toBeVisible();
  await expect.poll(async () => {
    const picture = await readPicture(page);
    return Array.from({ length: 20 }, (_, x) => (picture.isDark(x, 0) ? 2 ** x : 0)).reduce((sum, bit) => sum + bit);
  }).toBe(count);
}

/** Waits until the display stays the same while the program is not busy. */
export async function waitUntilIdle(page: Page): Promise<void> {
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

export async function click(page: Page, ...keys: Hp48gxKey[]): Promise<void> {
  for (const key of keys) {
    await findKey(page, key).click();
  }
}

/** Chooses a model or an entry of the model in the menu. */
export async function choose(page: Page, entry: string): Promise<void> {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('listitem').getByRole('button', { name: entry }).click();
}

/** A file that the user selects: a ROM, or an object. */
export interface RomFile {
  name: string;
  content: Uint8Array;
}

export async function chooseFile(page: Page, { name, content }: RomFile, entry = chooseText): Promise<void> {
  const opened = page.waitForEvent('filechooser');
  await choose(page, entry);
  await (await opened).setFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(content) });
}

/** The message over the calculator; it is there only until it is closed. */
export const message = (page: Page) => model(page).getByRole('alertdialog');

export const expectMessage = (page: Page, reason: string | RegExp, timeout?: number): Promise<void> =>
  expect(message(page).locator('p')).toHaveText(reason, { timeout });

/** The line about the engine, and all entries of the model after it. `Sound` is always the last of them. */
export async function expectMenu(page: Page, line: string, ...entries: string[]): Promise<void> {
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.locator('li.engine')).toHaveText(line);
  await expect(page.locator('li.engine ~ li')).toHaveText([...entries, soundText, 'Licences']);
  await page.keyboard.press('Escape');
  await expect(page.locator('li.engine')).toHaveCount(0);
}

/** Hides the page of the model, or shows it again, as another tab of the browser would. */
export const setHidden = (page: Page, hidden: boolean): Promise<void> =>
  findCode(page).evaluate((hidden) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);

/**
 * The states that the browser keeps for the HP 48GX, by the hash of their ROM. state-store.ts describes the storage,
 * which belongs to the page of the model.
 */
export async function readStates(page: Page): Promise<Map<string, Uint8Array>> {
  const entries = await findCode(page).evaluate(async () => {
    // Opening a database that is missing would create it without its store.
    if (!(await indexedDB.databases()).some(({ name }) => name === 'hp-48gx')) {
      return [];
    }

    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('hp-48gx');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      const store = database.transaction('states').objectStore('states');
      const read = <T>(request: IDBRequest<T>) =>
        new Promise<T>((resolve, reject) => {
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      const [keys, states] = await Promise.all([read(store.getAllKeys()), read(store.getAll())]);
      return keys.map((key, i) =>
        [String(key), Array.from(states[i] as Uint8Array, (value) => String.fromCharCode(value)).join('')] as const);
    } finally {
      database.close();
    }
  });
  return new Map(entries.map(([key, text]) => [key, new Uint8Array(Buffer.from(text, 'latin1'))]));
}

/** Replaces the state that the browser keeps under this key. */
export const writeState = (page: Page, key: string, state: Uint8Array): Promise<void> =>
  findCode(page).evaluate(async ([key, text]) => {
    const database = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('hp-48gx');
      request.onsuccess = () => resolve(request.result);
    });
    await new Promise<void>((resolve) => {
      const transaction = database.transaction('states', 'readwrite');
      transaction.objectStore('states').put(Uint8Array.from(text, (letter) => letter.charCodeAt(0)), key);
      transaction.oncomplete = () => resolve();
    });
    database.close();
  }, [key, Buffer.from(state).toString('latin1')] as const);

/** The place in the window for a place in the drawing. */
export async function locate(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  const box = (await drawing(page).boundingBox())!;
  return { x: box.x + (x * box.width) / drawingSize.width, y: box.y + (y * box.height) / drawingSize.height };
}

/** Lists the calculator keys that go down from now on, each time it is called those since the call before. */
export async function recordKeys(page: Page): Promise<() => Promise<string[]>> {
  const list = await findCode(page).evaluateHandle(() => {
    const keys: string[] = [];
    new MutationObserver((changes) => {
      for (const { target } of changes) {
        const { down, key } = (target as SVGElement).dataset;
        if (down === 'true') {
          keys.push(key!);
        }
      }
    }).observe(document.body, { subtree: true, attributeFilter: ['data-down'] });
    return keys;
  });
  return () => list.evaluate((keys) => keys.splice(0));
}
