import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { calcseum } from '../../tests/calcseum';
import { expectKeptFiles } from '../../tests/kept-files';
import { Screen } from './display-reader';
import { OwnRom } from './own-rom';
import {
  choose, chooseFile, chooseText, click, display, expectMenu, expectNotice, expectReady, findCode, findKey, loadText,
  noFileLine, open, readPicture, readStates, removeText, type RomFile, saveText, setHidden, waitUntilIdle,
} from './page';

/**
 * The ROM file in the showcase. This repository contains no ROM: most tests use a program of our own, which shows the
 * keys that are down as dark pixels, and the pixel at the bottom right always (own-rom.ts). Only the last tests need
 * the original, from `roms/gxrom-k` of Calcseum, and are skipped without it.
 */
const own: RomFile = { name: 'own.bin', content: OwnRom.create() };
const ownLine = 'Emulator: own.bin, revision Z';

/** The key viewer has drawn its first picture: only the pixel at the bottom right is dark. */
async function expectKeyViewer(page: Page, darkCount = 1): Promise<void> {
  await expect(display(page)).toBeVisible();
  await expect.poll(async () => (await readPicture(page)).darkCount).toBe(darkCount);
}

/** REQ-08 */
test('without a file, the display shows the notice and the menu says why', async ({ page }) => {
  await open(page);
  await expectMenu(page, noFileLine, chooseText);
  await click(page, 'On', 'Digit1');
  await expectNotice(page);
});

/** REQ-09 */
test('a valid file runs at once, and its removal brings the notice back', async ({ page }) => {
  await open(page);
  await chooseFile(page, own);
  await expectKeyViewer(page);
  await expectMenu(page, ownLine, chooseText, removeText, loadText, saveText);

  await findKey(page, 'Digit1').hover();
  await page.mouse.down();
  await expect(findKey(page, 'Digit1')).toHaveAttribute('data-down', 'true');
  await expectKeyViewer(page, 2);
  await page.mouse.up();
  await expect(findKey(page, 'Digit1')).toHaveAttribute('data-down', 'false');
  await expectKeyViewer(page);

  await choose(page, removeText);
  await expectNotice(page);
  await expectMenu(page, noFileLine, chooseText);

  await chooseFile(page, own); // The same file again
  await expectKeyViewer(page);
});

/** REQ-08, REQ-09, REQ-31, REQ-32 */
test.describe('a file that is not valid', () => {
  const changed = OwnRom.create();
  changed[0x1000] = changed[0x1000]! ^ 0x01;
  const files: [name: string, content: Uint8Array, line: string][] = [
    ['small.bin', new Uint8Array(1000), 'No program: small.bin has 1000 bytes instead of 524288'],
    ['empty.bin', new Uint8Array(0), 'No program: empty.bin has 0 bytes instead of 524288'],
    ['zeros.bin', new Uint8Array(524_288), 'No program: zeros.bin is not a program of the HP 48GX'],
    ['changed.bin', changed, 'No program: changed.bin is damaged, its checksum is wrong'],
    ['unreadable.bin', own.content, 'No program: unreadable.bin cannot be read'],
  ];

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const read = Blob.prototype.arrayBuffer;
      Blob.prototype.arrayBuffer = function () {
        const isReadable = !(this instanceof File) || this.name !== 'unreadable.bin';
        return isReadable ? read.call(this) : Promise.reject(new DOMException('Not readable', 'NotReadableError'));
      };
    });
    await open(page);
  });

  for (const [name, content, line] of files) {
    test(`${name} ends a running program, and the menu names the reason`, async ({ page }) => {
      await chooseFile(page, own);
      await expectKeyViewer(page);

      await chooseFile(page, { name, content });
      await expectNotice(page);
      await expectMenu(page, line, chooseText, removeText);
    });
  }

  test('comes back at the next visit until it is removed', async ({ page }) => {
    const [name, content, line] = files[0]!;
    await chooseFile(page, { name, content });
    await expectMenu(page, line, chooseText, removeText);
    await expectKeptFiles(page, name);

    await page.reload();
    await expectReady(page);
    await expectMenu(page, line, chooseText, removeText);

    await choose(page, removeText);
    await expectNotice(page);
    await expectMenu(page, noFileLine, chooseText);
    await expectKeptFiles(page);

    await page.reload();
    await expectReady(page);
    await page.waitForTimeout(300); // The file would arrive now.
    await expectMenu(page, noFileLine, chooseText);
  });
});

