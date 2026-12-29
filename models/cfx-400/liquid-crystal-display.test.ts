import { describe, expect, it } from 'vitest';
import type { AlarmDisplay, Cfx400Display, StopwatchDisplay, TimeDisplay, TimePart } from './display';
import type { Box } from './drawing';
import { displayColors, findLitParts, type LitPart } from './liquid-crystal-display';
import { findBox, isNear } from './test-edges';

/**
 * REQ-20: the LCD lights its segments only at the places of cfx400-look.md, Display. The cases are those of
 * DisplayLookTests.cs of Calcseum. The letters are the usual names of the segments: a at the top, b and c on the right, d at
 * the bottom, e and f on the left, g in the middle.
 */
const row = (centers: readonly number[], y: number, width: number, height: number): Box[] =>
  centers.map((center) => ({ x: center - width / 2, y, width, height }));
const box = (x: number, y: number, width: number, height: number): Box => ({ x, y, width, height });

const calculatorCenters = Array.from({ length: 8 }, (_, i) => 107 + 21.4 * i);
const calculatorBoxes = row(calculatorCenters, 101, 15, 33); // M p. 7
const timeBoxes = row([84, 115.5, 159.5, 190.5, 236.5, 264], 106.5, 16, 37.5); // W
const dateBoxes = row([198, 214.5, 240, 258.5], 70.5, 14, 23); // W; the exponent at the date: own choice
const dayBoxes = [box(80, 70.5, 17, 23), box(110, 70.5, 17, 23)];

const calculator = (digits: string, more: Partial<Cfx400Display> = {}): Cfx400Display => ({
  digits, exponent: '', isError: false, hasMemory: false, hasConstant: false, unit: 'Deg', position: 'Home', modeName: '',
  isAlarmOn: false, isSignalOn: false, isLit: false, ...more,
});
const time = (day: string, date: string, clock: string, seconds: string, half: string, setting?: TimePart) =>
  calculator('', { time: { day, date, clock, seconds, half, setting } satisfies TimeDisplay });
const alarm = (now: string, clock: string, half: string, setting?: TimePart) =>
  calculator('', { alarm: { now, clock, half, setting } satisfies AlarmDisplay });
const stopwatch = (hundredths: string, clock: string, seconds: string, isSplit: boolean) =>
  calculator('', { stopwatch: { hundredths, clock, seconds, isSplit } satisfies StopwatchDisplay });

const at = (parts: readonly LitPart[], place: string) => parts.filter((part) => part.place === place);

/** The names of the lit segments in a place of seven, after a check that each is at its side of the box. */
function readSegments(parts: readonly LitPart[], place: string, { x, y, width, height }: Box, stroke: number): string {
  return at(parts, place).map((part) => {
    const [middle, half] = [y + height / 2, height / 2];
    const expected = {
      a: box(x, y, width, stroke), d: box(x, y + height - stroke, width, stroke), g: box(x, middle - stroke / 2, width, stroke),
      b: box(x + width - stroke, y, stroke, half), c: box(x + width - stroke, middle, stroke, half),
      e: box(x, middle, stroke, half), f: box(x, y, stroke, half),
    }[part.segment!]!;
    expect(isNear(findBox([part]), expected, stroke / 2 + 0.6), `${place} ${part.segment}`).toBe(true);
    return part.segment;
  }).sort().join('');
}

const readRow = (parts: readonly LitPart[], name: string, boxes: readonly Box[], stroke: number) =>
  boxes.map((box, i) => readSegments(parts, `${name}-${i}`, box, stroke));

function expectBox(parts: readonly LitPart[], place: string, expected: Box, tolerance = 1): void {
  const actual = findBox(at(parts, place));
  expect(isNear(actual, expected, tolerance), `${place}: ${JSON.stringify(actual)}`).toBe(true);
}

