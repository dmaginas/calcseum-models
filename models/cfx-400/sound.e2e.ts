import { expect, type Page, test } from '@playwright/test';
import { type FakeAudio, installFakeAudio } from '../../shared/sound/fake-audio';
import {
  choose, click, downKeys, expectDisplay, expectReady, findCode, findKey, focusModel, holdButton, holders, model, openWithClock,
  pass, setAlarm, setHidden,
} from './page';

/**
 * What the watch plays, with a sound output that only records. The sources are the manual and the own choices of
 * cfx400-behaviour.md, Alarm and sounds and Web version; the numbers of the requirements are those of epic-casio-cfx400. How
 * the shared output sounds is in sound.e2e.ts of the MG-880.
 *
 * The watch begins a tone at a frame, so up to 16 ms after its moment. The time starts 0.1 s after the full second.
 */
declare const fakeAudio: FakeAudio;

test.use({ timezoneId: 'UTC' });
test.beforeEach(({ page }) => page.addInitScript(installFakeAudio));

/** What is heard now: `2048 100%`. */
const hear = (page: Page) => findCode(page).evaluate(() => fakeAudio.hear());

/** From when to when a beep is heard, in seconds after 10:01:00, the start of the alarm. */
type Beep = readonly [start: number, end: number];

/**
 * Records from now on what is heard, read each 1 ms. The alarm is one tone with gaps for the browser, and here it becomes its
 * beeps.
 */
const record = (page: Page) =>
  findCode(page).evaluate(() => {
    const beeps: [number, number][] = [];
    let isHeard = false;
    Object.assign(globalThis, { beeps });
    setInterval(() => {
      const pitch = fakeAudio.hear().split(' ')[0]!;
      const now = (Date.now() - Date.parse('2026-06-30T10:01:00Z')) / 1000;
      if (pitch && pitch !== '2048') {
        throw new Error(`${pitch} Hz`);
      }

      if (pitch && !isHeard) {
        beeps.push([now, now]);
      } else if (isHeard) {
        beeps.at(-1)![1] = now;
      }

      isHeard = !!pitch;
    }, 1);
  });

const readBeeps = (page: Page): Promise<Beep[]> =>
  findCode(page).evaluate(() => (globalThis as unknown as { beeps: [number, number][] }).beeps);

/** The beeps of an alarm from one second after its start to another. */
function listAlarm(from: number, to: number, start = 0): Beep[] {
  return Array.from({ length: 80 }, (_, i) => [Math.max(i / 4, from), Math.min(i / 4 + 0.125, to)] as const)
    .filter(([first, last]) => first < last)
    .map(([first, last]) => [start + first, start + last]);
}

/** A tone starts and ends up to a frame and 10 ms of the output later. */
async function expectBeeps(page: Page, ...expected: Beep[]): Promise<void> {
  const beeps = await readBeeps(page);
  expect(beeps, JSON.stringify(beeps)).toHaveLength(expected.length);
  for (const [i, beep] of beeps.entries()) {
    for (const edge of [0, 1] as const) {
      const delay = beep[edge] - expected[i]![edge];
      expect(delay, `beep ${i}: ${beep} instead of ${expected[i]}`).toBeGreaterThan(-0.004);
      expect(delay, `beep ${i}: ${beep} instead of ${expected[i]}`).toBeLessThan(0.04);
    }
  }
}

/** The steps of the recorder, and the ramps of 1.5 ms. */
async function expectLengths(page: Page, seconds: number): Promise<void> {
  for (const [start, end] of await readBeeps(page)) {
    expect(Math.abs(end - start - seconds), `${end - start} s instead of ${seconds} s`).toBeLessThan(0.004);
  }
}

/** The browser refuses the sound from the start, until `allowAtNextAction`. */
const refuseSound = (page: Page) => page.addInitScript(() => { fakeAudio.isAllowed = false; });

/** As a browser does: the next press of the mouse allows the sound, before the watch gets it. */
const allowAtNextAction = (page: Page) =>
  findCode(page).evaluate(() =>
    addEventListener('pointerdown', () => { fakeAudio.isAllowed = true; }, { capture: true, once: true }));

const expectNoMessage = (page: Page) => expect(page.getByRole('alert')).toHaveCount(0);

async function expectSoundEntry(page: Page, isOn: boolean): Promise<void> {
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByRole('button', { name: 'Sound' })).toHaveAttribute('aria-pressed', String(isOn));
  await page.keyboard.press('Escape');
}

/** Chooses the entry `Sound`, and waits until the watch has it. */
async function turnSound(page: Page, choice: 'on' | 'off'): Promise<void> {
  await choose(page, 'Sound');
  await expect.poll(() => findCode(page).evaluate(() => localStorage.getItem('calcseum-models.sound'))).toBe(choice);
}

/** Opens the watch with the alarm at 10:01, and lets the time pass until so many milliseconds after its start. It records. */
async function openInAlarm(page: Page, milliseconds: number): Promise<void> {
  await openWithClock(page);
  await setAlarm(page);
  await record(page);
  await pass(page, 59_900 + milliseconds);
}

