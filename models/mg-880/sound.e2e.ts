import { expect, type Page, test } from '@playwright/test';
import { calcseumPort, modelsPort } from '../../tests/ports.ts';
import { type FakeAudio, installFakeAudio } from '../../shared/sound/fake-audio';
import { createSteadyTone, type Tone } from '../../shared/sound/tone';
import { createFadingTone } from './fading-tone';
import type { Mg880Key } from './key';
import {
  choose, click, expectDisplay, expectReady, findCode, findKey, focusModel, open, position, sendKey, setHidden,
} from './page';
import type { TimedTone } from './test-sound/main';

/**
 * The sound in the browser. The sources are those of mg880-behaviour.md, Sound and Melody mode; the numbers of the
 * requirements are those of epic-web-version.
 */
declare const fakeAudio: FakeAudio;

const noAudio = 'The WebKit of Playwright on Windows has no Web Audio API';

/** What the model plays, with a sound output that only records. */
test.describe('the model', () => {
  test.beforeEach(({ page }) => page.addInitScript(installFakeAudio));

  /** What is heard now: `500 100%`. */
  const hear = (page: Page) => findCode(page).evaluate(() => fakeAudio.hear());

  /** The frequencies of the tones so far. */
  const readTones = (page: Page) =>
    findCode(page).evaluate(() => fakeAudio.sounds.map(({ frequency }) => frequency));

  const expectNote = (page: Page, frequency: number) =>
    expect.poll(() => hear(page)).toMatch(new RegExp(`^${frequency} \\d+%$`));

  const expectSilence = (page: Page) => expect.poll(() => hear(page)).toBe('');

  async function openMelodyMode(page: Page): Promise<void> {
    await open(page);
    await position(page, 'Melody').click();
    await expect(position(page, 'Melody')).toHaveAttribute('aria-checked', 'true');
  }

  async function chooseSound(page: Page): Promise<void> {
    await choose(page, 'Sound');
  }

  async function expectSoundEntry(page: Page, isOn: boolean): Promise<void> {
    await page.getByRole('button', { name: 'Menu' }).click();
    await expect(page.getByRole('button', { name: 'Sound' })).toHaveAttribute('aria-pressed', String(isOn));
    await page.keyboard.press('Escape');
  }

  /** The song, from now on with a time that passes only in `page.clock.runFor`. */
  async function startSong(page: Page): Promise<void> {
    await page.clock.install({ time: 0 });
    await openMelodyMode(page);
    await page.clock.pauseAt(60_000);
    await focusModel(page);
    await page.keyboard.press('g');
    await expectDisplay(page, '≡');
    await page.clock.runFor(50);
    expect(await hear(page)).toMatch(/^500 /);
  }

  /** REQ-20. Video A, 35.8 to 41 s: a note lasts as long as its key is held. */
  test.describe('a note lasts as long as its key is held', () => {
    test('by mouse, also if the mouse leaves the key', async ({ page }) => {
      await openMelodyMode(page);
      await findKey(page, '1').hover();
      await page.mouse.down();
      await expectNote(page, 500);
      await page.waitForTimeout(1000);
      expect(await hear(page)).toBe('500 30%');
      await page.mouse.move(5, 300);
      await page.mouse.up();
      await expectSilence(page);
      await expectDisplay(page, '1.');
    });

    test('by touch', async ({ page }) => {
      await openMelodyMode(page);
      const touch = { pointerId: 7, pointerType: 'touch', button: 0, bubbles: true };
      await findKey(page, '1').dispatchEvent('pointerdown', touch);
      await expectNote(page, 500);
      await findKey(page, '1').dispatchEvent('pointerup', { ...touch, pointerId: 8 }); // Another finger
      await page.waitForTimeout(200);
      await expectNote(page, 500);
      await findKey(page, '1').dispatchEvent('pointerup', touch);
      await expectSilence(page);
    });

    for (const focus of ['page', 'model'] as const) {
      test(`by the computer keyboard, with the focus in the ${focus}`, async ({ page }) => {
        await openMelodyMode(page);
        if (focus === 'page') {
          await page.locator('footer').click();
        }

        await page.keyboard.down('1');
        await page.keyboard.down('1'); // A repetition
        await expectNote(page, 500);
        await page.keyboard.up('1');
        await expectSilence(page);
        expect(await readTones(page)).toEqual([500]);
      });
    }

    test('or until the window loses the focus', async ({ page }) => {
      await openMelodyMode(page);
      await sendKey(page, 'keydown', '1', 'Digit1');
      await expectNote(page, 500);
      await page.locator('footer').click(); // The frame no longer has the focus.
      await page.evaluate(() => window.dispatchEvent(new Event('blur')));
      await expectSilence(page);
    });

    /** Own choice: the key is up when neither the mouse nor the computer holds it. */
    test('by the mouse or by the computer keyboard', async ({ page }) => {
      await openMelodyMode(page);
      await findKey(page, '1').hover();
      await page.mouse.down();
      await page.keyboard.down('1');
      await page.mouse.up();
      await page.waitForTimeout(200);
      await expectNote(page, 500);
      await page.keyboard.up('1');
      await expectSilence(page);
    });
  });

  /** REQ-20. Video A, 38 to 42 s, and the collector page. */
  test('the scale and the blip are heard, and the keys calculate', async ({ page }) => {
    await openMelodyMode(page);
    await click(page, '1', '2', '3', '4', '5', '6', '7', '8');
    await expectDisplay(page, '12345678.');
    await click(page, '+');
    expect(await readTones(page)).toEqual([500, 564, 632, 672, 752, 840, 944, 1008, 1088]);
  });

  /** REQ-20. Video A, 46.2, 52.4, and 54.3 s. */
  test('the game plays its tones', async ({ page }) => {
    await page.clock.install({ time: 0 });
    await open(page, '05');
    await page.clock.pauseAt(60_000);
    await focusModel(page);
    await page.keyboard.press('g');
    for (let i = 0; i < 100; i++) {
      await page.clock.runFor(50);
    }

    await page.keyboard.press('+');
    await page.clock.runFor(200);
    await page.keyboard.press('+');
    await expect.poll(() => readTones(page)).toEqual([1088, 1088, 495]);
  });

  test.describe('on a phone', () => {
    test.use({ hasTouch: true, viewport: { width: 360, height: 640 } });

    /** REQ-20. A browser allows sound only when the finger goes up. Own choice: the note is then heard for 0.05 s. */
    test('a note that is the first touch is heard when the finger goes up', async ({ page }) => {
      await page.addInitScript(() => {
        fakeAudio.isAllowed = false;
      });
      await open(page);
      await position(page, 'Melody').tap();
      await expect(position(page, 'Melody')).toHaveAttribute('aria-checked', 'true');
      await findCode(page).evaluate(() => {
        addEventListener('pointerup', () => { fakeAudio.isAllowed = true; }, { capture: true, once: true });
      });
      expect(await findCode(page).evaluate(() => fakeAudio.state)).toBe('suspended');

      await findKey(page, '1').tap();
      await expect.poll(() => findCode(page).evaluate(() => fakeAudio.state)).toBe('running');
      const sounds = await findCode(page).evaluate(() => fakeAudio.sounds);
      expect(sounds).toHaveLength(1);
      expect(sounds[0]!.frequency).toBe(500);
      expect(sounds[0]!.end - sounds[0]!.start).toBeCloseTo(0.0515, 3);
    });
  });

  /** REQ-20. For the web, the song pauses while the page is hidden: decision in the story. */
  test('a hidden page is silent, and the song goes on from the same beat', async ({ page }) => {
    await startSong(page);
    await page.clock.runFor(300); // 0.35 s: Mi began after 0.273 s.
    expect(await hear(page)).toMatch(/^632 /);
    await setHidden(page, true);
    await page.clock.runFor(20);
    expect(await hear(page)).toBe('');
    const before = await readTones(page);
    await page.clock.runFor(10_000);
    expect(await readTones(page)).toEqual(before);
    await expectDisplay(page, '≡');

    await setHidden(page, false);
    await page.clock.runFor(50);
    expect(await hear(page)).toMatch(/^632 /);
    await page.clock.runFor(270);
    expect(await readTones(page)).toEqual([500, 632, 632, 672]);
  });

  /** REQ-20. Own choice. */
  test('after 2 s without a frame, the song advances by 0.1 s only', async ({ page }) => {
    await startSong(page);
    await page.clock.fastForward(2000); // Each timer fires at most once.
    await page.clock.runFor(60);
    expect(await readTones(page)).toEqual([500]); // At most 0.23 s are over.
    await page.clock.runFor(100);
    expect(await readTones(page)).toEqual([500, 632]);
  });

  /** REQ-21. Own choice: the song goes on silently and is heard again from its current beat. */
  test('Sound off silences the song, and Sound on plays it from its current beat', async ({ page }) => {
    await startSong(page);
    await chooseSound(page);
    await expectSoundEntry(page, false);
    await page.clock.runFor(20);
    expect(await hear(page)).toBe('');
    await page.clock.runFor(920);
    expect(await hear(page)).toBe('');
    expect(await readTones(page)).toEqual([500]);
    await expectDisplay(page, '≡');

    // 0.99 s: Sol began after 0.819 s and loses 10 % each 0.068 s. At its start and at "Sound off", the song plays Do.
    await chooseSound(page);
    await expectSoundEntry(page, true);
    await page.clock.runFor(20);
    expect(await hear(page)).toBe('752 80%');
    expect(await readTones(page)).toEqual([500, 752]);
  });

  /** Only the song comes back. */
  test.describe('a tone that ended early stays away', () => {
    /** What ends a tone, and what lets the model be heard again. */
    const pauses: Record<string, [(page: Page) => Promise<void>, (page: Page) => Promise<void>]> = {
      'Sound off and on': [(page) => sendSoundChoice(page, 'off'), (page) => sendSoundChoice(page, 'on')],
      'a hidden page': [(page) => setHidden(page, true), (page) => setHidden(page, false)],
    };

    /** As the entry in the menu does. But the menu would also let go of the held key. */
    async function sendSoundChoice(page: Page, expected: 'on' | 'off'): Promise<void> {
      await page.evaluate(() =>
        document.querySelector('iframe')!.contentWindow!.postMessage({ calcseum: 1, type: 'choose', id: 'sound' }, '*'));
      await expect.poll(() => findCode(page).evaluate(() => localStorage.getItem('calcseum-models.sound'))).toBe(expected);
    }

    async function expectNoReturn(page: Page, [pause, goOn]: (typeof pauses)[string]): Promise<void> {
      const before = await readTones(page);
      await pause(page);
      await page.clock.runFor(20);
      expect(await hear(page)).toBe('');
      await goOn(page);
      await page.clock.runFor(50);
      expect(await hear(page)).toBe('');
      expect(await readTones(page)).toEqual(before);
    }

    for (const [name, pause] of Object.entries(pauses)) {
      /** REQ-20, REQ-21. Video A, 113.2 s: a lost life, 1.95 s. That the tone does not come back: own choice. */
      test(`a tone of the game, after ${name}`, async ({ page }) => {
        await page.clock.install({ time: 0 });
        await open(page, '5');
        await page.clock.pauseAt(60_000);
        await focusModel(page);
        await page.keyboard.press('g');
        await expectDisplay(page, '000000');
        for (let i = 0; i < 200 && !(await hear(page)).startsWith('736 '); i++) {
          await page.clock.runFor(100);
        }

        expect(await hear(page)).toBe('736 100%');
        await expectNoReturn(page, pause);
      });

      /** REQ-20, REQ-21. Video A, 35.8 to 41 s: the note. That it does not come back: own choice. */
      test(`a held note, after ${name}`, async ({ page }) => {
        await page.clock.install({ time: 0 });
        await openMelodyMode(page);
        await page.clock.pauseAt(60_000);
        await findKey(page, '6').hover();
        await page.mouse.down();
        await expectDisplay(page, '6.');
        await page.clock.runFor(50);
        expect(await hear(page)).toBe('840 100%');
        await expectNoReturn(page, pause);
        await expect(findKey(page, '6')).toHaveAttribute('data-down', 'true');
      });
    }
  });

  /** REQ-21 */
  test('Sound off stays after a reload and after another model', async ({ page }) => {
    await open(page);
    await expectSoundEntry(page, true);
    await chooseSound(page);
    const expectSilentModel = async () => {
      await expectSoundEntry(page, false);
      await position(page, 'Melody').click();
      await click(page, '1', 'GAME');
      await expectDisplay(page, '≡');
      expect(await findCode(page).evaluate(() => fakeAudio.contexts)).toBe(0);
    };
    await expectSilentModel();
    expect(await findCode(page).evaluate(() => localStorage.getItem('calcseum-models.sound'))).toBe('off');

    await page.reload();
    await expectReady(page);
    await expectSilentModel();

    await choose(page, 'TI-Datamath');
    await expect(page.getByRole('group', { name: 'TI-Datamath' })).toBeVisible();
    await choose(page, 'Casio MG-880');
    await expectReady(page);
    await expectSilentModel();

    await chooseSound(page);
    await expectSoundEntry(page, true);
    await expect.poll(() => hear(page)).not.toBe(''); // The song goes on.
  });

  /** REQ-21 */
  test('without the storage, Sound off stays until the page is closed, and no message comes', async ({ page }) => {
    const errors: Error[] = [];
    page.on('pageerror', (error) => errors.push(error));
    await page.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException('refused', 'QuotaExceededError');
      };
    });
    await page.goto('/');
    await choose(page, 'Casio MG-880');
    await expectReady(page);
    await expectSoundEntry(page, true);
    await chooseSound(page);
    await expectSoundEntry(page, false);
    await position(page, 'Melody').click();
    await click(page, '1');
    await expectDisplay(page, '1.');
    expect(await findCode(page).evaluate(() => fakeAudio.contexts)).toBe(0);
    expect(errors).toEqual([]);
  });

  /** REQ-21 */
  test('only a model with sound has the entry', async ({ page }) => {
    await open(page);
    for (const [name, engine] of [['TI-Datamath', 'Simulator'], ['HP-35', 'Simulator'], ['Casio MG-880', 'Simulator']] as const) {
      await choose(page, name);
      await expect(page.locator('footer strong')).toHaveText(name);
      await page.getByRole('button', { name: 'Menu' }).click();
      await expect(page.locator('li.engine')).toHaveText(engine); // The model is ready, so its entries are there.
      await expect(page.getByRole('button', { name: 'Sound' })).toHaveCount(name === 'Casio MG-880' ? 1 : 0);
      await page.keyboard.press('Escape');
    }
  });
});