/** A word of the indicator row around its centre, 6 high. */
function expectWord(parts: readonly LitPart[], place: string, centerX: number): void {
  const { x, y, width, height } = findBox(at(parts, place));
  expect(Math.abs(x + width / 2 - centerX)).toBeLessThanOrEqual(1);
  expect(Math.abs(y + height / 2 - 50)).toBeLessThanOrEqual(1);
  expect(Math.abs(height - 6)).toBeLessThanOrEqual(1);
}

const all = 'abcdefg';

/** The hex digits A b C d E F: cfx400-behaviour.md, Base-n. */
it.each(Object.entries({
  0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abcf', 8: all, 9: 'abcdfg',
  A: 'abcefg', b: 'cdefg', C: 'adef', d: 'bcdeg', E: 'adefg', F: 'aefg',
}))('the digit %s lights its segments in each place', (digit, expected) => {
  for (let count = 1; count <= 8; count++) {
    const parts = findLitParts(calculator(`${digit.repeat(count)}.`));
    expect(readRow(parts, 'digit', calculatorBoxes, 3.5)).toEqual(calculatorBoxes.map((_, i) => (i >= 8 - count ? expected : '')));
    expect(parts.filter(({ place }) => place.startsWith('point')).map(({ place }) => place)).toEqual(['point-7']);
  }
});

it('sets the point after its digit', () => {
  const parts = findLitParts(calculator('1.2345678'));
  expectBox(parts, 'point-0', box(calculatorCenters[0]! + 9.5, 131, 3, 3), 0.01);
  expect(at(parts, 'point-7')).toEqual([]);
});

/** cfx400-behaviour.md, own choice: small marks after the degrees and the minutes, at the top. */
it('shows degrees, minutes, and seconds', () => {
  const parts = findLitParts(calculator('27°17′17'));
  expect(readRow(parts, 'digit', calculatorBoxes, 3.5)).toEqual(['', '', 'abdeg', 'abcf', 'bc', 'abcf', 'bc', 'abcf']);
  expect(findBox(at(parts, 'degree-3')).y).toBeCloseTo(100.9, 1);
  expect(at(parts, 'minute-5')).toHaveLength(1);
});

/** M p. 7: the minus at x 72 to 79, y 117; the E of an error at the left of the lower row (own choice). */
it('has the minus and the error at the left', () => {
  let parts = findLitParts(calculator('-5.'));
  expectBox(parts, 'minus', box(72, 115.25, 7, 3.5));
  expect(readSegments(parts, 'digit-7', calculatorBoxes[7]!, 3.5)).toBe('acdfg');

  parts = findLitParts(calculator('0.', { isError: true }));
  expect(readSegments(parts, 'error', box(68, 101, 12, 33), 2.6)).toBe('adefg');
  expect(readSegments(parts, 'digit-7', calculatorBoxes[7]!, 3.5)).toBe('abcdef');
  expect(at(parts, 'minus')).toEqual([]);
});

/**
 * M p. 7: the exponent with its minus, M and K one above the other at the left, the key function indicator with the word KEY
 * below it, and the angle unit in the indicator row (cfx400-look.md, Display).
 */
it('has the signs at their places', () => {
  const parts = findLitParts(calculator('1.', { exponent: '-99', hasMemory: true, hasConstant: true, position: 'F1' }));
  expectBox(parts, 'dash', box(226, 80.7, 7, 2.6));
  expect(readRow(parts, 'date', dateBoxes, 2.6)).toEqual(['', '', 'abcdfg', 'abcdfg']);
  expectBox(parts, 'memory', box(75, 69, 5, 7), 0.01);
  expectBox(parts, 'constant', box(75, 82, 5, 6), 0.01);
  expectBox(parts, 'key-box', box(154, 68, 29, 15));
  const word = findBox(at(parts, 'key-word'));
  expect(Math.abs(word.x + word.width / 2 - 168.5)).toBeLessThanOrEqual(1);
  expect(Math.abs(word.y + word.height / 2 - 88.5)).toBeLessThanOrEqual(1);
  expectWord(parts, 'unit', 127);
});

