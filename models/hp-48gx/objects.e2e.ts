import { readFileSync } from 'node:fs';
import { type Download, expect, type Page, test } from '@playwright/test';
import { expectKeptFiles } from '../../tests/kept-files';
import { Screen } from './display-reader';
import { Hp48gxEmulator } from './emulator';
import { isBusy, press, readLines, readOriginal, startWithEmptyStack } from './original-page';
import { hasRom, OriginalProgram, readRom } from './original-program';
import { OwnRom } from './own-rom';
import {
  choose, chooseFile, chooseText, click, display, expectCount, expectMenu, expectMessage, expectNotice, findCode, findKey,
  loadText, message, model, noFileLine, open, programTextsWithEmptySlots, readStates, removeText, type RomFile,
  saveText, setHidden, waitUntilIdle,
} from './page';
import { hashRom, unwrapState } from './state-frame';

/**
 * REQ-18, REQ-19, REQ-20: objects as files, by hp48gx-objects.md of Calcseum. The message, the limits of the page, and the
 * end at a change of the ROM need only programs of our own (own-rom.ts). The tests with a real stack need the original
 * program, from `roms/gxrom-k` of Calcseum, and are skipped without it. No object here comes from another author.
 */

/** The bytes of `« 2 * »`, two nibbles in each, the lower one first (hp48gx-objects.md, 1.3, measured). */
const program = Buffer.concat([
  Buffer.from('HPHP48-K'),
  Buffer.from('D9D20E1632ED2A2EEDA193632B2130'.replace(/(.)(.)/g, '$2$1'), 'hex'),
]);
const binaryFile: RomFile = { name: 'double.hp', content: program };

/** The same program as text, by hp48gx-objects.md, 2.1 to 2.3. */
const textFile: RomFile = { name: 'double.txt', content: Buffer.from('%%HP: T(3)A(D)F(.);\r\n\\<< 2 * \\>>\r\n') };

const otherRevision: RomFile = { name: 'z.bin', content: OwnRom.createPressCounter().toFile('Z') };

/** Each key keeps it busy for 7 s of silence. Then it sleeps, and shows no stack, because it has none. */
const busy: RomFile = { name: 'busy.bin', content: OwnRom.createBeeper({ frequency: 0, seconds: 7 }).toFile('K') };

/** It sleeps with an empty stack in its RAM, so the engine loads and saves in it. EVAL does nothing. */
const stack: RomFile = { name: 'stack.bin', content: OwnRom.createStackWait().toFile('K') };

/** It never sleeps, so a load waits without an end. */
const endless: RomFile = { name: 'endless.bin', content: OwnRom.createBusy().toFile('K') };

/** As {@link stack}, but it never comes back from the first key, so the exchange of a text never ends. */
const stuck: RomFile = {
  name: 'stuck.bin',
  content: OwnRom.createStackWait().at(OwnRom.interrupt).goto(OwnRom.interrupt).toFile('K'),
};

const revisionReason = 'Objects can be loaded and saved only with revision K of the ROM; this one is revision Z.';
const busyReason = 'The calculator is still busy, so nothing was saved. Try again when it waits for a key.';
const emptyReason = 'The stack is empty, so there is nothing to save.';
const noStackReason = /^The calculator does not show the stack/;

const loadFile = (page: Page, file: RomFile) => chooseFile(page, file, loadText);

/** All downloads from now on. */
function recordDownloads(page: Page): Download[] {
  const downloads: Download[] = [];
  page.on('download', (download) => downloads.push(download));
  return downloads;
}

/** All addresses that the pages ask for from now on. The address of a download lies in the browser itself. */
function recordRequests(page: Page): string[] {
  const requests: string[] = [];
  page.on('request', (request) => request.url().startsWith('blob:') || requests.push(request.url()));
  page.on('websocket', (socket) => requests.push(socket.url()));
  return requests;
}

/** The bytes of a download, after a check of its name. */
async function readDownload(download: Download): Promise<Buffer> {
  expect(download.suggestedFilename()).toBe('object.hp');
  return readFileSync(await download.path());
}

