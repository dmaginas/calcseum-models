import { expect, type Page, test } from '@playwright/test';
import { expectKeptFiles } from '../../tests/kept-files';
import { createCounter, createKeyRecorder, type OwnProgram } from './own-program';
import { click, display, expectDisplay, findCode, findKey, focusModel, open, powerSwitch, sendKey } from './page';

/**
 * The ROM file in the showcase, with programs of our own: this repository contains no ROM. The key recorder shows ten
 * zeros at its start and serves the keys 1, 2, and 3; the simulator shows `0.`.
 */
const start = '0000000000';

/** The programs change only the mantissa, so the exponent stays zero. */
const expectNumber = (page: Page, mantissa: string) => expectDisplay(page, `${mantissa}  00`);

interface RomFile {
  name: string;
  content: string | Buffer;
}

const createFile = (program: OwnProgram, name = 'own.rom'): RomFile => ({ name, content: program.toLines().join('\n') });

const recorder = createFile(createKeyRecorder());

const chooseText = 'Choose ROM file…';
const removeText = 'Remove ROM file';

async function chooseInMenu(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('listitem').getByRole('button', { name }).click();
}

async function chooseFile(page: Page, { name, content }: RomFile): Promise<void> {
  const opened = page.waitForEvent('filechooser');
  await chooseInMenu(page, chooseText);
  await (await opened).setFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(content) });
}

/** The line about the engine, and all entries of the model after it. */
async function expectMenu(page: Page, line: string, ...entries: string[]): Promise<void> {
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.locator('li.engine')).toHaveText(line);
  await expect(page.locator('li.engine ~ li')).toHaveText([...entries, 'Licences']);
  await page.keyboard.press('Escape');
  await expect(page.locator('li.engine')).toHaveCount(0);
}

async function expectSimulator(page: Page): Promise<void> {
  await expectDisplay(page, '0.');
  await expect(powerSwitch(page)).toHaveAttribute('aria-checked', 'true');
}

async function expectProgram(page: Page): Promise<void> {
  await expectNumber(page, start);
  await expect(powerSwitch(page)).toHaveAttribute('aria-checked', 'true');
}

async function switchOff(page: Page): Promise<void> {
  await powerSwitch(page).click();
  await expect(powerSwitch(page)).toHaveAttribute('aria-checked', 'false');
  await expectDisplay(page, '');
}

async function leaveAndReturn(page: Page): Promise<void> {
  await chooseInMenu(page, 'TI-Datamath');
  await expect(page.getByRole('group', { name: 'TI-Datamath' })).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
  await chooseInMenu(page, 'HP-35');
  await expect(page.locator('iframe')).toBeVisible();
}

/** REQ-14, REQ-17, REQ-50 */
test('a valid file runs at once, and the switch starts it anew', async ({ page }) => {
  await open(page);
  await expectMenu(page, 'Simulator', chooseText);

  await click(page, '5');
  await chooseFile(page, recorder);
  await expectProgram(page);
  await expectMenu(page, 'Emulator: own.rom', chooseText, removeText);

  await click(page, '1', '2');
  await expectNumber(page, '0000000012');
  await switchOff(page);
  await click(page, '1');
  await page.waitForTimeout(200); // Some steps of the emulator, if it still ran
  await expectDisplay(page, '');
  await expectMenu(page, 'Emulator: own.rom', chooseText, removeText);

  await powerSwitch(page).click();
  await expectProgram(page);
  await click(page, '2');
  await expectNumber(page, '0000000002');
});

/** REQ-14 */
test('a valid file switches the calculator on', async ({ page }) => {
  await open(page);
  await switchOff(page);
  await chooseFile(page, recorder);
  await expectProgram(page);
});

