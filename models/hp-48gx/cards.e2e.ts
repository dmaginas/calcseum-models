import { readFileSync } from 'node:fs';
import { type Download, expect, type Page, test } from '@playwright/test';
import { expectKeptFiles } from '../../tests/kept-files';
import { Hp48gxEmulator } from './emulator';
import { press, read, readLines, startWithEmptyStack } from './original-page';
import { hasRom, readRom } from './original-program';
import { OwnRom } from './own-rom';
import {
  cardFileText, choose, chooseFile, chooseText, click, display, emptySlot1Texts, emptySlot2Texts, expectCount, expectMenu,
  expectMessage, expectNotice, findCode, message, newCardText, noFileLine, open, programTexts, programTextsWithEmptySlots, readPicture,
  readStates, removeCardText, removeText, type RomFile, saveCardText, usedSlotTexts, writeState,
} from './page';
import type { Hp48gxRom } from './rom-file';
import { hashRom, unwrapState } from './state-frame';

/**
 * REQ-23, REQ-24, REQ-25, REQ-33: memory cards, by hp48gx-hardware.md of Calcseum, 12.6 and 12.7. The menu, the files, and
 * the kept memory need only a program of our own. The tests with ports need the original program, from `roms/gxrom-k` of
 * Calcseum, and are skipped without it. The tests make the content of all cards themselves.
 */
const kilobyte = 1024;
const megabyte = 1024 * kilobyte;

/**
 * A program that is off at the start, as in hp48gx-hardware.md, 5.3: OUT is 0, the key interrupts are off, and it sleeps.
 * Each press of ON switches it on or off. On, the display counts 1; off, it is dark.
 */
function createSwitch(): OwnRom {
  const rom = OwnRom.createWithDisplay().store(OwnRom.ram, 1);
  const off = rom.here;
  /** C=IN needs an empty C before; ?C#0 A: ON is still down. */
  const sleep = (display: number, output: number, keyInterrupts: string) => {
    rom.store(OwnRom.registers, display).add('D2').loadC(output, 3).add(OwnRom.setOutput, keyInterrupts);
    const release = rom.here;
    rom.add(OwnRom.readInputToC).gotoIf('8AE', release).add(OwnRom.sleep);
  };
  sleep(0, 0, OwnRom.maskKeys);
  sleep(8, 0x1ff, '8080');
  return rom.goto(off).at(OwnRom.interrupt).add(OwnRom.returnFromInterrupt);
}

const ownRom = createSwitch();
const own: RomFile = { name: 'switch.bin', content: ownRom.toFile() };
const other: RomFile = { name: 'other.bin', content: ownRom.toFile('Y') };
const ownLine = 'Emulator: switch.bin, revision Z';

const insertWhileOn = (slot: number) => `Switch the HP 48GX off before you insert a card into slot ${slot}.`;
const removeWhileOn = (slot: number) => `Switch the HP 48GX off before you remove the card from slot ${slot}.`;

/** Bytes without a pattern that a wrong order or place would keep. */
function createContent(size: number, seed: number): Uint8Array {
  const content = new Uint8Array(size);
  let value = seed;
  for (let i = 0; i < size; i++) {
    value = (Math.imul(value, 1_664_525) + 1_013_904_223) >>> 0;
    content[i] = value >>> 24;
  }

  return content;
}

const cardFile = (size: number, name = 'card.bin'): RomFile => ({ name, content: createContent(size, size) });

const insertFile = (page: Page, slot: number, file: RomFile) => chooseFile(page, file, cardFileText(slot));

async function start(page: Page, file = own): Promise<void> {
  await open(page);
  await chooseFile(page, file);
  await expectSwitchedOff(page);
}

async function expectSwitchedOff(page: Page): Promise<void> {
  await expect(display(page)).toBeVisible();
  await expect.poll(async () => (await readPicture(page)).darkCount).toBe(0);
}

async function switchOn(page: Page): Promise<void> {
  await click(page, 'On');
  await expectCount(page, 1);
}

async function switchOff(page: Page): Promise<void> {
  await click(page, 'On');
  await expectSwitchedOff(page);
}