/** The browser reads the file `slow.hp` only after this time. */
const slowDown = (page: Page, milliseconds: number) =>
  page.addInitScript((milliseconds) => {
    const read = Blob.prototype.arrayBuffer;
    Blob.prototype.arrayBuffer = async function () {
      if (this instanceof File && this.name === 'slow.hp') {
        await new Promise((resolve) => setTimeout(resolve, milliseconds));
      }

      return read.call(this);
    };
  }, milliseconds);

async function closeMessage(page: Page): Promise<void> {
  await message(page).getByRole('button', { name: 'OK' }).click();
  await expect(message(page)).toHaveCount(0);
}

/** The menu button would take Enter for itself. */
const leaveMenu = (page: Page) => page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

/** Starts the program that is busy for 7 s. */
async function startBusy(page: Page): Promise<void> {
  await open(page);
  await chooseFile(page, busy);
  await expectCount(page, 0);
  await click(page, 'Digit1');
  await expectCount(page, 1);
}

test('the entries are there while a program runs', async ({ page }) => {
  await open(page);
  await expectMenu(page, noFileLine, chooseText);
  await chooseFile(page, otherRevision);
  await expectMenu(page, 'Emulator: z.bin, revision Z', ...programTextsWithEmptySlots);
  await chooseFile(page, { name: 'small.bin', content: new Uint8Array(1000) });
  await expectMenu(page, 'No program: small.bin has 1000 bytes instead of 524288', chooseText, removeText);
  await choose(page, removeText);
  await expectMenu(page, noFileLine, chooseText);
});

test('another revision is refused, and the ROM file stays', async ({ page }) => {
  const downloads = recordDownloads(page);
  await open(page);
  await chooseFile(page, otherRevision);
  await expectCount(page, 0);
  const requests = recordRequests(page);

  await choose(page, saveText);
  await expectMessage(page, revisionReason);
  await closeMessage(page);
  await loadFile(page, binaryFile);
  await expectMessage(page, revisionReason);
  await closeMessage(page);
  expect(downloads).toEqual([]);
  expect(requests).toEqual([]);
  await expectKeptFiles(page, otherRevision.name);

  await page.reload();
  await expectCount(page, 0);
  await page.waitForTimeout(300); // The object file would arrive now.
  await expect(message(page)).toHaveCount(0);
});

/** REQ-18, REQ-19, INV-6 */
test('an object is loaded, kept without a key, and saved with the same bytes', async ({ page }) => {
  const saveObject = async () => {
    const started = page.waitForEvent('download');
    await choose(page, saveText);
    return readDownload(await started);
  };
  await open(page);
  await chooseFile(page, stack);
  await expect(display(page)).toBeVisible();
  const requests = recordRequests(page);
  await choose(page, saveText);
  await expectMessage(page, emptyReason);
  await closeMessage(page);

  await loadFile(page, binaryFile);
  await expect.poll(async () => (await readStates(page)).size, { timeout: 5000 }).toBe(1);
  expect(await saveObject()).toEqual(program);
  await expect(message(page)).toHaveCount(0);
  expect(requests).toEqual([]);

  await expectKeptFiles(page, stack.name);
  await page.reload();
  await expect(display(page)).toBeVisible();
  expect(await saveObject()).toEqual(program);
});

/** EVAL does nothing here, so the engine takes the text back after 2 seconds, which the hidden page does not wait for. */
test('a page that is hidden during a parse stores the stack from before', async ({ page }) => {
  await open(page);
  await chooseFile(page, stack);
  await expect(display(page)).toBeVisible();
  await loadFile(page, textFile);
  await page.waitForTimeout(700);
  await expect(message(page)).toHaveCount(0);
  expect((await readStates(page)).size).toBe(0);
  await setHidden(page, true);
  await expectMessage(page, 'The calculator could not read the text.', 1000);
  await expect.poll(async () => (await readStates(page)).size, { timeout: 1000 }).toBe(1);

  await expectKeptFiles(page, stack.name);
  await page.reload();
  await expect(display(page)).toBeVisible();
  await choose(page, saveText);
  await expectMessage(page, emptyReason);
});