/** REQ-14: hp35-processor.md, Keys. */
test.describe('keys', () => {
  test.beforeEach(async ({ page }) => {
    await open(page);
    await chooseFile(page, recorder);
    await expectProgram(page);
  });

  test('a held key counts once, with the mouse and with the computer keyboard', async ({ page }) => {
    await findKey(page, '1').hover();
    await page.mouse.down();
    await expectNumber(page, '0000000001');
    await page.waitForTimeout(500);
    await expectNumber(page, '0000000001');
    await page.mouse.up();

    await page.keyboard.down('2');
    await page.keyboard.down('2'); // Playwright marks it as a repetition, as the browsers do.
    await expectNumber(page, '0000000012');
    await page.waitForTimeout(500);
    await expectNumber(page, '0000000012');
    await page.keyboard.up('2');

    await click(page, '1');
    await expectNumber(page, '0000000121');
  });

  test('quick keys all count in their order, also during a calculation', async ({ page }) => {
    await focusModel(page);
    for (const key of '1322131') {
      await page.keyboard.press(key);
    }

    await expectNumber(page, '0001322131');
  });

  test('a key is up when nothing holds it any more', async ({ page }) => {
    await sendKey(page, 'keydown', '1', 'Digit1');
    await sendKey(page, 'keydown', '1', 'Numpad1');
    await sendKey(page, 'keydown', '2', 'Digit2');
    await sendKey(page, 'keyup', '1', 'Digit1');
    await expect(findKey(page, '2')).toHaveAttribute('data-down', 'true');
    await page.waitForTimeout(300);
    await expectNumber(page, '0000000001'); // The program waits until the first key is up.

    await sendKey(page, 'keyup', '1', 'Numpad1');
    await expectNumber(page, '0000000112');
  });

  test('a held key goes up when the window loses the focus', async ({ page }) => {
    await sendKey(page, 'keydown', '1', 'Digit1');
    await expectNumber(page, '0000000001');
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await sendKey(page, 'keydown', '2', 'Digit2');
    await expectNumber(page, '0000000012');
  });
});

/** REQ-14: hp35-processor.md, Time and start. The program counts every second instruction. */
test('the program has its speed, and after a standstill it makes up at most 100 ms', async ({ page }) => {
  const read = async () => Number((await display(page).getAttribute('aria-label'))!.slice(0, 10));
  await page.clock.install({ time: 0 });
  await open(page);
  await page.clock.pauseAt(60_000);
  await chooseFile(page, createFile(createCounter()));
  await expect(powerSwitch(page)).toHaveAttribute('aria-checked', 'true');
  await expectDisplay(page, '');

  await page.clock.runFor(100);
  const before = await read();
  await page.clock.runFor(10_000);
  const count = (await read()) - before;
  expect(Math.abs(count - 17_857)).toBeLessThan(40); // A frame of 16 ms has 29 counts.

  const beforeStandstill = await read();
  await page.clock.fastForward(5_000);
  const madeUp = (await read()) - beforeStandstill;
  expect(madeUp).toBeGreaterThan(0);
  expect(madeUp).toBeLessThanOrEqual(179); // 100 ms
});

/** REQ-15 */
test('the file is sent nowhere and stored nowhere', async ({ page }) => {
  /**
   * Everything that the page of the model stores. Newer versions of Calcseum keep a copy of the file in their own
   * storage for the next visit, and check that themselves, so the page of Calcseum does not count here. The model may
   * have no access to a part.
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
        await read(async () => (await indexedDB.databases()).map(({ name }) => name)),
        await read(() => caches.keys()),
      ];
    });

  await open(page);
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  page.on('websocket', (socket) => requests.push(socket.url()));
  const before = await readStorage();

  await chooseFile(page, recorder);
  await expectProgram(page);
  await click(page, '1', '2');
  await expectNumber(page, '0000000012');
  await switchOff(page);
  await powerSwitch(page).click();
  await expectProgram(page);
  expect(await readStorage()).toEqual(before);

  await chooseInMenu(page, removeText);
  await expectSimulator(page);
  expect(await readStorage()).toEqual(before);
  expect(requests).toEqual([]);
});

/** REQ-16, REQ-17, and REQ-31 and REQ-32 of epic-hp-48gx */
test.describe('a file that is not valid', () => {
  const lines = createKeyRecorder().toLines();
  const picture = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  const files: [name: string, content: string | Buffer, line: string][] = [
    ['short.rom', lines.slice(0, 767).join('\n'), 'Simulator: short.rom has 767 words instead of 768'],
    ['long.rom', [...lines, '1400:0'].join('\n'), 'Simulator: long.rom has more than 768 words'],
    ['empty.rom', '', 'Simulator: empty.rom has 0 words instead of 768'],
    ['large.rom', lines.with(4, '0004:2000').join('\n'), 'Simulator: large.rom, line 5 is not valid'],
    ['digit.rom', lines.with(4, '0004:0008').join('\n'), 'Simulator: digit.rom, line 5 is not valid'],
    ['colon.rom', lines.with(4, '0004 0000').join('\n'), 'Simulator: colon.rom, line 5 is not valid'],
    ['order.rom', lines.with(4, '0003:0000').join('\n'), 'Simulator: order.rom, line 5 is not valid'],
    ['photo.png', picture, 'Simulator: photo.png, line 1 is not valid'],
    ['unreadable.rom', recorder.content, 'Simulator: unreadable.rom cannot be read'],
  ];

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const read = Blob.prototype.text;
      Blob.prototype.text = function () {
        const isReadable = !(this instanceof File) || this.name !== 'unreadable.rom';
        return isReadable ? read.call(this) : Promise.reject(new DOMException('Not readable', 'NotReadableError'));
      };
    });
    await open(page);
  });

  for (const [name, content, line] of files) {
    test(`${name} ends a running program and starts the simulator`, async ({ page }) => {
      await chooseFile(page, recorder);
      await expectProgram(page);

      await chooseFile(page, { name, content });
      await expectSimulator(page);
      await expectMenu(page, line, chooseText, removeText);
      await click(page, '5');
      await expectDisplay(page, '5.');
    });
  }

  test('keeps its reason after OFF and ON, and after another model', async ({ page }) => {
    const [name, content, line] = files[0]!;
    await switchOff(page);
    await chooseFile(page, { name, content });
    await expectSimulator(page);
    await expectMenu(page, line, chooseText, removeText);

    await switchOff(page);
    await expectMenu(page, line, chooseText, removeText);
    await powerSwitch(page).click();
    await expectSimulator(page);
    await expectMenu(page, line, chooseText, removeText);

    await leaveAndReturn(page);
    await expectMenu(page, line, chooseText, removeText);
    await expectSimulator(page);
  });

  test('comes back at the next visit until it is removed', async ({ page }) => {
    const [name, content, line] = files[0]!;
    await chooseFile(page, { name, content });
    await expectMenu(page, line, chooseText, removeText);
    await expectKeptFiles(page, name);

    await page.reload();
    await expectSimulator(page);
    await expectMenu(page, line, chooseText, removeText);

    await chooseInMenu(page, removeText);
    await expectSimulator(page);
    await expectMenu(page, 'Simulator', chooseText);
    await expectKeptFiles(page);

    await page.reload();
    await expectSimulator(page);
    await page.waitForTimeout(300); // The file would arrive now.
    await expectMenu(page, 'Simulator', chooseText);
  });
});

