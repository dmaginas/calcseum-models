import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { calcseum } from '../../tests/calcseum';
import { expectKeptFiles } from '../../tests/kept-files';
import { Screen } from './display-reader';
import { Hp48gxEmulator } from './emulator';
import { OwnRom } from './own-rom';
import {
  choose, chooseFile, click, display, expectNotice, findCode, findKey, name, open, readPicture, readStates, removeText,
  type RomFile, setHidden, waitUntilIdle,
} from './page';
import { parseKeys } from './shared-cases';
import { hashRom, unwrapState } from './state-frame';

/**
 * REQ-13, REQ-14: the memory that the browser keeps. Most tests use a program of our own that sleeps and counts the keys
 * in its RAM; the first row of the picture shows the number (own-rom.ts). Only the last tests need the original program,
 * from `roms/gxrom-k` of Calcseum, and are skipped without it. What was not stored when the page ends can be lost, so the
 * tests wait for the stored state first.
 */
const counter: RomFile = { name: 'counter.bin', content: OwnRom.createPressCounter().toFile() };
const other: RomFile = { name: 'other.bin', content: OwnRom.createPressCounter().toFile('Y') };

/** The number of keys that the display shows. */
async function expectCount(page: Page, count: number): Promise<void> {
  await expect(display(page)).toBeVisible();
  await expect.poll(async () => {
    const picture = await readPicture(page);
    return Array.from({ length: 20 }, (_, x) => (picture.isDark(x, 0) ? 2 ** x : 0)).reduce((sum, bit) => sum + bit);
  }).toBe(count);
}

/**
 * The same number in the RAM of a stored state (hp48gx-hardware.md, 12.4). Behind the RAM of 131072 bytes are 51 bytes
 * for the part of the step, the clock, the time, and the cards, and then the hash.
 */
function readCount(state: Uint8Array): number {
  const start = state.length - 32 - 51 - 131_072;
  return state[start]! | (state[start + 1]! << 8) | ((state[start + 2]! & 0xf) << 16);
}

const expectKeptCounts = (page: Page, ...counts: number[]) =>
  expect.poll(async () => [...(await readStates(page)).values()].map(readCount).sort(), { timeout: 3000 }).toEqual(counts);

/** Presses a key so often and waits until the state is stored. */
async function countTo(page: Page, count: number): Promise<void> {
  for (let i = 0; i < count; i++) {
    await click(page, 'Digit1');
  }

  await expectCount(page, count);
  await expectKeptCounts(page, count);
}

/** Loads the page again; Calcseum passes the file to the model by itself. */
async function reload(page: Page, file: RomFile): Promise<void> {
  await expectKeptFiles(page, file.name);
  await page.reload();
}

test('the memory is there after a reload and after another model', async ({ page }) => {
  await open(page);
  await chooseFile(page, counter);
  await expectCount(page, 0);
  await countTo(page, 3);

  await reload(page, counter);
  await expectCount(page, 3);
  await click(page, 'Digit1');
  await expectCount(page, 4);
  await expectKeptCounts(page, 4);

  await choose(page, 'HP-35');
  await expect(page.locator('footer strong')).toHaveText('HP-35');
  await choose(page, name);
  await expectCount(page, 4);
});

test('Remove ROM file and a file that is not valid keep the memory, and the name of the file does not matter', async ({ page }) => {
  await open(page);
  await chooseFile(page, counter);
  await countTo(page, 2);

  await choose(page, removeText);
  await expectNotice(page);
  await chooseFile(page, { ...counter, name: 'renamed.bin' });
  await expectCount(page, 2);

  await chooseFile(page, { name: 'small.bin', content: new Uint8Array(1000) });
  await expectNotice(page);
  await chooseFile(page, counter);
  await expectCount(page, 2);
});

test('each ROM has its own memory', async ({ page }) => {
  await open(page);
  await chooseFile(page, counter);
  await countTo(page, 2);

  await chooseFile(page, other);
  await expectCount(page, 0);
  await click(page, 'Digit1');
  await expectCount(page, 1);
  await expectKeptCounts(page, 1, 2);

  await chooseFile(page, counter);
  await expectCount(page, 2);
  await chooseFile(page, other);
  await expectCount(page, 1);
});

test('a key just before the removal or the same file again counts', async ({ page }) => {
  await open(page);
  await chooseFile(page, counter);
  await expectCount(page, 0);

  await click(page, 'Digit1');
  await choose(page, removeText);
  await expectNotice(page);
  await chooseFile(page, counter);
  await expectCount(page, 1);

  await click(page, 'Digit1');
  await chooseFile(page, counter);
  await expectCount(page, 2);
});