test('a page that is hidden stores nothing if the exchange does not end', async ({ page }) => {
  await open(page);
  await chooseFile(page, stuck);
  await expect(display(page)).toBeVisible();
  await loadFile(page, textFile);
  await page.waitForTimeout(500);
  await setHidden(page, true);
  await page.waitForTimeout(1000);
  expect((await readStates(page)).size).toBe(0);
});

test.describe('the message', () => {
  test.beforeEach(async ({ page }) => {
    await open(page);
    await chooseFile(page, otherRevision);
    await expectCount(page, 0);
    await choose(page, saveText);
    await expectMessage(page, revisionReason);
  });

  for (const key of ['Enter', 'Escape']) {
    /** The keys go to the frame or to Calcseum, which passes them on. */
    for (const place of ['model', 'page of Calcseum'] as const) {
      test(`closes on ${key} in the ${place}, and no key reaches the calculator`, async ({ page }) => {
        await leaveMenu(page);
        if (place === 'model') {
          await message(page).locator('p').click();
        } else {
          await page.locator('footer strong').click();
        }

        await page.keyboard.press('5');
        await page.waitForTimeout(300);
        await expect(message(page)).toBeVisible();
        await expect(model(page).locator('[data-down=true]')).toHaveCount(0);

        await page.keyboard.down(key);
        await expect(message(page)).toHaveCount(0);
        await page.keyboard.down(key); // The system repeats it.
        await page.waitForTimeout(300);
        await expect(model(page).locator('[data-down=true]')).toHaveCount(0);
        await page.keyboard.up(key);
        await expectCount(page, 0);

        await page.keyboard.press('5');
        await expectCount(page, 1);
      });
    }
  }

  test('closes on its button, and covers the keys', async ({ page }) => {
    const key = (await findKey(page, 'Digit5').boundingBox())!;
    await page.mouse.click(key.x + key.width / 2, key.y + key.height / 2);
    await page.waitForTimeout(300);
    await expectCount(page, 0);
    await expect(message(page)).toBeVisible();

    await closeMessage(page);
    await click(page, 'Digit5');
    await expectCount(page, 1);
  });

  test('closes on Space on its button, and Space does not reach the calculator', async ({ page }) => {
    await message(page).getByRole('button').focus();
    await page.keyboard.down('Space');
    await expect(model(page).locator('[data-down=true]')).toHaveCount(0);
    await page.keyboard.up('Space');
    await expect(message(page)).toHaveCount(0);
    await page.waitForTimeout(300);
    await expectCount(page, 0);
  });

  test('fits into a small window', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 480 });
    await expect(message(page)).toBeInViewport({ ratio: 1 });
    await expect(message(page).getByRole('button')).toBeInViewport({ ratio: 1 });
  });
});

test('a key that is held when the message appears goes up, and its repeats do not close it', async ({ page }) => {
  await startBusy(page);
  await choose(page, saveText);
  await leaveMenu(page);
  await page.keyboard.down('Escape');
  await page.keyboard.down('5');
  await expect(model(page).locator('[data-down=true]')).toHaveCount(2);
  await expectMessage(page, busyReason, 6000);
  await expect(model(page).locator('[data-down=true]')).toHaveCount(0);

  await page.keyboard.up('5');
  await page.keyboard.down('Escape');
  await page.waitForTimeout(300);
  await expect(message(page)).toBeVisible();
  await page.keyboard.up('Escape');
  await page.keyboard.press('Escape');
  await expect(message(page)).toHaveCount(0);
});

test('a save gives up after 4 seconds, and nothing comes later', async ({ page }) => {
  const downloads = recordDownloads(page);
  await startBusy(page);
  await choose(page, saveText);
  const start = Date.now();
  await page.waitForTimeout(3000);
  await expect(message(page)).toHaveCount(0);
  await expectMessage(page, busyReason);
  expect(Date.now() - start).toBeLessThan(5000);
  await closeMessage(page);

  await page.waitForTimeout(5000); // The program sleeps again meanwhile.
  await expect(message(page)).toHaveCount(0);
  expect(downloads).toEqual([]);

  await choose(page, saveText);
  await expectMessage(page, noStackReason);
});