async function closeMessage(page: Page): Promise<void> {
  await message(page).getByRole('button', { name: 'OK' }).click();
  await expect(message(page)).toHaveCount(0);
}

/** The cards in the kept state of this ROM; undefined if there is no state, and `null` for an empty slot. */
async function readKeptCards(page: Page, rom: Hp48gxRom = ownRom.toRom()): Promise<(Buffer | null)[] | undefined> {
  const romHash = await hashRom(rom);
  const state = (await readStates(page)).get(Buffer.from(romHash).toString('hex'));
  const content = state && await unwrapState(romHash, state);
  if (!content || typeof content === 'string') {
    return undefined;
  }

  const emulator = Hp48gxEmulator.restore(rom, content)!;
  return [1, 2].map((slot) => {
    const card = emulator.readCard(slot);
    return card ? Buffer.from(card) : null;
  });
}

const areEqual = (cards: (Buffer | null)[] | undefined, expected: (Uint8Array | null)[]): boolean =>
  cards !== undefined && cards.every((card, i) => {
    const other = expected[i]!;
    return card === null || other === null ? card === other : card.equals(other);
  });

/** Not with `toEqual`, which is slow for large cards. */
const expectKeptCards = (page: Page, card1: Uint8Array | null, card2: Uint8Array | null, rom?: Hp48gxRom) =>
  expect.poll(async () => areEqual(await readKeptCards(page, rom), [card1, card2]), { timeout: 10_000 }).toBe(true);

/** The bytes and the name of the card that the browser saves. */
async function saveCard(page: Page, slot: number): Promise<{ name: string; content: Buffer }> {
  const started = page.waitForEvent('download', { timeout: 5000 });
  await choose(page, saveCardText(slot));
  const download: Download = await started;
  return { name: download.suggestedFilename(), content: readFileSync(await download.path()) };
}

/** The browser reads the file `slow.bin` only after {@link finishReading}. */
const holdReading = (page: Page) =>
  page.addInitScript(() => {
    const read = Blob.prototype.arrayBuffer;
    Blob.prototype.arrayBuffer = async function () {
      if (this instanceof File && this.name === 'slow.bin') {
        await new Promise((resolve) => document.addEventListener('finish-reading', resolve, { once: true }));
      }

      return read.call(this);
    };
  });

const finishReading = (page: Page): Promise<void> =>
  findCode(page).evaluate(() => void document.dispatchEvent(new Event('finish-reading')));

/** REQ-23: entries, names, sizes, and the same entries while on */
test('the menu has the entries that fit each slot, on and off', async ({ page }) => {
  await open(page);
  await expectMenu(page, noFileLine, chooseText);
  await chooseFile(page, own);
  await expectSwitchedOff(page);
  await expectMenu(page, ownLine, ...programTextsWithEmptySlots);

  await choose(page, newCardText(1, '32 KB'));
  await expectMenu(page, ownLine, ...programTexts, ...usedSlotTexts(1), ...emptySlot2Texts);
  await choose(page, newCardText(2, '4 MB'));
  await expectMenu(page, ownLine, ...programTexts, ...usedSlotTexts(1), ...usedSlotTexts(2));
  await switchOn(page);
  await expectMenu(page, ownLine, ...programTexts, ...usedSlotTexts(1), ...usedSlotTexts(2));
  await switchOff(page);

  await choose(page, removeCardText(1));
  await expectMenu(page, ownLine, ...programTexts, ...emptySlot1Texts, ...usedSlotTexts(2));
  await choose(page, removeCardText(2));
  await switchOn(page);
  await expectMenu(page, ownLine, ...programTextsWithEmptySlots);
  await expect(message(page)).toHaveCount(0);

  await chooseFile(page, { name: 'small.bin', content: new Uint8Array(1000) });
  await expectMenu(page, 'No program: small.bin has 1000 bytes instead of 524288', chooseText, removeText);
  await choose(page, removeText);
  await expectMenu(page, noFileLine, chooseText);
});