/** The key viewer never sleeps, so its work never ends. */
test('a program that never sleeps is stored within a minute, and a hidden page at once', async ({ page }) => {
  const viewer: RomFile = { name: 'own.bin', content: OwnRom.create() };
  await page.clock.install();
  await open(page);
  await chooseFile(page, viewer);
  await expect.poll(async () => (await readPicture(page)).darkCount).toBe(1);
  await click(page, 'Digit1');
  await page.waitForTimeout(1500);
  expect((await readStates(page)).size).toBe(0);

  await page.clock.fastForward(58_000);
  await expect.poll(async () => (await readStates(page)).size).toBe(1);

  const [before] = (await readStates(page)).values();
  await setHidden(page, true);
  await expect.poll(async () => Buffer.compare([...(await readStates(page)).values()][0]!, before!), { timeout: 1000 }).not.toBe(0);
});

test.describe('a stored state that cannot be read', () => {
  /** Only the first read of the model; Calcseum reads its own storage in the same way. */
  const ways = {
    'with an error': () => {
      if (window !== top) {
        const get = IDBObjectStore.prototype.get;
        IDBObjectStore.prototype.get = () => {
          IDBObjectStore.prototype.get = get;
          throw new DOMException('Not readable', 'UnknownError');
        };
      }
    },
    'only after 3 seconds': () => {
      if (window !== top) {
        const get = IDBObjectStore.prototype.get;
        IDBObjectStore.prototype.get = function (key) {
          IDBObjectStore.prototype.get = get;
          const end = Date.now() + 3000;
          // The transaction stays open as long as it gets requests.
          const wait = () => {
            if (Date.now() < end) {
              this.count().onsuccess = wait;
            }
          };
          wait();
          return get.call(this, key);
        };
      }
    },
  };

  for (const [way, prepare] of Object.entries(ways)) {
    test(`${way}: it stays, and nothing is stored until the file arrives again`, async ({ page }) => {
      await open(page);
      await chooseFile(page, counter);
      await countTo(page, 3);

      await page.addInitScript(prepare);
      await reload(page, counter);
      await expectCount(page, 0);
      // Only now: the page before stores its state once more when it goes away, and Firefox finishes that.
      const before = await readStates(page);
      expect([...before.values()].map(readCount)).toEqual([3]);
      await click(page, 'Digit1');
      await expectCount(page, 1);
      await page.waitForTimeout(3000); // The late answer, and the time in which the state would be stored
      await setHidden(page, true);
      await setHidden(page, false);
      await expectCount(page, 1);
      expect(await readStates(page)).toEqual(before);

      await chooseFile(page, counter);
      await expectCount(page, 3);
      await click(page, 'Digit1');
      await expectKeptCounts(page, 4);
    });
  }
});

/** The transaction of each write gets requests without an end, so it never finishes. */
const hangWrites = (page: Page) =>
  findCode(page).evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...values) {
      document.documentElement.dataset.writing = 'true';
      const wait = () => {
        this.count().onsuccess = wait;
      };
      const request = put.apply(this, values);
      wait();
      return request;
    };
  });

test('a write that is cut off leaves the state before it', async ({ page }) => {
  await open(page);
  await chooseFile(page, counter);
  await countTo(page, 2);

  await hangWrites(page);
  await click(page, 'Digit1');
  await expectCount(page, 3);
  await expect.poll(() => findCode(page).evaluate(() => document.documentElement.dataset.writing)).toBe('true');

  await reload(page, counter);
  await expectCount(page, 2);
});

test.describe('a write that hangs', () => {
  test.beforeEach(async ({ page }) => {
    await open(page);
    await chooseFile(page, counter);
    await countTo(page, 1);
    await hangWrites(page);
  });

  /** 2 s in all, not 2 s for the write and 2 s for the read behind it; the rest is for the browser. */
  test('delays the change to another file by 2 seconds', async ({ page }) => {
    await chooseFile(page, other);
    const start = Date.now();
    await expect.poll(async () => (await readPicture(page)).darkCount, { intervals: [50] }).toBe(0);
    expect(Date.now() - start).toBeLessThan(3000);

    await click(page, 'Digit1');
    await expectCount(page, 1);
  });

  test('delays the removal by 2 seconds', async ({ page }) => {
    await choose(page, removeText);
    const start = Date.now();
    await page.waitForTimeout(500);
    await expect(display(page)).toBeVisible();
    await expect(display(page)).toHaveCount(0);
    expect(Date.now() - start).toBeLessThan(3000);
    await expectNotice(page);
  });

  test('does not let a removal win over a file that is chosen later', async ({ page }) => {
    await choose(page, removeText);
    await chooseFile(page, other);
    await page.waitForTimeout(3000);
    await expectCount(page, 0);
  });
});