/** REQ-49 */
test('after another model, the program runs again without earlier numbers', async ({ page }) => {
  await open(page);
  await chooseFile(page, recorder);
  await click(page, '1', '2');
  await expectNumber(page, '0000000012');
  await switchOff(page);

  await leaveAndReturn(page);
  await expectProgram(page);
  await expectMenu(page, 'Emulator: own.rom', chooseText, removeText);
});

/** REQ-50 */
for (const state of ['ON', 'OFF'] as const) {
  test(`the file is removed with the switch at ${state}, also for a return`, async ({ page }) => {
    await open(page);
    await chooseFile(page, recorder);
    await expectProgram(page);
    if (state === 'OFF') {
      await switchOff(page);
    }

    await chooseInMenu(page, removeText);
    await expectSimulator(page);
    await expectMenu(page, 'Simulator', chooseText);

    await leaveAndReturn(page);
    await expectSimulator(page);
    await page.waitForTimeout(300); // The file would arrive now.
    await expectSimulator(page);
    await expectMenu(page, 'Simulator', chooseText);

    await chooseFile(page, recorder); // The same file again
    await expectProgram(page);
  });
}

/** REQ-14 */
test.describe('while a file is still read', () => {
  /** Reads the file `slow.rom` only after `finishReading`. */
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const read = Blob.prototype.text;
      Blob.prototype.text = async function () {
        if (this instanceof File && this.name === 'slow.rom') {
          document.documentElement.dataset.reads = 'slow.rom';
          await new Promise((resolve) => addEventListener('finish-reading', resolve, { once: true }));
        }

        return read.call(this);
      };
    });
    await open(page);
  });

  async function startReading(page: Page, content: string | Buffer): Promise<void> {
    await chooseFile(page, { name: 'slow.rom', content });
    await expect(page.frameLocator('iframe').locator('html')).toHaveAttribute('data-reads', 'slow.rom');
  }

  async function finishReading(page: Page): Promise<void> {
    await findCode(page).evaluate(() => dispatchEvent(new Event('finish-reading')));
    await page.waitForTimeout(300); // Its result would arrive now.
  }

  test('a second file counts', async ({ page }) => {
    await startReading(page, 'not valid');
    await chooseFile(page, recorder);
    await expectProgram(page);
    await click(page, '1');
    await expectNumber(page, '0000000001');

    await finishReading(page);
    await expectNumber(page, '0000000001');
    await expectMenu(page, 'Emulator: own.rom', chooseText, removeText);
  });

  test('the removal counts', async ({ page }) => {
    await chooseFile(page, recorder);
    await expectProgram(page);
    await startReading(page, recorder.content);
    await chooseInMenu(page, removeText);
    await expectSimulator(page);

    await finishReading(page);
    await expectSimulator(page);
    await expectMenu(page, 'Simulator', chooseText);
  });
});