/** REQ-23, REQ-24, REQ-25, REQ-33, INV-6 */
test('new cards and cards from files are kept without a key, and nothing is sent', async ({ page }) => {
  await start(page);
  const requests: string[] = [];
  page.on('request', (request) => request.url().startsWith('blob:') || requests.push(request.url()));
  page.on('websocket', (socket) => requests.push(socket.url()));
  const file = cardFile(512 * kilobyte);

  await choose(page, newCardText(1, '128 KB'));
  await expectKeptCards(page, new Uint8Array(128 * kilobyte), null);
  await insertFile(page, 2, file);
  await expectKeptCards(page, new Uint8Array(128 * kilobyte), file.content);
  expect((await saveCard(page, 2)).content.equals(file.content)).toBe(true);
  await choose(page, removeCardText(1));
  await expectKeptCards(page, null, file.content);
  expect(requests).toEqual([]);

  // The card file comes only once: after the reload, it does not come again, and the ROM runs without a selection.
  await expectKeptFiles(page, own.name);
  await page.reload();
  await expectSwitchedOff(page);
  await page.waitForTimeout(500);
  await expect(message(page)).toHaveCount(0);
  await expectMenu(page, ownLine, ...programTexts, ...emptySlot1Texts, ...usedSlotTexts(2));
  expect((await saveCard(page, 2)).content.equals(file.content)).toBe(true);

  await choose(page, removeCardText(2));
  await expectKeptCards(page, null, null);
  await expectKeptFiles(page, own.name);
  await page.reload();
  await expectSwitchedOff(page);
  await expectMenu(page, ownLine, ...programTextsWithEmptySlots);
});

/** REQ-24: hp48gx-hardware.md, 12.6, sizes */
test('each slot takes a file of each of its sizes', async ({ page }) => {
  await start(page);
  const sizes: [number, number[]][] = [
    [1, [32, 128]],
    [2, [32, 128, 512, 1024, 2048, 4096]],
  ];
  for (const [slot, kilobytes] of sizes) {
    for (const size of kilobytes) {
      const file = cardFile(size * kilobyte);
      await insertFile(page, slot, file);
      const { name, content } = await saveCard(page, slot);
      expect(name).toBe(`card-${slot}.bin`);
      expect(content.equals(file.content)).toBe(true);
      await choose(page, removeCardText(slot));
    }
  }

  await expect(message(page)).toHaveCount(0);
});

/** REQ-23, REQ-24: only while off, and unchanged */
test('while the calculator is on, nothing goes in or out', async ({ page }) => {
  const file = cardFile(32 * kilobyte);
  await start(page);
  await insertFile(page, 1, file);
  await switchOn(page);

  const acts: [() => Promise<void>, string][] = [
    [() => choose(page, removeCardText(1)), removeWhileOn(1)],
    [() => choose(page, newCardText(2, '1 MB')), insertWhileOn(2)],
    [() => insertFile(page, 2, file), insertWhileOn(2)],
  ];
  for (const [act, reason] of acts) {
    await act();
    await expectMessage(page, reason);
    await closeMessage(page);
  }

  await expectMenu(page, ownLine, ...programTexts, ...usedSlotTexts(1), ...emptySlot2Texts);
  await expectKeptCards(page, file.content, null);
});

/** REQ-24: wrong size, unreadable file, unchanged, message */
test('a file that is not a card of the slot is refused, and one with a wrong size is not read', async ({ page }) => {
  await page.addInitScript(() => {
    const read = Blob.prototype.arrayBuffer;
    Blob.prototype.arrayBuffer = function () {
      if (this instanceof File && this.name === 'unreadable.bin') {
        return Promise.reject(new DOMException('Not readable', 'NotReadableError'));
      }

      if (this instanceof File && this.name === 'wrong.bin') {
        console.log('wrong.bin was read');
      }

      return read.call(this);
    };
  });
  const lines: string[] = [];
  page.on('console', (line) => lines.push(line.text()));
  const kept = cardFile(128 * kilobyte);
  await start(page);
  await insertFile(page, 1, kept);

  const allowed = '32 KB, 128 KB, 512 KB, 1 MB, 2 MB, or 4 MB';
  const wrong = (size: number): RomFile => ({ name: 'wrong.bin', content: new Uint8Array(size) });
  const cases: [RomFile, string][] = [
    [wrong(64 * kilobyte), `Slot 2 takes cards of ${allowed}, not of 64 KB.`],
    [wrong(4 * megabyte + 1), `Slot 2 takes cards of ${allowed}, not of 4194305 bytes.`],
    [wrong(0), `Slot 2 takes cards of ${allowed}, not of 0 bytes.`],
    [cardFile(32 * kilobyte, 'unreadable.bin'), 'The browser cannot read the file.'],
  ];
  for (const [file, reason] of cases) {
    await insertFile(page, 2, file);
    await expectMessage(page, reason);
    await closeMessage(page);
  }

  await choose(page, removeCardText(1));
  await insertFile(page, 1, wrong(512 * kilobyte));
  await expectMessage(page, 'Slot 1 takes cards of 32 KB or 128 KB, not of 512 KB.');
  await closeMessage(page);
  await expectMenu(page, ownLine, ...programTextsWithEmptySlots);
  await expectKeptCards(page, null, null);
  expect(lines.filter((line) => line.includes('was read'))).toEqual([]);
});