/** M p. 7, p. 8, p. 11: one quarter of the indicator is lit. */
it.each([['Home', 154, 75.5], ['F1', 154, 68], ['F2', 168.5, 68], ['Inv', 168.5, 75.5]] as const)(
  'lights the quarter of %s', (position, x, y) => {
    const parts = findLitParts(calculator('0.', { position }));
    expect(at(parts, 'key-quarter')).toHaveLength(1);
    expectBox(parts, 'key-quarter', box(x + 1.4, y + 1.4, 11.7, 4.7), 0.01);
  });

/** Decided 2026-12-28: in base-n, the base in the place of the unit, in the same size; no unit, no exponent, no M. */
it.each(['Dec', 'Bin', 'Oct', 'Hex'] as const)('%s stands in the place of the unit', (base) => {
  const parts = findLitParts(calculator('1F.', { hasMemory: true, position: 'Inv', base }));
  expectWord(parts, 'unit', 127);
  const degrees = findBox(at(findLitParts(calculator('1F.')), 'unit'));
  expect(Math.abs(findBox(at(parts, 'unit')).height - degrees.height)).toBeLessThanOrEqual(0.5);
  expect(at(parts, 'memory')).toEqual([]);
});

/** cfx400-look.md, Display, after W. */
it('lights the places of the time', () => {
  let parts = findLitParts(time('SU', '88-88', '88:88', '88', 'PM'));
  expect(readRow(parts, 'time', timeBoxes, 4.5)).toEqual(Array(6).fill(all));
  expect(readRow(parts, 'date', dateBoxes, 2.6)).toEqual(Array(4).fill(all));
  expect(at(parts, 'dash')).toHaveLength(1);
  expectBox(parts, 'colon', box(135.25, 114.25, 3.5, 20.5), 0.01);
  expectWord(parts, 'half', 96);

  parts = findLitParts(time('SU', '1-11', '11:11', '11', ''));
  expect(readRow(parts, 'time', timeBoxes, 4.5)).toEqual(Array(6).fill('bc'));
  expect(readRow(parts, 'date', dateBoxes, 2.6)).toEqual(['', 'bc', 'bc', 'bc']);
  expect(at(parts, 'half')).toEqual([]); // No PM in 24 hours
});

/** REQ-11; cfx400-look.md, Display, after M p. 5. */
it('lights the places of the alarm', () => {
  let parts = findLitParts(alarm('88:88', '88:88', 'AM'));
  expect(readRow(parts, 'date', dateBoxes, 2.6)).toEqual(Array(4).fill(all));
  expect(readRow(parts, 'time', timeBoxes, 4.5)).toEqual([all, all, all, all, '', '']);
  expect(at(parts, 'dash')).toEqual([]);
  expectBox(parts, 'small-colon', box(228.2, 75.7, 2.6, 12.6), 0.01);
  expect(at(parts, 'colon')).toHaveLength(2);
  expect(at(parts, 'day-1').map(({ segment }) => segment).join('')).toBe('def'); // L
  expectWord(parts, 'half', 96);

  parts = findLitParts(alarm('8:11', '8:11', ''));
  expect(at(parts, 'date-0')).toEqual([]);
  expect(at(parts, 'time-0')).toEqual([]);
  expect(at(parts, 'half')).toEqual([]);
});