/** REQ-11, REQ-24. Source: manual A p. 3, 20 seconds; own choice, 2048 Hz and 4 beeps a second. */
test('the alarm is 80 beeps in 20 s', async ({ page }) => {
  await openInAlarm(page, 20_050);
  await pass(page, 5000);
  expect(await readBeeps(page)).toHaveLength(80);
  await expectBeeps(page, ...listAlarm(0, 20));
  await expectLengths(page, 0.125);
});

/** REQ-11, own choice: the output has paused after 30 s of silence. */
test('an alarm 60 s after the last key and tone begins at its start', async ({ page }) => {
  await openWithClock(page, '09:59:55');
  await click(page, 'CCCB10A01BLC'); // Back to the time
  await click(page, 'CCCC'); // To the stopwatch
  await record(page);
  await pass(page, 4900); // To 10:00:00.
  await click(page, 'A');
  await pass(page, 40_000);
  expect(await findCode(page).evaluate(() => fakeAudio.state)).toBe('suspended');
  await pass(page, 45_000);
  await expectBeeps(page, [-60, -59.95], ...listAlarm(0, 20));
});

/** REQ-11. Source: manual A p. 3; decided 2026-12-29: the key does nothing else. */
test('5 in the scientific mode ends the alarm at once', async ({ page }) => {
  await openWithClock(page);
  await setAlarm(page);
  await click(page, 'C4');
  await expectDisplay(page, '4.:Alarm');
  await record(page);
  await pass(page, 59_900 + 5050);
  expect(await hear(page)).toBe('2048 100%');
  await click(page, '5');
  await pass(page, 20);
  expect(await hear(page)).toBe('');
  await expectDisplay(page, '4.:Alarm');
  await pass(page, 20_000);
  await expectBeeps(page, ...listAlarm(0, 5.05));
});

test.describe('the browser refuses the sound at first', () => {
  test.beforeEach(({ page }) => refuseSound(page));

  /** REQ-11, own choice */
  test('allowed 5 s after the start of the alarm, the rest is heard', async ({ page }) => {
    await openInAlarm(page, 5050);
    await expectNoMessage(page);
    await allowAtNextAction(page);
    await focusModel(page); // A click on the case ends no alarm.
    await pass(page, 25_000);
    await expectBeeps(page, ...listAlarm(5.05, 20));
    await expectNoMessage(page);
  });

  /** REQ-11, own choice */
  test('a key that ends the alarm and allows the sound plays nothing of it', async ({ page }) => {
    await openInAlarm(page, 5050);
    await allowAtNextAction(page);
    await click(page, '5');
    await pass(page, 25_000);
    expect(await findCode(page).evaluate(() => fakeAudio.state)).toBe('running');
    await expectBeeps(page);
    await expectDisplay(page, 'TU 6-30 10:01 30:AM Alarm');
  });
});

/** REQ-12. Source: manual A p. 3, on every full hour; own choice, one beep of 0.1 s. */
test('the hourly signal is one beep', async ({ page }) => {
  await openWithClock(page, '09:59:59');
  await click(page, 'CCCLLC'); // Only the signal
  await expectDisplay(page, 'TU 6-30 9:59 59:AM Signal');
  await record(page);
  await pass(page, 5000);
  await expectDisplay(page, 'TU 6-30 10:00 04:AM Signal');
  await expectBeeps(page, [-60, -59.9]);
  await expectLengths(page, 0.1);
});

/** REQ-12, own choice */
test('of a signal and an alarm at the same time, only the alarm sounds', async ({ page }) => {
  await openWithClock(page, '09:59:59');
  await click(page, 'CCCB10A00BLLLC');
  await expectDisplay(page, 'TU 6-30 9:59 59:AM Alarm Signal');
  await record(page);
  await pass(page, 25_000);
  await expectBeeps(page, ...listAlarm(0, 20, -60));
});

/** REQ-13, decided 2026-12-29 */
test('an alarm that begins on a hidden page is not heard, also not after the return', async ({ page }) => {
  await openWithClock(page);
  await setAlarm(page);
  await record(page);
  await pass(page, 49_950);
  await setHidden(page, true);
  await pass(page, 20_000);
  await setHidden(page, false);
  await pass(page, 15_000);
  await expectDisplay(page, 'TU 6-30 10:01 25:AM Alarm');
  await expectBeeps(page);
});

/** REQ-13, decided 2026-12-29 */
for (const [seconds, rest] of [[5, 'the rest'], [30, 'nothing more']] as const) {
  test(`of an alarm that the page hides for ${seconds} s, ${rest} is heard`, async ({ page }) => {
    await openInAlarm(page, 5050);
    expect(await hear(page)).toBe('2048 100%');
    await setHidden(page, true);
    await pass(page, 20);
    expect(await hear(page)).toBe('');
    await pass(page, seconds * 1000 - 20);
    await setHidden(page, false);
    await pass(page, 20_000);
    await expectBeeps(page, ...listAlarm(0, 5.05), ...listAlarm(5.05 + seconds, 20));
  });
}