test.describe('while a card file is read', () => {
  const slow = cardFile(128 * kilobyte, 'slow.bin');

  test.beforeEach(async ({ page }) => {
    await holdReading(page);
    await start(page);
  });

  /** REQ-24, REQ-23 */
  test('ON refuses it', async ({ page }) => {
    await insertFile(page, 1, slow);
    await switchOn(page);
    await expect(message(page)).toHaveCount(0);
    await finishReading(page);
    await expectMessage(page, insertWhileOn(1));
    await closeMessage(page);
    await expectMenu(page, ownLine, ...programTextsWithEmptySlots);
  });

  test('a new card in the same slot stays', async ({ page }) => {
    await insertFile(page, 1, slow);
    await choose(page, newCardText(1, '32 KB'));
    await finishReading(page);
    await expectMessage(page, 'Slot 1 already holds a card. Remove it first.');
    await closeMessage(page);
    await expectKeptCards(page, new Uint8Array(32 * kilobyte), null);
  });

  const changes: [string, (page: Page) => Promise<void>][] = [
    ['the removal of the ROM file', async (page) => {
      await choose(page, removeText);
      await expectNotice(page);
    }],
    ['another ROM file', async (page) => {
      await chooseFile(page, other);
      await expectMenu(page, 'Emulator: other.bin, revision Y', ...programTextsWithEmptySlots);
    }],
  ];
  for (const [title, change] of changes) {
    /** The same ROM comes back before the file is read, so the card would get into its slot. */
    test(`${title} drops it without a message`, async ({ page }) => {
      await insertFile(page, 1, slow);
      await change(page);
      await chooseFile(page, own);
      await expectMenu(page, ownLine, ...programTextsWithEmptySlots);
      await finishReading(page);
      await page.waitForTimeout(500);
      await expect(message(page)).toHaveCount(0);
      await expectMenu(page, ownLine, ...programTextsWithEmptySlots);
    });
  }
});

/** REQ-33 */
test('a card is saved at once, on and off, and its file goes into the other slot', async ({ page }) => {
  const file = cardFile(128 * kilobyte);
  await start(page);
  await insertFile(page, 1, file);
  const off = await saveCard(page, 1);
  await switchOn(page);
  const on = await saveCard(page, 1);
  for (const { name, content } of [off, on]) {
    expect(name).toBe('card-1.bin');
    expect(content.equals(file.content)).toBe(true);
  }

  await switchOff(page);
  await insertFile(page, 2, { name: on.name, content: on.content });
  const second = await saveCard(page, 2);
  expect(second.name).toBe('card-2.bin');
  expect(second.content.equals(file.content)).toBe(true);
  await expectKeptCards(page, file.content, file.content);
});

/** REQ-25: one for each ROM */
test('each ROM has its own cards', async ({ page }) => {
  const file = cardFile(32 * kilobyte);
  await start(page);
  await insertFile(page, 1, file);
  await chooseFile(page, other);
  await expectMenu(page, 'Emulator: other.bin, revision Y', ...programTextsWithEmptySlots);
  await choose(page, newCardText(2, '32 KB'));
  await expectKeptCards(page, null, new Uint8Array(32 * kilobyte), ownRom.toRom('Y'));
  await chooseFile(page, own);
  await expectMenu(page, ownLine, ...programTexts, ...usedSlotTexts(1), ...emptySlot2Texts);
  await expectKeptCards(page, file.content, null);
});