/** REQ-14; cfx400-look.md, Display, after M p. 6. */
it('lights the places of the stopwatch', () => {
  let parts = findLitParts(stopwatch('88', '88:88', '88', true));
  expect(readRow(parts, 'date', dateBoxes, 2.6)).toEqual(['', '', all, all]);
  expect(readRow(parts, 'time', timeBoxes, 4.5)).toEqual(Array(6).fill(all));
  expect(at(parts, 'dash')).toEqual([]);
  expect(at(parts, 'colon')).toHaveLength(2);
  expect(at(parts, 'day-0').map(({ segment }) => segment).join('')).toBe('acdfgh'); // S
  expectWord(parts, 'split', 203);

  parts = findLitParts(stopwatch('01', '0:00', '00', false));
  expect(readRow(parts, 'date', dateBoxes, 2.6)).toEqual(['', '', 'abcdef', 'bc']);
  expect(at(parts, 'time-0')).toEqual([]);
  expect(at(parts, 'split')).toEqual([]);
});

/** Decided 2026-12-28: only the flashing position is dark; while the year flashes, the seconds are dark too. */
describe('setting', () => {
  const placesOf = (display: Cfx400Display, hides: boolean) => new Set(findLitParts(display, hides).map(({ place }) => place));
  it.each([
    ['Second', '10:58', '50', ['time-4', 'time-5']], ['Hour', '10:58', '50', ['time-0', 'time-1']],
    ['Minute', '10:58', '50', ['time-2', 'time-3']], ['Year', '2026', '', ['time-0', 'time-1', 'time-2', 'time-3']],
    ['Month', '10:58', '50', ['date-0', 'date-1']], ['Date', '10:58', '50', ['date-2', 'date-3']],
  ] as const)('hides the %s of the time', (setting, clock, seconds, expected) => {
    const display = time('TU', '12-30', clock, seconds, 'PM', setting);
    const [shown, hidden] = [placesOf(display, false), placesOf(display, true)];
    expect([...shown].filter((place) => !hidden.has(place)).sort()).toEqual(expected);
    expect(shown.has('colon')).toBe(setting !== 'Year');
  });

  it.each([['Hour', ['time-0', 'time-1']], ['Minute', ['time-2', 'time-3']]] as const)('hides the %s of the alarm', (setting, expected) => {
    const display = alarm('10:58', '10:45', 'AM', setting);
    const hidden = placesOf(display, true);
    expect([...placesOf(display, false)].filter((place) => !hidden.has(place)).sort()).toEqual(expected);
  });

  it('hides nothing outside the setting', () => {
    const display = time('TU', '6-30', '10:58', '50', 'PM');
    expect(findLitParts(display, true)).toEqual(findLitParts(display, false));
  });
});

/** REQ-16, own choice: the light turns the pane and the indicator row yellow, and the segments stay as they are. */
it('keeps its segments in the light', () => {
  const display = time('SU', '6-30', '10:58', '50', 'PM');
  expect(findLitParts({ ...display, isLit: true })).toEqual(findLitParts(display));
  expect(displayColors).toEqual({
    segment: '#3A3B33', dark: { pane: '#DADBC8', indicatorRow: '#CFCDB4' }, lit: { pane: '#F5DC82', indicatorRow: '#EACB68' },
  });
});

const displays: Record<string, Cfx400Display> = {
  time: time('WE', '12-28', '18:88', '88', 'PM'),
  scientific: calculator('-8.8888888', { exponent: '-88', hasMemory: true, hasConstant: true, unit: 'Gra', position: 'F2' }),
  'base-n': calculator('88888888.', { hasMemory: true, hasConstant: true, position: 'Inv', base: 'Hex' }),
  error: calculator('0.', { isError: true }),
  C1: calculator('0.', { modeName: 'C1' }),
  alarm: alarm('18:88', '18:88', 'AM'),
  stopwatch: stopwatch('88', '18:88', '88', true),
};