test.describe('without storage, the calculator works without a message', () => {
  const ways = {
    'the browser refuses it': () => {
      if (window !== top) {
        Object.defineProperty(window, 'indexedDB', {
          configurable: true,
          get: () => {
            throw new DOMException('Refused', 'SecurityError');
          },
        });
      }
    },
    'it does not answer': () => {
      if (window !== top) {
        IDBFactory.prototype.open = () => new EventTarget() as IDBOpenDBRequest;
      }
    },
    'the page has no crypto.subtle': () => {
      if (window !== top) {
        Object.defineProperty(crypto, 'subtle', { configurable: true, value: undefined });
      }
    },
  };

  for (const [way, prepare] of Object.entries(ways)) {
    test(way, async ({ page }) => {
      const problems: string[] = [];
      page.on('pageerror', (error) => problems.push(error.message));
      page.on('dialog', (dialog) => {
        problems.push(dialog.message());
        void dialog.dismiss();
      });
      await page.addInitScript(prepare);
      await open(page);
      await chooseFile(page, counter);
      await expectCount(page, 0);
      await click(page, 'Digit1', 'Digit2');
      await expectCount(page, 2);
      await page.waitForTimeout(1000);
      await expect(page.getByRole('alert')).toHaveCount(0);

      await choose(page, removeText);
      await expectNotice(page);
      await chooseFile(page, counter);
      await expectCount(page, 0);
      expect(problems).toEqual([]);
    });
  }
});

/** REQ-14 */
test.describe('a stored state that is not usable', () => {
  const change = (state: Uint8Array) => {
    const changed = state.slice();
    changed[1000]! ^= 1;
    return changed;
  };
  const raiseVersion = (state: Uint8Array) => {
    const changed = state.slice();
    changed[8] = 3; // Behind the mark of 8 bytes
    changed.set(createHash('sha256').update(changed.subarray(0, -32)).digest(), changed.length - 32);
    return changed;
  };
  const cases: [string, (state: Uint8Array) => Uint8Array, stays: boolean][] = [
    ['cut short: it is replaced', (state) => state.slice(0, 5000), false],
    ['with a changed byte: it is replaced', change, false],
    ['with an unknown version: it stays', raiseVersion, true],
  ];
  for (const [title, spoil, stays] of cases) {
    test(title, async ({ page }) => {
      await open(page);
      await chooseFile(page, counter);
      await countTo(page, 3);
      await choose(page, removeText);
      await expectNotice(page);

      const [[key, state]] = [...await readStates(page)] as [[string, Uint8Array]];
      const spoilt = spoil(state);
      await findCode(page).evaluate(async ([key, text]) => {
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
      }, [key, Buffer.from(spoilt).toString('latin1')] as const);

      await chooseFile(page, counter);
      await expectCount(page, 0);
      await click(page, 'Digit1');
      await expectCount(page, 1);
      if (stays) {
        await page.waitForTimeout(2000);
        expect(await readStates(page)).toEqual(new Map([[key, spoilt]]));
      } else {
        await expectKeptCounts(page, 1);
      }
    });
  }
});