/** REQ-22 */
test.describe('without a sound output, the display is the same, and no message comes', () => {
  const obstacles = {
    'the browser has none': () => Object.assign(globalThis, { AudioContext: undefined }),
    'the browser refuses it': () => { fakeAudio.isBroken = true; },
    'the browser never allows it': () => { fakeAudio.isAllowed = false; },
  };
  for (const [name, prepare] of Object.entries(obstacles)) {
    test(name, async ({ page }) => {
      const errors: Error[] = [];
      page.on('pageerror', (error) => errors.push(error));
      await page.addInitScript(installFakeAudio);
      await page.addInitScript(prepare);
      await open(page);
      await click(page, 'GAME');
      await expectDisplay(page, '000000');
      await position(page, 'Melody').click();
      await expectDisplay(page, '0.');
      const steps: [Mg880Key, string][] = [['4', '4.'], ['+', '4.'], ['3', '3.'], ['=', '7.'], ['GAME', '≡'], ['2', '2.']];
      for (const [key, display] of steps) {
        await click(page, key);
        await expectDisplay(page, display);
      }

      await choose(page, 'Sound');
      await choose(page, 'Sound');
      await click(page, 'AC');
      await expectDisplay(page, '0.');
      await expect(page.getByRole('alert')).toHaveCount(0);
      expect(errors).toEqual([]);
    });
  }
});