describe.each(Object.entries(displays))('in the display %s', (_, display) => {
  /** REQ-11, REQ-12: the bell, then the five bars, together x 232 to 260 around y 50 (after M p. 5, p. 7). */
  it('the marks stand at their places', () => {
    let parts = findLitParts(display);
    expect([...at(parts, 'signal'), ...at(parts, 'alarm')]).toEqual([]);
    parts = findLitParts({ ...display, isSignalOn: true });
    expectBox(parts, 'signal', box(232, 45.5, 8, 9));
    expect(at(parts, 'alarm')).toEqual([]);
    parts = findLitParts({ ...display, isAlarmOn: true });
    expectBox(parts, 'alarm', box(242.5, 45.5, 17.5, 9));
    expect(at(parts, 'alarm')).toHaveLength(5);
    expect(at(parts, 'signal')).toEqual([]);
  });

  /** cfx400-look.md, Display: segments are lit only at the places of the look document. */
  it('nothing is lit beside the places', () => {
    const places = [
      ...dayBoxes, ...dateBoxes, ...timeBoxes, ...calculatorBoxes,
      box(226, 80, 7, 4), box(228.2, 75.7, 2.6, 2.6), box(228.2, 85.7, 2.6, 2.6), // Dash, colon of the current time
      box(232, 45.5, 8, 9), box(242.5, 45.5, 17.5, 9), // Bell and bars
      box(135.25, 114.25, 3.5, 3.5), box(135.25, 131.25, 3.5, 3.5), // Colon
      box(86, 47, 20, 6), box(112, 47, 30, 6), box(190, 47, 26, 6), // PM, AM; unit or base; SPLIT
      box(75, 69, 5, 7), box(75, 82, 5, 6), box(154, 68, 29, 15), box(154, 86, 29, 5), // M, K, KEY
      box(72, 115, 7, 4), box(68, 101, 12, 33), // Minus, E
      ...calculatorCenters.map((center) => box(center + 9.5, 131, 3, 3)), // Points
    ];
    for (const part of findLitParts({ ...display, isAlarmOn: true, isSignalOn: true })) {
      const actual = findBox([part]);
      const isInside = places.some(({ x, y, width, height }) =>
        actual.x >= x - 0.6 && actual.y >= y - 0.6 &&
        actual.x + actual.width <= x + width + 0.6 && actual.y + actual.height <= y + height + 0.6);
      expect(isInside, `${part.place} ${part.segment}: ${JSON.stringify(actual)}`).toBe(true);
    }
  });
});

/** Decided 2026-12-28: while the name of the mode is shown, only the name, the indicator, and the marks. */
it('shows only the name of the mode and the indicator', () => {
  const places = new Set(findLitParts(displays.C1!).map(({ place }) => place));
  expect([...places].sort()).toEqual(['day-0', 'day-1', 'key-box', 'key-quarter', 'key-word']);
});

/**
 * Own choice: the days and the names of the modes have 14 segments, so that each of them reads differently, and stay in
 * their fields (x 80 to 97 and 110 to 127).
 */
it('shows each day and each mode name differently, in its fields', () => {
  const names = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'C1', 'C2', 'AL', 'ST'];
  const images = names.map((name) => {
    const display = name === 'AL' ? alarm('1:11', '1:11', '') : name === 'ST' ? stopwatch('11', '1:11', '11', false)
      : name.startsWith('C') ? calculator('', { modeName: name }) : time(name, '1-1', '1:11', '11', '');
    const parts = findLitParts(display).filter(({ place }) => place.startsWith('day'));
    for (const part of parts) {
      const [field, actual] = [dayBoxes[Number(part.place.slice('day-'.length))]!, findBox([part])];
      const isInside = actual.x >= field.x - 0.5 && actual.y >= field.y - 0.5 &&
        actual.x + actual.width <= field.x + field.width + 0.5 && actual.y + actual.height <= field.y + field.height + 0.5;
      expect(isInside, `${name}, ${part.place} ${part.segment}: ${JSON.stringify(actual)}`).toBe(true);
    }
    return parts.map(({ place, segment }) => place + segment).join();
  });
  expect(new Set(images).size).toBe(names.length);
  expect(readSegments(findLitParts(displays.C1!), 'day-0', dayBoxes[0]!, 2.2)).toBe('adef');
});