/** REQ-11: decision of 2026-12-27. The key viewer shows a held key only while it runs. */
test('while the page is hidden, the emulator stands still', async ({ page }) => {
  await open(page);
  await chooseFile(page, own);
  await expectKeyViewer(page);

  await setHidden(page, true);
  await findKey(page, 'Digit5').hover();
  await page.mouse.down();
  await expect(findKey(page, 'Digit5')).toHaveAttribute('data-down', 'true');
  await page.waitForTimeout(500); // Many steps of the emulator, if it still ran
  expect((await readPicture(page)).darkCount).toBe(1);

  await setHidden(page, false);
  await expectKeyViewer(page, 2);
  await page.mouse.up();
  await expectKeyViewer(page);
});

/** INV-1, INV-6 */
test('the file is sent nowhere, and the model stores only the state, without a part of the file', async ({ page }) => {
  /**
   * Everything that the page of the model stores, apart from the database with the state. Newer versions of Calcseum
   * keep a copy of the file in their own storage for the next visit, and check that themselves, so the page of Calcseum
   * does not count here. The model may have no access to a part.
   */
  const readStorage = () =>
    findCode(page).evaluate(async () => {
      const read = async (get: () => unknown) => {
        try {
          return JSON.stringify(await get());
        } catch {
          return 'no access';
        }
      };
      return [
        await read(() => ({ ...localStorage })),
        await read(() => ({ ...sessionStorage })),
        await read(() => document.cookie),
        await read(async () => (await indexedDB.databases()).map(({ name }) => name).filter((name) => name !== 'hp-48gx')),
        await read(() => caches.keys()),
      ];
    });

  await open(page);
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  page.on('websocket', (socket) => requests.push(socket.url()));
  const before = await readStorage();

  await chooseFile(page, own);
  await expectKeyViewer(page);
  await click(page, 'Digit1', 'Add');
  await page.waitForTimeout(300);
  expect(await readStorage()).toEqual(before);

  await choose(page, removeText);
  await expectNotice(page);
  expect(await readStorage()).toEqual(before);
  expect(requests).toEqual([]);

  // No 64 successive nibbles of the file, apart from parts of only one or two values, such as long zeros.
  const length = 64;
  const toDigits = (bytes: Uint8Array) =>
    Array.from(bytes, (value) => (value & 0xf).toString(16) + (value >> 4).toString(16)).join('');
  const listParts = (digits: string) =>
    Array.from({ length: digits.length - length + 1 }, (_, start) => digits.slice(start, start + length))
      .filter((part) => new Set(part).size > 2);
  const states = [...(await readStates(page)).values()];
  expect(states).toHaveLength(1);
  const parts = new Set(listParts(toDigits(own.content)));
  expect(parts.size).toBeGreaterThan(100);
  expect(listParts(toDigits(states[0]!)).filter((part) => parts.has(part))).toEqual([]);
});

/** REQ-07, REQ-09: only with the original program in Calcseum. */
test.describe('the original program', () => {
  const romPath = join(calcseum, 'roms/gxrom-k');
  test.skip(!existsSync(romPath), 'roms/gxrom-k is not in the folder of Calcseum');
  test.setTimeout(300_000); // The reader learns the fonts in an emulator of its own first.

  const readRom = (): RomFile => ({ name: 'gxrom-k', content: new Uint8Array(readFileSync(romPath)) });

  test('a changed byte is found', async ({ page }) => {
    const { content } = readRom();
    content[0x1000] = content[0x1000]! ^ 0x01;
    await open(page);
    await chooseFile(page, { name: 'gxrom-changed', content });
    await expectNotice(page);
    await expectMenu(page, 'No program: gxrom-changed is damaged, its checksum is wrong', chooseText, removeText);
  });

  test('NO, then 4.7 ENTER 2.1 yˣ shows 25.7872779682', async ({ page }) => {
    const { OriginalProgram } = await import('./original-program');
    const reader = OriginalProgram.reader;
    const read = async () => reader.read(new Screen([await readPicture(page)]));

    await open(page);
    await chooseFile(page, readRom());
    await expectMenu(page, 'Emulator: gxrom-k, revision K', chooseText, removeText, loadText, saveText);
    await expect.poll(async () => {
      const text = await read();
      return text.menu.some(text.isLabel('NO'));
    }, { timeout: 30_000 }).toBe(true);

    // NO clears the memory; the program takes keys only after it (hp48gx-hardware.md, 12.1).
    await click(page, 'F');
    await page.waitForTimeout(5000);
    await waitUntilIdle(page);
    await click(page, 'On');
    await waitUntilIdle(page);

    await click(page, 'Digit4', 'Point', 'Digit7', 'Enter', 'Digit2', 'Point', 'Digit1', 'Power');
    await expect.poll(async () => (await read()).shows('25.7872779682'), { timeout: 30_000 }).toBe(true);
  });
});