/** Only with the original program in Calcseum. The guides are those of hp48gx-behaviour.md. */
test.describe('the original program', () => {
  const romPath = join(calcseum, 'roms/gxrom-k');
  test.skip(!existsSync(romPath), 'roms/gxrom-k is not in the folder of Calcseum');
  test.setTimeout(300_000); // The reader learns the fonts in an emulator of its own first.

  const readFile = (): RomFile => ({ name: 'gxrom-k', content: new Uint8Array(readFileSync(romPath)) });

  async function read(page: Page) {
    const { OriginalProgram } = await import('./original-program');
    return OriginalProgram.reader.read(new Screen([await readPicture(page)]));
  }

  const readLines = async (page: Page, count: number) => (await read(page)).lines.slice(-count).map(({ text }) => text);

  /**
   * Presses the keys as the shared cases write them, and each only when the program has finished the one before. The
   * picture does not help here, because the cursor blinks.
   */
  async function press(page: Page, keys: string): Promise<void> {
    for (const { key } of parseKeys(keys)) {
      await click(page, key!);
      for (let calm = 0; calm < 4;) {
        await page.waitForTimeout(50);
        calm = ((await readPicture(page)).annunciators & 16) === 0 ? calm + 1 : 0;
      }
    }
  }

  const waitForQuestion = (page: Page) =>
    expect.poll(async () => (await read(page)).shows('Try To Recover Memory?'), { timeout: 30_000 }).toBe(true);

  /** NO clears the memory; the program takes keys only after it (hp48gx-hardware.md, 12.1). ON clears the message. */
  async function answerNo(page: Page): Promise<void> {
    await click(page, 'F');
    await page.waitForTimeout(5000);
    await waitUntilIdle(page);
    await press(page, 'ON');
  }

  async function startWithEmptyStack(page: Page): Promise<void> {
    const { OriginalProgram } = await import('./original-program');
    expect(OriginalProgram.reader).toBeDefined(); // It learns the fonts now, and not while something waits.
    await open(page);
    await chooseFile(page, readFile());
    await waitForQuestion(page);
    await answerNo(page);
  }

  /** Waits until the stored state shows the same picture as the page, then loads the page again. */
  async function keepAndReload(page: Page): Promise<void> {
    const { readRom } = await import('./original-program');
    await expect.poll(async () => {
      const [state] = (await readStates(page)).values();
      const content = state && await unwrapState(await hashRom(readRom()), state);
      if (!content || typeof content === 'string') {
        return false;
      }

      const kept = Hp48gxEmulator.restore(readRom(), content)!.readPicture();
      const shown = await readPicture(page);
      for (let i = 0; i < 131 * 64; i++) {
        if (kept.isDark(i % 131, Math.floor(i / 131)) !== shown.isDark(i % 131, Math.floor(i / 131))) {
          return false;
        }
      }

      return kept.annunciators === shown.annunciators;
    }, { timeout: 10_000 }).toBe(true);
    await reload(page, readFile());
    await expect(display(page)).toBeVisible();
    await waitUntilIdle(page);
  }

  /** UG 5-12 (variables), UG 29-7 (programs), UG 4-2 (FIX), UG 30-5 (keys); TIME gives HH.MMSS. */
  test('a program, a variable, the stack, and FIX 2 are there after a reload and after another model', async ({ page }) => {
    await startWithEmptyStack(page);
    await press(page, "LS(−) 2 SPC × ENTER ' α D STO 5 ENTER ' α E STO 7 ENTER 2 SPC α α F I X ENTER VAR");
    expect(await readLines(page, 2)).toEqual(['2:', '1: 7.00']);

    await keepAndReload(page);
    expect(await readLines(page, 2)).toEqual(['2:', '1: 7.00']);
    expect((await read(page)).menu.slice(0, 2)).toEqual(['E', 'D']);
    await press(page, 'B');
    expect(await readLines(page, 2)).toEqual(['2:', '1: 14.00']);
    await press(page, 'A');
    expect(await readLines(page, 2)).toEqual(['2: 14.00', '1: 5.00']);

    const earliest = Date.now();
    await press(page, 'α α T I M E ENTER');
    const latest = Date.now();
    const times: string[] = [];
    for (let time = earliest - 1000; time <= latest + 1000; time += 500) {
      const date = new Date(time);
      times.push(`1: ${(date.getHours() + date.getMinutes() / 100 + date.getSeconds() / 10_000).toFixed(2)}`);
    }

    expect(times).toContain((await readLines(page, 1))[0]);

    const [state] = (await readStates(page)).values();
    await expect.poll(async () => Buffer.compare([...(await readStates(page)).values()][0]!, state!), { timeout: 60_000 }).not.toBe(0);
    await choose(page, 'HP-35');
    await expect(page.locator('footer strong')).toHaveText('HP-35');
    await choose(page, name);
    await expect(display(page)).toBeVisible();
    await waitUntilIdle(page);
    expect((await readLines(page, 3)).slice(0, 2)).toEqual(['3: 14.00', '2: 5.00']);
  });

  /** QSG 1-3 (switching off), hp48gx-hardware.md, section 5.3 (the program looks only at ON). */
  test('a calculator that was off stays dark until ON', async ({ page }) => {
    await startWithEmptyStack(page);
    await press(page, '7 ENTER 8 ENTER RS(ON)');
    expect((await readPicture(page)).darkCount).toBe(0);

    await keepAndReload(page);
    expect((await readPicture(page)).darkCount).toBe(0);
    await press(page, '5');
    await page.waitForTimeout(500);
    expect((await readPicture(page)).darkCount).toBe(0);
    await press(page, 'ON');
    expect(await readLines(page, 4)).toEqual(['4:', '3:', '2: 7', '1: 8']);
  });

  /** UG 5-17 and 5-18: ON-A-F asks, and NO clears the memory. Esc, A, and F are its computer keys. */
  test('ON-A-F and NO clear the kept memory too', async ({ page }) => {
    await startWithEmptyStack(page);
    await press(page, "7 ENTER 5 ENTER ' α D STO");
    expect(await readLines(page, 2)).toEqual(['2:', '1: 7']);

    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    for (const key of ['Escape', 'a', 'f']) {
      await page.keyboard.down(key);
      await page.waitForTimeout(200);
    }

    for (const key of ['f', 'a', 'Escape']) {
      await page.keyboard.up(key);
      await page.waitForTimeout(200);
    }

    await expect(findKey(page, 'On')).toHaveAttribute('data-down', 'false');
    await waitForQuestion(page);
    await answerNo(page);
    await press(page, 'VAR');

    await keepAndReload(page);
    expect(await readLines(page, 4)).toEqual(['4:', '3:', '2:', '1:']);
    expect((await read(page)).menu).toEqual(['', '', '', '', '', '']);
  });
});