/**
 * With the real sound output. Playwright counts as an action of the user when it runs code in the frame or looks for something
 * there. So the model writes its state to the console, and the tests look only at the page around it.
 */
test.describe('the browser allows the sound', () => {
  async function openSilently(page: Page): Promise<string[]> {
    const states: string[] = [];
    page.on('console', (message) => {
      if (message.text().startsWith('sound: ')) {
        states.push(message.text().slice('sound: '.length));
      }
    });
    await page.addInitScript(() => {
      globalThis.AudioContext = class extends AudioContext {
        constructor() {
          super();
          console.log(`sound: ${this.state}`);
          this.addEventListener('statechange', () => console.log(`sound: ${this.state}`));
        }
      };
    });
    // Another site than that of the model: else Chromium passes on that the user clicked, and the permission has no effect.
    await page.goto(`http://localhost:${calcseumPort}/`);
    await choose(page, 'Casio MG-880');
    await expect(page.locator('footer strong')).toHaveText('Casio MG-880');
    await expect(page.locator('footer p').nth(1)).toContainText('Version'); // The model has answered.
    await expect(page.locator('iframe')).toBeVisible();
    return states;
  }

  /** REQ-20. It fails without `allow="autoplay"` at the frame in Calcseum. */
  test('keyboard only: after the choice in the menu, without a click into the model', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Only Chromium knows allow="autoplay"');
    const states = await openSilently(page);
    await page.keyboard.press('g');
    await expect.poll(() => states.at(-1)).toBe('running');
  });

  test.describe('on a phone', () => {
    test.use({ hasTouch: true, viewport: { width: 360, height: 640 } });

    /** REQ-20 */
    test('at the first touch', async ({ page, browserName }) => {
      test.skip(browserName === 'webkit' && process.platform === 'win32', noAudio);
      // Without a sound device, only Chromium lets the time of the context run.
      test.skip(browserName !== 'chromium' && !!process.env.CI, 'The machines of GitHub have no sound device');
      const states = await openSilently(page);
      const box = (await page.locator('iframe').boundingBox())!;
      await page.touchscreen.tap(box.x + (box.width * 98) / 680, box.y + (box.height * 720) / 1140); // GAME
      await expect.poll(() => states.at(-1)).toBe('running');
    });
  });
});