/** REQ-15. Source: manual A p. 3. */
test.describe('A held for 3 s in the alarm mode sounds the alarm', () => {
  test.use({ hasTouch: true });

  for (const holder of holders) {
    test(`by ${holder}`, async ({ page, browserName }) => {
      test.skip(holder === 'touch' && browserName !== 'chromium', 'Only Chromium can hold a touch');
      await openWithClock(page);
      await click(page, 'CCC');
      await record(page);
      const button = await holdButton(page, holder, 'A');
      await expect(findKey(page, 'A')).toHaveAttribute('data-down', 'true');
      await pass(page, 50);
      expect(await hear(page)).toBe('2048 100%');
      await pass(page, 3000);
      await button.release();
      await expect(downKeys(page)).toHaveCount(0);
      await pass(page, 5000);
      expect(await hear(page)).toBe('');
      await expectBeeps(page, ...listAlarm(0, 3.05, -59.9)); // From 10:00:00.1.
    });
  }
});

/** REQ-15. Source: manual A p. 6; own choice, 0.05 s. */
test('the stopwatch beeps at its start and its stop, and not at the reset', async ({ page }) => {
  await openWithClock(page);
  await click(page, 'CCCC');
  await record(page);
  await click(page, 'A'); // At 10:00:00.1
  await pass(page, 1000);
  await click(page, 'A');
  await pass(page, 1000);
  await click(page, 'L');
  await expectDisplay(page, 'ST 00 0:00 00');
  await pass(page, 1000);
  await expectBeeps(page, [-59.9, -59.85], [-58.9, -58.85]);
  await expectLengths(page, 0.05);
});

/** REQ-19, own choice */
test('Sound off silences the alarm at once, and Sound on gives its rest', async ({ page }) => {
  await openInAlarm(page, 5050);
  expect(await hear(page)).toBe('2048 100%');
  await turnSound(page, 'off');
  await pass(page, 20);
  expect(await hear(page)).toBe('');
  await pass(page, 4980); // To 10.05 s
  await expectDisplay(page, 'TU 6-30 10:01 10:AM Alarm');
  await turnSound(page, 'on');
  await pass(page, 15_000);
  await expectBeeps(page, ...listAlarm(0, 5.05), ...listAlarm(10.05, 20));
  await expectDisplay(page, 'TU 6-30 10:01 25:AM Alarm');
});

/** REQ-19, own choice: the choice is common to all models. */
test('Sound off stays after a reload, and in the MG-880', async ({ page }) => {
  await openWithClock(page);
  await expectSoundEntry(page, true);
  await turnSound(page, 'off');
  const expectSilentWatch = async () => {
    await expectSoundEntry(page, false);
    await record(page);
    await click(page, 'CCCCA');
    await pass(page, 1000);
    await expectDisplay(page, /^ST \d\d 0:00 0[01]$/);
    await expectBeeps(page);
  };
  await expectSilentWatch();

  await page.reload();
  await pass(page, 1000); // Calcseum may ask the model again.
  await expectReady(page);
  await expectSilentWatch();
  expect(await findCode(page).evaluate(() => fakeAudio.contexts)).toBe(0);

  await choose(page, 'Casio MG-880');
  await pass(page, 1000);
  await expect(page.locator('footer strong')).toHaveText('Casio MG-880');
  await expect(model(page).getByRole('group', { name: 'Casio MG-880' })).toBeVisible();
  await expectSoundEntry(page, false);
  await model(page).getByRole('radio', { name: 'Melody' }).click();
  await model(page).locator('[data-key="1"]').click();
  await pass(page, 1000);
  expect(await findCode(page).evaluate(() => fakeAudio.contexts)).toBe(0);
});

/** REQ-26, own choice */
test.describe('without a sound output, the displays are the same, and no message comes', () => {
  const obstacles = {
    'the browser has none': () => Object.assign(globalThis, { AudioContext: undefined }),
    'the browser refuses it': () => { fakeAudio.isBroken = true; },
  };
  for (const [name, prepare] of Object.entries(obstacles)) {
    test(name, async ({ page }) => {
      const errors: Error[] = [];
      page.on('pageerror', (error) => errors.push(error));
      await page.addInitScript(prepare);
      await openInAlarm(page, 5050);
      await expectDisplay(page, 'TU 6-30 10:01 05:AM Alarm');
      await click(page, 'A'); // It only ends the alarm.
      await expectDisplay(page, 'TU 6-30 10:01 05:AM Alarm');
      await click(page, 'CCC');
      await expectDisplay(page, 'AL 10:01 10:01:AM Alarm');
      const button = await holdButton(page, 'mouse', 'A');
      await pass(page, 1000);
      await expectDisplay(page, 'AL 10:01 10:01:AM Alarm');
      await button.release();
      await turnSound(page, 'off');
      await turnSound(page, 'on');
      await click(page, 'CCCCC'); // After an operation, to the time, and on to the stopwatch
      await expectDisplay(page, 'ST 00 0:00 00:Alarm');
      await click(page, 'A');
      await pass(page, 1000);
      await expectDisplay(page, /^ST \d\d 0:00 0[01]:Alarm$/);
      await expectNoMessage(page);
      expect(errors).toEqual([]);
    });
  }
});
