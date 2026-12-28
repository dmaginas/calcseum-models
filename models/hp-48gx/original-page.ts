import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { type DisplayText, Screen } from './display-reader';
import { OriginalProgram, romName, romPath } from './original-program';
import { chooseFile, click, open, readPicture, type RomFile, waitUntilIdle } from './page';
import { parseKeys } from './shared-cases';

/** Helpers for the browser tests with the original program. Use them only if `hasRom` of original-program.ts is true. */

export const readOriginal = (): RomFile => ({ name: romName, content: new Uint8Array(readFileSync(romPath)) });

export const read = async (page: Page): Promise<DisplayText> =>
  OriginalProgram.reader.read(new Screen([await readPicture(page)]));

/** The last lines above the menu. */
export const readLines = async (page: Page, count: number): Promise<string[]> =>
  (await read(page)).lines.slice(-count).map(({ text }) => text);

/**
 * Presses the keys as the shared cases write them, and each only when the program has finished the one before. The
 * picture does not help here, because the cursor blinks.
 */
export async function press(page: Page, keys: string): Promise<void> {
  for (const { key } of parseKeys(keys)) {
    await click(page, key!);
    for (let calm = 0; calm < 4;) {
      await page.waitForTimeout(50);
      calm = (await isBusy(page)) ? 0 : calm + 1;
    }
  }
}

/** The program shows its sign for busy. */
export const isBusy = async (page: Page): Promise<boolean> => ((await readPicture(page)).annunciators & 16) !== 0;

export const waitForQuestion = (page: Page): Promise<void> =>
  expect.poll(async () => (await read(page)).shows('Try To Recover Memory?'), { timeout: 30_000 }).toBe(true);

/** NO clears the memory; the program takes keys only after it (hp48gx-hardware.md, 12.1). ON clears the message. */
export async function answerNo(page: Page): Promise<void> {
  await click(page, 'F');
  await page.waitForTimeout(5000);
  await waitUntilIdle(page);
  await press(page, 'ON');
}

export async function startWithEmptyStack(page: Page): Promise<void> {
  expect(OriginalProgram.reader).toBeDefined(); // It learns the fonts now, and not while something waits.
  await open(page);
  await chooseFile(page, readOriginal());
  await waitForQuestion(page);
  await answerNo(page);
}
