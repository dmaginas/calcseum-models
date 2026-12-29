import { describe, expect, test } from 'vitest';
import sharedCases from './cases/cfx-400.json' with { type: 'json' };
import { Cfx400Calculator } from './cfx400-calculator';
import { Cfx400Watch } from './cfx400-watch';
import type { Cfx400Display } from './display';
import { writeDisplay } from './display-text';
import { type Cfx400Key, cfx400Keys } from './key';
import { checkDisplays, createCalculator, nameTone, pressKeys } from './shared-cases';

/**
 * The shared cases, and the cases of `Cfx400CalculatorTests` of the C# tests with the same sources. The numbers of the
 * requirements are those of epic-casio-cfx400.
 */

const calculatorKeys = cfx400Keys.filter((key) => !['B', 'C', 'L', 'A'].includes(key));

/** The display of a new calculator: `0.`, DEG, the indicator at home, no sign. */
const cleared: Cfx400Display = {
  digits: '0.', exponent: '', isError: false, hasMemory: false, hasConstant: false, unit: 'Deg', position: 'Home',
  modeName: '', isAlarmOn: false, isSignalOn: false, isLit: false,
};

/** REQ-25 */
describe('shared cases', () => {
  test.each(sharedCases.map((row) => [`${row.group}, ${row.source}: ${row.steps}`, row] as const))('%s', (_, row) =>
    checkDisplays(row));

  /** INV-2. Notices when cases are lost; new ones may be added. */
  test('are complete and name their source', () => {
    expect(sharedCases.length).toBeGreaterThanOrEqual(500);
    for (const { group, source } of sharedCases) {
      expect(source).toMatch(/^(manual [AB] p\. \d+|own choice)$/);
      expect(group.trim()).not.toBe('');
    }

    expect(new Set(sharedCases.map((row) => row.steps)).size).toBe(sharedCases.length);
  });

  /** Invented broken cases: a wrong display, an unknown key, no display, and a wrong tone. */
  test.each([
    ['4−6=[-3.]', 'shows -2.'],
    ['4X6=[-2.]', 'unknown key'],
    ['4−6=[-2.]X', 'unknown key'],
    ['4−6=', 'no display'],
    ['{2026-06-30 10:00:00}CCCA<Signal>', 'sounds <Alarm>'],
    ['{2026-06-30 10:00:00}CCCA<>', 'sounds <Alarm>'],
    ['{2026-06-30 10:00:00}CCCCA(1.5)[ST 00 0:00 01]', 'shows ST 50 0:00 01'],
    ['{2026-06-30 10:00:00}L[TU 6-30 10:00 00:AM]', 'shows TU 6-30 10:00 00:AM Light'],
    ['{2026-06-30 10:00:00}CCCCA(1[ST 00 0:00 01]', 'unknown key'],
  ])('the broken case %s fails and is named', (steps, problem) => {
    const check = () => checkDisplays({ group: 'Group', source: 'source', steps });
    expect(check).toThrow(`Group, source: ${steps}`);
    expect(check).toThrow(problem);
  });
});

/** REQ-01, manual A p. 7: `0.`, DEG, the indicator at home, no sign. */
test('starts with zero in DEG', () => {
  expect(new Cfx400Calculator().display).toEqual(cleared);
});

/** REQ-05. Decided 2026-12-28: `E` at the left and `0.` at the right. */
test('an error shows zero beside the sign', () => {
  expect(pressKeys('70A8').display).toMatchObject({ isError: true, digits: '0.', exponent: '' });
});

/** Presses each key but C, alone and after L and A, and expects that nothing changes. */
function expectOnlyCWorks(watch: Cfx400Watch): void {
  const error = watch.display;
  for (const key of cfx400Keys.filter((key) => key !== 'C')) {
    for (const prefix of [undefined, 'L', 'A'] as const) {
      if (prefix) {
        watch.press(prefix);
      }

      watch.press(key);
      expect(watch.display, `${prefix ?? ''} ${key}`).toEqual(error);
    }
  }
}

/** REQ-05. Decided 2026-12-28: every key and button but C does nothing; C keeps the memory. */
test('only C ends an error', () => {
  const watch = pressKeys('5L×A×1÷0=');
  expect(watch.display.isError).toBe(true);
  expectOnlyCWorks(watch);
  watch.press('C');
  expect(writeDisplay(watch.display)).toBe('0.:M RAD');
  watch.press('L');
  watch.press('Divide');
  expect(writeDisplay(watch.display)).toBe('5.:M RAD');
});

/** REQ-03, manual A p. 8: each key has a function in F1 and in F2, and then the indicator is at home. */
test('each key brings the indicator home', () => {
  expect(calculatorKeys).toHaveLength(16);
  for (const key of calculatorKeys) {
    for (const button of ['L', 'A'] as const) {
      const watch = pressKeys('2');
      watch.press(button);
      expect(watch.display.position).toBe(button === 'L' ? 'F1' : 'F2');
      watch.press(key);
      expect(watch.display.position, `${button} ${key}`).toBe('Home');
    }
  }
});

/**
 * REQ-07, manual A p. 3: from the time, C shows `C1` and then the display of a new calculator. REQ-17, decided 2026-12-28:
 * a new watch opens in the time mode.
 */
test('the watch starts in the time mode, and C opens the scientific mode', () => {
  const watch = new Cfx400Watch(Date.UTC(2026, 5, 30, 22, 58, 50));
  expect(watch.display).toEqual({
    ...cleared, digits: '', time: { day: 'TU', date: '6-30', clock: '10:58', seconds: '50', half: 'PM' },
  });
  watch.press('C');
  expect(watch.display).toEqual({ ...cleared, modeName: 'C1' });
  watch.endModeName();
  expect(watch.display).toEqual(cleared);
});