test('a save that gives up does not end a load whose file is still read', async ({ page }) => {
  await slowDown(page, 6000);
  await open(page);
  await chooseFile(page, endless);
  await expect(display(page)).toBeVisible();
  await loadFile(page, { name: 'slow.hp', content: program });
  await choose(page, saveText);
  await expectMessage(page, busyReason, 6000);
  await closeMessage(page);
  await page.waitForTimeout(3000); // The file arrives now.
  await choose(page, saveText);
  await expectMessage(page, 'Another load or save waits.', 1000);
});

test('a second load or save is refused while the first one waits', async ({ page }) => {
  await startBusy(page);
  await loadFile(page, binaryFile);
  await choose(page, saveText);
  await expectMessage(page, 'Another load or save waits.');
  await closeMessage(page);
  await expectMessage(page, noStackReason, 10_000); // The first one, after the program has done its work
});

test('a file that is too large, not readable, or without an object is refused', async ({ page }) => {
  await page.addInitScript(() => {
    const read = Blob.prototype.arrayBuffer;
    Blob.prototype.arrayBuffer = function () {
      const isReadable = !(this instanceof File) || this.name !== 'unreadable.hp';
      return isReadable ? read.call(this) : Promise.reject(new DOMException('Not readable', 'NotReadableError'));
    };
  });
  await open(page);
  await chooseFile(page, busy);
  await expectCount(page, 0);

  const large = new Uint8Array(512 * 1024 + 1);
  large.set(program);
  const cases: [RomFile, string | RegExp][] = [
    [{ name: 'large.hp', content: large }, 'The file is larger than 512 KB, so it holds no object of the HP 48GX.'],
    [{ name: 'full.hp', content: large.subarray(1) }, /^The file starts neither with HPHP48- nor with %%HP:/],
    [{ name: 'unreadable.hp', content: program }, 'The browser cannot read the file.'],
    [{ name: 'cut.hp', content: program.subarray(0, -3) }, /^The object in the file is damaged/],
  ];
  for (const [file, reason] of cases) {
    await loadFile(page, file);
    await expectMessage(page, reason);
    await closeMessage(page);
  }
});

test.describe('a change of the ROM ends without a message', () => {
  const changes: [string, (page: Page) => Promise<void>][] = [
    ['its removal', async (page) => {
      await choose(page, removeText);
      await expectNotice(page);
    }],
    ['another file', async (page) => {
      await chooseFile(page, otherRevision);
      await expectCount(page, 0);
    }],
  ];
  for (const [title, change] of changes) {
    test(`a save that waits, by ${title}`, async ({ page }) => {
      const downloads = recordDownloads(page);
      await startBusy(page);
      await choose(page, saveText);
      await change(page);
      await page.waitForTimeout(4500);
      await expect(message(page)).toHaveCount(0);
      expect(downloads).toEqual([]);
    });

    /** Without the end, the file would be refused with a message. */
    test(`a load whose file is still read, by ${title}`, async ({ page }) => {
      await slowDown(page, 2000);
      await open(page);
      await chooseFile(page, busy);
      await expectCount(page, 0);
      await loadFile(page, { name: 'slow.hp', content: program });
      await change(page);
      await chooseFile(page, busy);
      await expectCount(page, 0);
      await page.waitForTimeout(2500);
      await expect(message(page)).toHaveCount(0);
    });
  }
});

