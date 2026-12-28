import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { type FakeAudio, installFakeAudio } from '../../shared/sound/fake-audio';
import { calcseum } from '../../tests/calcseum';
import { expectKeptFiles } from '../../tests/kept-files';
import { Screen } from './display-reader';
import { OwnRom } from './own-rom';
import {
  choose, chooseFile, chooseText, click, display, expectMenu, expectNotice, findCode, findKey, loadText, name, noFileLine,
  open, readPicture, readStates, removeText, type RomFile, saveText, setHidden, soundText, waitUntilIdle,
} from './page';
import { parseKeys } from './shared-cases';

/**
 * REQ-21, REQ-22: the tones of the beeper in the browser, with a sound output that only records. Most tests use a program
 * of our own that plays tones after a key and shows the number of keys (own-rom.ts). Only the last test needs the original
 * program, from `roms/gxrom-k` of Calcseum, and is skipped without it. How a tone sounds is in sound.e2e.ts of the MG-880.
 */
declare const fakeAudio: FakeAudio;

const createFile = (name: string, ...tones: Parameters<typeof OwnRom.createBeeper>): RomFile =>
  ({ name, content: OwnRom.createBeeper(...tones).toFile() });

const short = createFile('short.bin', { frequency: 440, seconds: 0.3 });
const long = createFile('long.bin', { frequency: 440, seconds: 3 });
const two = createFile(
  'two.bin', { frequency: 440, seconds: 0.3 }, { frequency: 0, seconds: 0.3 }, { frequency: 880, seconds: 0.3 },
);

const audio = <T>(page: Page, read: (audio: FakeAudio) => T): Promise<T> =>
  findCode(page).evaluate(`(${read})(fakeAudio)`) as Promise<T>;

/** What is heard now: `440 100%`. */
const hear = (page: Page) => audio(page, (audio) => audio.hear());

/** The tones so far: frequency, and length in seconds. */
const readTones = async (page: Page) =>
  (await audio(page, (audio) => audio.sounds)).map(({ frequency, start, end }) => ({ frequency, seconds: end - start }));

/** A pitch in the picture of `hear`, within 2 % of 440 or 880 Hz. */
const low = /^4(3[2-9]|4[0-8]) 100%$/;
const high = /^8([67]\d|8\d|9[0-7]) 100%$/;

/** Runs this program. From now on, the time passes only in `page.clock.runFor`. */
async function start(page: Page, file: RomFile): Promise<void> {
  await page.clock.install({ time: 0 });
  await open(page);
  await chooseFile(page, file);
  await expect(display(page)).toBeVisible();
  await page.clock.runFor(200); // The program has started and sleeps.
  await page.clock.pauseAt(60_000);
  await page.clock.runFor(200);
}

/** The number of keys that the program has counted. */
async function readCount(page: Page): Promise<number> {
  const picture = await readPicture(page);
  return Array.from({ length: 20 }, (_, x) => (picture.isDark(x, 0) ? 2 ** x : 0)).reduce((sum, bit) => sum + bit);
}

/** The next key makes a tone, once the program sleeps again. */
async function expectNextTone(page: Page): Promise<void> {
  const before = (await readTones(page)).length;
  await click(page, 'Digit2');
  await page.clock.runFor(150);
  expect(await hear(page)).toMatch(low);
  expect(await readTones(page)).toHaveLength(before + 1);
}

/** Plays the long tone and stops in its middle. */
async function startLongTone(page: Page): Promise<void> {
  await start(page, long);
  await click(page, 'Digit1');
  await page.clock.runFor(1000);
  expect(await hear(page)).toMatch(low);
}