/** REQ-25: state not usable */
test('a damaged state gives an empty memory without cards', async ({ page }) => {
  await start(page);
  await choose(page, newCardText(1, '32 KB'));
  await choose(page, newCardText(2, '512 KB'));
  await expectKeptCards(page, new Uint8Array(32 * kilobyte), new Uint8Array(512 * kilobyte));
  await choose(page, removeText);
  await expectNotice(page);

  const [[key, state]] = [...await readStates(page)] as [[string, Uint8Array]];
  state[state.length - 1000]! ^= 1; // In the card of slot 2
  await writeState(page, key, state);

  await chooseFile(page, own);
  await expectSwitchedOff(page);
  await expectMenu(page, ownLine, ...programTextsWithEmptySlots);
  await expect(message(page)).toHaveCount(0);
});

/** Only with the original program in Calcseum. The keys are those of CardProgramTests.cs, with the ports of the User's Guide. */
test.describe('the original program', () => {
  test.skip(!hasRom, 'roms/gxrom-k is not in the folder of Calcseum');
  test.setTimeout(300_000); // The reader learns the fonts in an emulator of its own first.

  const line = 'Emulator: gxrom-k, revision K';

  const store = (page: Page, value: number, port: number) =>
    press(page, `${value} RS(+) ${port} ▶ α A SPC α α S T O ENTER`);

  async function recall(page: Page, port: number): Promise<string> {
    await press(page, `ON LS(DEL) RS(+) ${port} ▶ α A SPC α α R C L ENTER`);
    return (await readLines(page, 1))[0]!;
  }

  /** The last key has been typed; the state is stored half a second after it. */
  async function reload(page: Page): Promise<void> {
    await page.waitForTimeout(3000);
    await expectKeptFiles(page, 'gxrom-k');
    await page.reload();
    await expect(display(page)).toBeVisible();
  }

  /** REQ-23, REQ-24, REQ-33 */
  test('port 1 holds a variable until its card is removed, and has it again from the saved file', async ({ page }) => {
    await startWithEmptyStack(page);
    await press(page, 'RS(ON)');
    await choose(page, newCardText(1, '128 KB'));
    await press(page, 'ON ON');
    await store(page, 1, 1);
    expect(await recall(page, 1)).toBe('1: 1');

    await press(page, 'ON LS(DEL) RS(ON)');
    const { content } = await saveCard(page, 1);
    await choose(page, removeCardText(1));
    await press(page, 'ON ON');
    await recall(page, 1);
    // What revision K shows for a port that is missing, measured on 2026-12-28.
    const missing = await read(page);
    expect(missing.shows('RCL Error:')).toBe(true);
    expect(missing.shows('Port Not Available')).toBe(true);

    await press(page, 'ON LS(DEL) RS(ON)');
    await insertFile(page, 1, { name: 'card-1.bin', content });
    await press(page, 'ON ON');
    expect(await recall(page, 1)).toBe('1: 1');
    await expect(message(page)).toHaveCount(0);
  });

  /** REQ-23, REQ-25 */
  test('the ports 2 to 5 of a card with 512 KB keep their variables after a reload', async ({ page }) => {
    await startWithEmptyStack(page);
    await press(page, 'RS(ON)');
    await choose(page, newCardText(2, '512 KB'));
    await press(page, 'ON ON');
    for (const port of [2, 3, 4, 5]) {
      await store(page, 11 * port, port);
    }

    await reload(page);
    await expectMenu(page, line, ...programTexts, ...emptySlot1Texts, ...usedSlotTexts(2));
    for (const port of [5, 2, 4, 3]) {
      expect(await recall(page, port)).toBe(`1: ${11 * port}`);
    }

    // Each port lies in its own bank of 128 KB, so none is empty.
    const [, card] = (await readKeptCards(page, readRom()))!;
    expect(card).toHaveLength(512 * kilobyte);
    for (let bank = 0; bank < 4; bank++) {
      expect(card!.subarray(bank * 128 * kilobyte, (bank + 1) * 128 * kilobyte).some((value) => value !== 0)).toBe(true);
    }
  });
});