/** Only with the original program in Calcseum. The keys are those of UG 29-7 (programs) and hp48gx-behaviour.md. */
test.describe('the original program', () => {
  test.skip(!hasRom, 'roms/gxrom-k is not in the folder of Calcseum');
  test.setTimeout(300_000); // The reader learns the fonts in an emulator of its own first.

  const emptyStack = ['4:', '3:', '2:', '1:'];
  const programOnLevel1 = ['4:', '3:', '2:', '1: « 2 * »'];

  const expectLines = (page: Page, lines: string[], timeout = 10_000) =>
    expect.poll(() => readLines(page, lines.length), { timeout }).toEqual(lines);

  /** The program is busy with WAIT for this time. */
  async function wait(page: Page, seconds: number): Promise<void> {
    await press(page, `${seconds} SPC α α W A I T`);
    await click(page, 'Enter');
    await expect.poll(() => isBusy(page)).toBe(true);
  }

  /** The last lines that the only stored state shows. The program can still be drawing them, so it goes on for a second. */
  async function readKeptLines(page: Page): Promise<string[]> {
    const [state] = (await readStates(page)).values();
    const content = state && await unwrapState(await hashRom(readRom()), state);
    if (!content || typeof content === 'string') {
      return [];
    }

    const emulator = Hp48gxEmulator.restore(readRom(), content)!;
    emulator.advance(1000);
    return OriginalProgram.reader.read(new Screen([emulator.readPicture()])).lines.slice(-4).map(({ text }) => text);
  }

  /** REQ-18, REQ-19, INV-6 */
  test('a program is saved, loaded, kept one time, and runs', async ({ page }) => {
    await startWithEmptyStack(page);
    const requests = recordRequests(page);
    await press(page, 'LS(−) 2 SPC × ENTER');
    await expectLines(page, programOnLevel1);
    const started = page.waitForEvent('download');
    await choose(page, saveText);
    expect(await readDownload(await started)).toEqual(program);
    await expectLines(page, programOnLevel1);

    await press(page, '←');
    await expectLines(page, emptyStack);
    await expect.poll(() => readKeptLines(page)).toEqual(emptyStack);
    await loadFile(page, binaryFile);
    await expectLines(page, programOnLevel1);
    await expect.poll(() => readKeptLines(page), { timeout: 10_000 }).toEqual(programOnLevel1);
    expect(requests).toEqual([]);

    await expectKeptFiles(page, 'gxrom-k');
    await page.reload();
    await expect(display(page)).toBeVisible();
    await waitUntilIdle(page);
    await page.waitForTimeout(500); // The file would arrive now.
    await expectLines(page, programOnLevel1);
    await press(page, '5 LS(▶) EVAL');
    await expectLines(page, ['4:', '3:', '2:', '1: 10']);
    await expect(message(page)).toHaveCount(0);
  });

  test('a text gives the same program', async ({ page }) => {
    await startWithEmptyStack(page);
    await loadFile(page, textFile);
    await expectLines(page, programOnLevel1);
    const started = page.waitForEvent('download');
    await choose(page, saveText);
    expect(await readDownload(await started)).toEqual(program);
    await press(page, '5 LS(▶) EVAL');
    await expectLines(page, ['4:', '3:', '2:', '1: 10']);
  });

  test('a load and a save wait for the program, and a save not longer than 4 seconds', async ({ page }) => {
    const downloads = recordDownloads(page);
    await startWithEmptyStack(page);
    await wait(page, 4);
    await loadFile(page, binaryFile);
    expect(await isBusy(page)).toBe(true);
    expect(await readLines(page, 1)).not.toEqual(['1: « 2 * »']);
    await expectLines(page, programOnLevel1);

    await wait(page, 2);
    await choose(page, saveText);
    expect(await isBusy(page)).toBe(true);
    expect(downloads).toEqual([]);
    await expect.poll(() => downloads.length, { timeout: 5000 }).toBe(1);
    expect(await readDownload(downloads[0]!)).toEqual(program);

    await wait(page, 10);
    await choose(page, saveText);
    await expectMessage(page, busyReason, 6000);
    await closeMessage(page);
    await expect.poll(() => isBusy(page), { timeout: 15_000 }).toBe(false);
    await page.waitForTimeout(1000);
    expect(downloads).toHaveLength(1);
    await expectLines(page, programOnLevel1);
  });

  test('a refusal leaves the stack as it was', async ({ page }) => {
    const downloads = recordDownloads(page);
    await startWithEmptyStack(page);
    await choose(page, saveText);
    await expectMessage(page, emptyReason);
    await closeMessage(page);

    await press(page, '7 ENTER');
    const cases: [RomFile, string | RegExp][] = [
      [{ name: 'plain.txt', content: Buffer.from('\u00ab 2 * \u00bb', 'latin1') }, /^The file starts neither with/],
      [{ name: 'cut.hp', content: program.subarray(0, -3) }, /^The object in the file is damaged/],
      [{ name: 'wrong.txt', content: Buffer.from('%%HP: T(3)A(D)F(.);\r\n1 2 }') }, 'The text is not valid at line 2, column 5.'],
    ];
    for (const [file, reason] of cases) {
      await loadFile(page, file);
      await expectMessage(page, reason);
      await closeMessage(page);
      await waitUntilIdle(page);
      expect(await readLines(page, 4)).toEqual(['4:', '3:', '2:', '1: 7']);
    }

    await press(page, 'RS(ON)');
    for (const act of [() => choose(page, saveText), () => loadFile(page, binaryFile)]) {
      await act();
      await expectMessage(page, 'The calculator is off. Switch it on with ON first.');
      await closeMessage(page);
    }

    await press(page, 'ON');
    await expectLines(page, ['4:', '3:', '2:', '1: 7']);
    expect(downloads).toEqual([]);
  });

  /** In the middle of a parse, the stack holds the text and a helper of the engine. */
  for (const frames of [2, 8, 16]) {
    test(`a page that is hidden ${frames} frames after a text arrived stores the finished object`, async ({ page }) => {
      await startWithEmptyStack(page);
      await expect.poll(() => readKeptLines(page)).toEqual(emptyStack);
      const hidden = findCode(page).evaluate((frames) => new Promise<void>((resolve) => {
        const read = Blob.prototype.arrayBuffer;
        Blob.prototype.arrayBuffer = async function () {
          const content = await read.call(this);
          let left = frames;
          const count = () => {
            if (left-- > 0) {
              requestAnimationFrame(count);
              return;
            }

            Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
            document.dispatchEvent(new Event('visibilitychange'));
            resolve();
          };
          count();
          return content;
        };
      }), frames);
      await loadFile(page, textFile);
      await hidden;
      await expect.poll(() => readKeptLines(page)).toEqual(programOnLevel1);

      await setHidden(page, false);
      await expectLines(page, programOnLevel1);
      await press(page, '5 LS(▶) EVAL');
      await expectLines(page, ['4:', '3:', '2:', '1: 10']);
    });
  }

  test('the removal of the ROM file ends a load that waits, and one whose text is parsed', async ({ page }) => {
    await startWithEmptyStack(page);
    await wait(page, 4);
    await loadFile(page, binaryFile);
    await choose(page, removeText);
    await expectNotice(page);
    await chooseFile(page, readOriginal());
    await expect(display(page)).toBeVisible();
    await expect.poll(() => isBusy(page), { timeout: 10_000 }).toBe(false);
    await waitUntilIdle(page);
    expect(await readLines(page, 4)).toEqual(emptyStack);

    // Long enough that the parse still runs when the removal comes.
    const long = `%%HP: T(3)A(D)F(.);\n{ ${'1.5 '.repeat(3000)}}`;
    await loadFile(page, { name: 'long.txt', content: Buffer.from(long) });
    await expect.poll(() => isBusy(page), { intervals: [20] }).toBe(true);
    await choose(page, removeText);
    await expectNotice(page);
    await expect(message(page)).toHaveCount(0);
    expect(await readKeptLines(page)).toEqual(emptyStack);

    await chooseFile(page, readOriginal());
    await expect(display(page)).toBeVisible();
    await waitUntilIdle(page);
    expect(await readLines(page, 4)).toEqual(emptyStack);
    await press(page, '7 ENTER');
    expect(await readLines(page, 4)).toEqual(['4:', '3:', '2:', '1: 7']);
    await expect(message(page)).toHaveCount(0);
  });
});