/**
 * REQ-06, decided 2026-12-28: `C2` and `C1` stay until the page ends them after 1 s. REQ-07: C on a cleared base-n display
 * goes to the alarm mode, there to the stopwatch, and there to the time.
 */
test('the name of the mode ends when the page says', () => {
  const watch = pressKeys('5L×CCCC'); // After an operation, C goes to the time first.
  expect(watch.display).toEqual({ ...cleared, base: 'Dec', modeName: 'C2' });
  watch.endModeName();
  expect(writeDisplay(watch.display)).toBe('0.:DEC');
  watch.endModeName();
  expect(writeDisplay(watch.display)).toBe('0.:DEC');
  for (const expected of ['AL 12:00 12:00:AM', 'ST 00 0:00 00', 'TU 6-30 12:00 00:PM', 'C1']) {
    watch.press('C');
    expect(writeDisplay(watch.display)).toBe(expected);
  }

  watch.endModeName();
  expect(writeDisplay(watch.display)).toBe('0.:M');
});

/** REQ-06, decided 2026-12-28: in base-n, every key and button but C does nothing in an error; C keeps the base. */
test('only C ends an error in base-n', () => {
  const watch = pressKeys('CA÷5÷0=');
  expect(writeDisplay(watch.display)).toBe('E:HEX');
  expectOnlyCWorks(watch);
  watch.press('C');
  expect(writeDisplay(watch.display)).toBe('0.:HEX');
});

/**
 * REQ-06, manual A p. 11 to p. 13: each key in INV brings the indicator home, except those that do nothing, which leave it
 * in INV (own choice). L does nothing (decided 2026-12-28).
 */
test('each key in INV brings the indicator home or does nothing', () => {
  for (const key of calculatorKeys) {
    const watch = pressKeys('CA÷2A');
    const before = watch.display;
    watch.press(key);
    expect(watch.display.position, key).toBe(key === 'Point' ? 'Inv' : 'Home');
    if (key === 'Point') {
      expect(watch.display).toEqual(before);
    }
  }

  const watch = pressKeys('CA');
  watch.press('L');
  expect(writeDisplay(watch.display)).toBe('0.:DEC Inv');
});

/**
 * Source: manual A p. 17, the accuracy of ±1 in the 8th digit. The functions are exact mathematics, so they agree with
 * binary floating point within the 8 digits shown; the expected values are recomputed with Math.
 */
test.each<[keys: string, from: number, to: number, expected: (x: number) => number]>([
  ['L1', -1439, 1439, (x) => Math.sin(x * Math.PI / 180)],
  ['L2', -1439, 1439, (x) => Math.cos(x * Math.PI / 180)],
  ['L3', -80, 80, (x) => Math.tan(x * Math.PI / 180)],
  ['A1', -1, 1, (x) => Math.asin(x) * 180 / Math.PI],
  ['A2', -1, 1, (x) => Math.acos(x) * 180 / Math.PI],
  ['A3', -1000, 1000, (x) => Math.atan(x) * 180 / Math.PI],
  ['L4', 0.001, 1000, Math.log10],
  ['L5', 0.001, 1000, Math.log],
  ['A4', -50, 50, (x) => 10 ** x],
  ['A5', -100, 100, Math.exp],
  ['L9', 0, 1000, Math.sqrt],
  ['L8', 0.5, 1000, (x) => 1 / x],
])('the function %s from %d to %d agrees with floating point', (keys, from, to, expected) => {
  for (let i = 0; i <= 200; i++) {
    const x = Math.round((from + (to - from) * i / 200) * 1000) / 1000;
    const steps = Math.abs(x) + (x < 0 ? 'L7' : '');
    const { digits, exponent } = pressKeys(steps + keys).display;
    const shown = Number(digits + (exponent && `E${exponent}`));
    const value = expected(x);

    // The display cuts after 8 digits; the zero before the point is one of them.
    const tolerance = 2e-7 * (Math.abs(value) < 0.01 ? Math.abs(value) : Math.max(Math.abs(value), 1));
    expect(Math.abs(shown - value), `${steps}${keys} shows ${shown}, expected about ${value}`)
      .toBeLessThanOrEqual(Math.max(tolerance, 1e-12));
  }
});

/** INV-3: the engine has no state beyond each watch, so two watches side by side do not touch each other. */
test('two watches side by side have nothing in common', () => {
  const tones: string[] = [];
  const first = createCalculator((tone) => tones.push(`first ${nameTone(tone)}`));
  const second = createCalculator((tone) => tones.push(`second ${nameTone(tone)}`));
  const press = (watch: Cfx400Watch, ...keys: Cfx400Key[]) => keys.forEach((key) => watch.press(key));

  press(first, 'Digit5', 'L', 'Multiply', 'A', 'Multiply', 'Add', 'Digit3');
  expect(writeDisplay(second.display)).toBe('0.');
  press(second, 'Digit7', 'Multiply', 'Digit2', 'Equals');
  expect(writeDisplay(second.display)).toBe('14.');
  press(first, 'Equals');
  expect(writeDisplay(first.display)).toBe('8.:M RAD');
  expect(second.kept).toEqual(createCalculator().kept);

  press(first, 'C', 'C', 'C', 'C', 'C', 'A'); // Cleared, the time, C1, C2, the alarm, and the demonstration
  expect(writeDisplay(first.display)).toBe('AL 12:00 12:00:AM');
  expect(writeDisplay(second.display)).toBe('14.');
  expect(tones).toEqual(['first Alarm']);
});