test.describe('with a sound output', () => {
  test.beforeEach(({ page }) => page.addInitScript(installFakeAudio));

  /** The program needs only a moment after the key, so the delay of the output is a part of these 100 ms. */
  test('a tone over many frames is one tone, with its pitch and its length', async ({ page }) => {
    await start(page, short);
    expect(await audio(page, (audio) => audio.contexts)).toBe(0);

    await findKey(page, 'Digit1').hover();
    await page.mouse.down();
    await page.clock.runFor(100);
    expect(await hear(page)).toMatch(low);
    await page.mouse.up();
    await page.clock.runFor(1000);

    expect(await hear(page)).toBe('');
    const tones = await readTones(page);
    expect(tones).toHaveLength(1);
    expect(Math.abs(tones[0]!.frequency - 440)).toBeLessThan(440 * 0.02);
    expect(Math.abs(tones[0]!.seconds - 0.3)).toBeLessThan(0.3 * 0.02);
  });

  test('the pause between two tones is silent', async ({ page }) => {
    await start(page, two);
    await click(page, 'Digit1');
    await page.clock.runFor(200);
    expect(await hear(page)).toMatch(low);
    await page.clock.runFor(250);
    expect(await hear(page)).toBe('');
    await page.clock.runFor(300);
    expect(await hear(page)).toMatch(high);
    await page.clock.runFor(1000);

    expect(await hear(page)).toBe('');
    const tones = await readTones(page);
    expect(tones).toHaveLength(2);
    for (const { seconds } of tones) {
      expect(Math.abs(seconds - 0.3)).toBeLessThan(0.3 * 0.02);
    }
  });

  test('the computer keyboard starts a tone too', async ({ page }) => {
    await start(page, short);
    await page.keyboard.press('1');
    await page.clock.runFor(150);
    expect(await hear(page)).toMatch(low);
  });

  test.describe('on a phone', () => {
    test.use({ hasTouch: true, viewport: { width: 360, height: 640 } });

    /** The browser allows sound only while a finger goes up. The tone comes later, when the program has seen the key. */
    test('the first tone of a visit is played completely, also after a short touch', async ({ page }) => {
      await start(page, short);
      await findCode(page).evaluate(() => {
        fakeAudio.isAllowed = false;
        addEventListener('pointerup', () => {
          fakeAudio.isAllowed = true;
          queueMicrotask(() => setTimeout(() => { fakeAudio.isAllowed = false; }));
        }, { capture: true, once: true });
      });

      await findKey(page, 'Digit1').tap();
      expect(await audio(page, (audio) => audio.state)).toBe('running');
      expect(await audio(page, (audio) => audio.sounds)).toEqual([]);
      await page.clock.runFor(1000);

      const tones = await readTones(page);
      expect(tones).toHaveLength(1);
      expect(Math.abs(tones[0]!.seconds - 0.3)).toBeLessThan(0.3 * 0.02);
    });
  });

  test.describe('that the browser does not allow yet', () => {
    test.beforeEach(({ page }) => page.addInitScript(() => { fakeAudio.isAllowed = false; }));

    for (const [delay, count] of [[800, 1], [1300, 0]] as const) {
      test(`a tone that ended ${delay} ms ago is ${count ? 'heard' : 'dropped'}`, async ({ page }) => {
        await start(page, short);
        await click(page, 'Digit1');
        await page.clock.runFor(400 + delay); // The tone starts within 0.1 s and lasts 0.3 s.
        expect(await audio(page, (audio) => audio.state)).toBe('suspended');

        await findCode(page).evaluate(() => { fakeAudio.isAllowed = true; });
        await page.mouse.move(2, 2);
        await findCode(page).evaluate(() => { window.dispatchEvent(new PointerEvent('pointerup')); });
        await page.clock.runFor(1000);
        expect(await audio(page, (audio) => audio.state)).toBe('running');
        expect(await readTones(page)).toHaveLength(count);
      });
    }
  });

  test('a hidden page is silent, and the rest of the tone does not come at the return', async ({ page }) => {
    await startLongTone(page);
    await setHidden(page, true);
    await page.clock.runFor(20);
    expect(await hear(page)).toBe('');
    await page.clock.runFor(5000);

    await setHidden(page, false);
    for (let i = 0; i < 30; i++) {
      await page.clock.runFor(100);
      expect(await hear(page)).toBe('');
    }

    expect(await readTones(page)).toHaveLength(1);
    await expectNextTone(page);
  });

  test('the removal of the ROM file ends a tone', async ({ page }) => {
    await startLongTone(page);
    await choose(page, removeText);
    await expectNotice(page);
    await page.clock.runFor(20);
    expect(await hear(page)).toBe('');
    await page.clock.runFor(3000);
    expect(await readTones(page)).toHaveLength(1);
  });

  test('another ROM file ends a tone, and its own tones are heard', async ({ page }) => {
    await startLongTone(page);
    await chooseFile(page, short);
    await expect.poll(async () => {
      await page.clock.runFor(20);
      return readCount(page);
    }).toBe(0);
    await page.clock.runFor(20);
    expect(await hear(page)).toBe('');
    await page.clock.runFor(500);
    expect(await readTones(page)).toHaveLength(1);
    await expectNextTone(page);
  });

  /** The kept state is in the middle of the tone, so the program goes on with it, but silently. */
  test('after a reload, the tone from before is not heard', async ({ page }) => {
    await startLongTone(page);
    await setHidden(page, true); // It stores the state at once.
    await expect.poll(async () => (await readStates(page)).size).toBe(1);
    await expectKeptFiles(page, long.name);

    await page.reload();
    await expect(display(page)).toBeVisible();
    for (let i = 0; i < 30; i++) {
      await page.clock.runFor(100);
      expect(await hear(page)).toBe('');
    }

    expect(await readCount(page)).toBe(1);
    expect(await readTones(page)).toEqual([]);
    await expectNextTone(page);
  });

  /** As the entry in the menu does, but without its clicks. */
  async function sendSoundChoice(page: Page, expected: 'on' | 'off'): Promise<void> {
    await page.evaluate(() =>
      document.querySelector('iframe')!.contentWindow!.postMessage({ calcseum: 1, type: 'choose', id: 'sound' }, '*'));
    await expect.poll(() => findCode(page).evaluate(() => localStorage.getItem('calcseum-models.sound'))).toBe(expected);
  }

  test('Sound off silences a tone at once, the program goes on, and the next tone is heard again', async ({ page }) => {
    await startLongTone(page);
    await sendSoundChoice(page, 'off');
    await page.clock.runFor(20);
    expect(await hear(page)).toBe('');
    await click(page, 'Digit3');
    await page.clock.runFor(200);
    expect(await readCount(page)).toBe(2);

    await sendSoundChoice(page, 'on');
    for (let i = 0; i < 30; i++) {
      await page.clock.runFor(100);
      expect(await hear(page)).toBe('');
    }

    expect(await readTones(page)).toHaveLength(1);
    await expectNextTone(page);
  });

  /** REQ-22: the entry, its check mark, and the choice for all models */
  test('Sound is in the menu with and without a ROM file, and the choice counts for the MG-880 too', async ({ page }) => {
    const expectSound = async (isOn: boolean) => {
      await page.getByRole('button', { name: 'Menu' }).click();
      await expect(page.getByRole('button', { name: soundText })).toHaveAttribute('aria-pressed', String(isOn));
      await page.keyboard.press('Escape');
    };

    await open(page);
    await expectMenu(page, noFileLine, chooseText);
    await expectSound(true);
    await choose(page, soundText);
    await expectSound(false);
    await expectMenu(page, noFileLine, chooseText);

    await chooseFile(page, { name: 'small.bin', content: new Uint8Array(1000) });
    await expectMenu(page, 'No program: small.bin has 1000 bytes instead of 524288', chooseText, removeText);
    await expectSound(false);

    await chooseFile(page, short);
    const line = 'Emulator: short.bin, revision Z';
    await expectMenu(page, line, chooseText, removeText, loadText, saveText);
    await expectSound(false);
    const expectSilentTone = async (count: number) => {
      await click(page, 'Digit1');
      await expect.poll(() => readCount(page)).toBe(count);
      await page.waitForTimeout(600);
      expect(await audio(page, (audio) => audio.contexts)).toBe(0);
    };
    await expectSilentTone(1);

    await expect.poll(async () => (await readStates(page)).size).toBe(1);
    await expectKeptFiles(page, short.name);
    await page.reload();
    await expect(display(page)).toBeVisible();
    await expectSound(false);
    await expectSilentTone(2);

    await choose(page, 'Casio MG-880');
    await expect(page.locator('footer strong')).toHaveText('Casio MG-880');
    await expectSound(false);
    await choose(page, soundText);
    await expectSound(true);
    await choose(page, name);
    await expect(display(page)).toBeVisible();
    await expectMenu(page, line, chooseText, removeText, loadText, saveText);
    await expectSound(true);
    await click(page, 'Digit1');
    await expect.poll(async () => (await readTones(page)).length).toBe(1);
  });
});