/** REQ-20: the cases of ToneGeneratorTests of the desktop app, on what the browser calculates. The limits are own choices. */
test.describe('a calculated tone', () => {
  const rate = 48_000;
  const fullVolume = 0.2;

  test.beforeEach(async ({ page, browserName }) => {
    test.skip(browserName === 'webkit' && process.platform === 'win32', noAudio);
    await page.goto(`http://127.0.0.1:${modelsPort}/mg-880/test-sound/`);
    await page.waitForFunction(() => 'render' in window);
  });

  const renderAll = (page: Page, tones: TimedTone[], seconds: number) =>
    page.evaluate(
      ([tones, seconds, rate]) =>
        (window as unknown as { render: (...args: [TimedTone[], number, number]) => Promise<number[]> }).render(tones, seconds, rate),
      [tones, seconds, rate] as [TimedTone[], number, number],
    );

  const render = (page: Page, tone: Tone, seconds: number) => renderAll(page, [[tone, 0]], seconds);

  const cut = (samples: number[], start: number, end: number) => samples.slice(Math.round(start * rate), Math.round(end * rate));

  const findLastSound = (samples: number[]) => samples.findLastIndex((sample) => Math.abs(sample) > 1e-5) / rate;

  /** The time between the first and the last start of a wave. */
  function measureFrequency(samples: number[], start: number, end: number): number {
    const part = cut(samples, start, end);
    const places: number[] = [];
    for (let i = 1; i < part.length; i++) {
      const [before, after] = [part[i - 1]!, part[i]!];
      if (before < 0 && after >= 0) {
        places.push(i - after / (after - before));
      }
    }

    return ((places.length - 1) * rate) / (places.at(-1)! - places[0]!);
  }

  const measureLoudness = (samples: number[], start: number, end: number) => {
    const part = cut(samples, start, end);
    return Math.sqrt(part.reduce((sum, sample) => sum + sample * sample, 0) / part.length);
  };

  const findLoudest = (samples: number[], start: number, end: number) =>
    cut(samples, start, end).reduce((loudest, sample) => Math.max(loudest, Math.abs(sample)), 0);

  /** The amplitude of one frequency in one second of samples. */
  function measureStrength(samples: number[], frequency: number): number {
    let [real, imaginary] = [0, 0];
    for (const [i, sample] of samples.entries()) {
      const angle = (2 * Math.PI * ((frequency * i) % samples.length)) / samples.length;
      real += sample * Math.cos(angle);
      imaginary += sample * Math.sin(angle);
    }

    return (2 * Math.hypot(real, imaginary)) / samples.length;
  }

  const expectNear = (actual: number, expected: number, tolerance: number) =>
    expect(Math.abs(actual - expected), `${actual} instead of ${expected}`).toBeLessThanOrEqual(tolerance);

  function expectBetween(actual: number, lowest: number, highest: number): void {
    expect(actual).toBeGreaterThanOrEqual(lowest);
    expect(actual).toBeLessThanOrEqual(highest);
  }

  test('has its pitch and its length', async ({ page }) => {
    for (const [frequency, seconds] of [[420, 0.5], [495, 0.03], [736, 1.95], [1088, 0.05], [1128, 0.5]] as const) {
      const samples = await render(page, createSteadyTone(frequency, seconds), seconds + 0.1);
      expectNear(findLastSound(samples), seconds, 0.002);
      expectNear(measureFrequency(samples, 0.002, seconds - 0.002), frequency, frequency * 0.005);
      expectBetween(measureLoudness(samples, 0.002, seconds - 0.002) / fullVolume, 0.8, 1.1);
    }
  });

  /** Video A, 92.9 s: from 2060 to 1540 Hz. */
  test('of a UFO falls evenly', async ({ page }) => {
    const samples = await render(page, [{ startFrequency: 2060, endFrequency: 1540, volume: 1, seconds: 0.4 }], 0.4);
    expectNear(measureFrequency(samples, 0, 0.05), 2027.5, 15);
    expectNear(measureFrequency(samples, 0.175, 0.225), 1800, 15);
    expectNear(measureFrequency(samples, 0.35, 0.4), 1572.5, 15);
  });

  /** Collector page and video A: 7 steps of 10 %, one each 0.11 s, down to 30 %. */
  test('of a note becomes quieter and stays', async ({ page }) => {
    const samples = await render(page, createFadingTone(500, 110), 3);
    const full = measureLoudness(samples, 0.01, 0.1);
    for (let step = 1; step <= 7; step++) {
      expectNear(measureLoudness(samples, step * 0.11 + 0.01, step * 0.11 + 0.1) / full, 1 - step * 0.1, 0.01);
    }

    expectNear(measureLoudness(samples, 2.9, 3) / full, 0.3, 0.01);
  });

  /** Video A, 77.4 s: gaps between the four tones. */
  test('is silent in a gap and after its end', async ({ page }) => {
    const [part] = createSteadyTone(1088, 0.21);
    const samples = await render(page, [part!, { ...part!, volume: 0, seconds: 0.22 }, part!], 0.7);
    expect(measureLoudness(samples, 0.05, 0.2)).toBeGreaterThan(0.1);
    expect(findLoudest(samples, 0.213, 0.429)).toBeLessThan(1e-5);
    expect(measureLoudness(samples, 0.44, 0.6)).toBeGreaterThan(0.1);
    expect(findLoudest(samples, 0.643, 0.7)).toBeLessThan(1e-5);
  });

  /** Own choice. */
  test('needs no frequency in a gap', async ({ page }) => {
    const gap = { startFrequency: 0, endFrequency: 0, volume: 0, seconds: 0.01 };
    expect(findLoudest(await render(page, [gap], 0.1), 0, 0.1)).toBe(0);
    const samples = await render(page, [...createSteadyTone(1088, 0.05), gap], 0.1);
    expectNear(findLastSound(samples), 0.0515, 0.0005);
  });

  /** A sudden start or end would click. The volume needs 1.5 ms for it. */
  test('rises and falls gradually', async ({ page }) => {
    const tone = createFadingTone(2000, 1000); // Each half of the wave lasts 0.25 ms.
    const samples = await renderAll(page, [[tone, 0, 0.1]], 0.2);
    const full = findLoudest(samples, 0.01, 0.02);
    expectBetween(findLoudest(samples, 0, 0.0005) / full, 0.1, 0.5);
    expectBetween(findLoudest(samples, 0.0005, 0.001) / full, 0.4, 0.8);
    expectBetween(findLoudest(samples, 0.002, 0.003) / full, 0.95, 1.05);

    expectBetween(findLoudest(samples, 0.1005, 0.101) / full, 0.4, 0.8);
    expectBetween(findLastSound(samples) - 0.1, 0.001, 0.002);
  });

  /** The rest of a note can begin with a part that is shorter than the ramp. */
  test('rises gradually if its first part is very short', async ({ page }) => {
    const samples = await render(page, createFadingTone(2000, 100, 99.9), 0.1);
    const full = findLoudest(samples, 0.01, 0.02);
    expectBetween(findLoudest(samples, 0, 0.0005) / full, 0.1, 0.5);
    expectBetween(findLoudest(samples, 0.0005, 0.001) / full, 0.4, 0.85);
  });

  /** On the web, the waves of both tones overlap for the 1.5 ms, instead of one that goes on. */
  test('is replaced by another one without a gap and without a jump', async ({ page }) => {
    for (const change of [0.05, 0.0503, 0.0507, 0.0511]) {
      const samples = await renderAll(page, [[createFadingTone(2000, 1000), 0, change], [createFadingTone(1128, 1000), change]], 0.1);
      const full = findLoudest(samples, 0.01, 0.02);
      for (let start = change - 0.002; start < change + 0.003; start += 0.0005) {
        expectBetween(findLoudest(samples, start, start + 0.0005) / full, 0.25, 1.1);
      }

      expectNear(measureFrequency(samples, change + 0.002, 0.1), 1128, 6);
    }
  });

  /** Harmonics above half of the sample rate would come back as false tones. */
  test('has only its odd harmonics', async ({ page }) => {
    for (const frequency of [420, 1088, 2060]) {
      const samples = cut(await render(page, createSteadyTone(frequency, 2), 2), 0.5, 1.5); // One second: whole periods
      const fundamental = measureStrength(samples, frequency);
      expectNear(measureStrength(samples, 3 * frequency) / fundamental, 1 / 3, 0.01); // Equal halves
      expectNear(measureStrength(samples, 5 * frequency) / fundamental, 1 / 5, 0.01);
      for (let other = 50; other < 20_000; other += 50) {
        if (other % frequency !== 0 || (other / frequency) % 2 === 0) {
          expect(measureStrength(samples, other) / fundamental, `${other} Hz`).toBeLessThan(0.001);
        }
      }
    }
  });
});