/** REQ-22 */
test.describe('without a sound output, everything else works, and no message comes', () => {
  const obstacles = {
    'the browser has none': () => Object.assign(globalThis, { AudioContext: undefined }),
    'the browser refuses it': () => { fakeAudio.isBroken = true; },
    'the browser never allows it': () => { fakeAudio.isAllowed = false; },
  };
  for (const [way, prepare] of Object.entries(obstacles)) {
    test(way, async ({ page }) => {
      const errors: Error[] = [];
      page.on('pageerror', (error) => errors.push(error));
      await page.addInitScript(installFakeAudio);
      await page.addInitScript(prepare);
      await open(page);
      await chooseFile(page, short);
      await expect(display(page)).toBeVisible();
      await page.waitForTimeout(200);
      for (const count of [1, 2]) {
        await click(page, 'Digit1');
        await expect.poll(() => readCount(page)).toBe(count);
        await page.waitForTimeout(600);
      }

      await choose(page, soundText);
      await choose(page, soundText);
      await click(page, 'Digit1');
      await expect.poll(() => readCount(page)).toBe(3);
      await expect(page.getByRole('alert')).toHaveCount(0);
      expect(errors).toEqual([]);
    });
  }
});

/** The AUR, entry BEEP. Only with the original program in Calcseum. */
test.describe('the original program', () => {
  const romPath = join(calcseum, 'roms/gxrom-k');
  test.skip(!existsSync(romPath), 'roms/gxrom-k is not in the folder of Calcseum');
  test.setTimeout(300_000); // The reader learns the fonts in an emulator of its own first.

  test('440 1 BEEP starts exactly one tone of 440 Hz for 1 s', async ({ page }) => {
    const { OriginalProgram } = await import('./original-program');
    const reader = OriginalProgram.reader;
    await page.addInitScript(installFakeAudio);
    await open(page);
    await chooseFile(page, { name: 'gxrom-k', content: new Uint8Array(readFileSync(romPath)) });
    await expect.poll(async () => reader.read(new Screen([await readPicture(page)])).shows('Try To Recover Memory?'), { timeout: 30_000 })
      .toBe(true);
    await click(page, 'F'); // NO clears the memory; the program takes keys only after it (hp48gx-hardware.md, 12.1).
    await page.waitForTimeout(5000);
    await waitUntilIdle(page);
    for (const { key } of parseKeys('ON 440 SPC 1 SPC α α B E E P')) {
      await click(page, key!);
      await page.waitForTimeout(200);
    }

    await page.waitForTimeout(500); // The cursor blinks, so the picture does not show that the program is ready.
    const before = (await readTones(page)).length;
    await click(page, 'Enter');
    await page.waitForTimeout(3000);

    const tones = (await readTones(page)).slice(before);
    expect(tones).toHaveLength(1);
    expect(Math.abs(tones[0]!.frequency - 440)).toBeLessThan(440 * 0.02);
    expect(Math.abs(tones[0]!.seconds - 1)).toBeLessThan(0.02);
  });
});
