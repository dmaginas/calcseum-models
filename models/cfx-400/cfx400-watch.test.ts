import { describe, expect, test } from 'vitest';
import { silence, type Tone } from '../../shared/sound/tone';
import { type Cfx400KeptState, newKeptState, readKeptState, writeKeptState } from './cfx400-kept-state';
import { Cfx400Watch } from './cfx400-watch';
import { writeDisplay } from './display-text';
import type { Cfx400Key } from './key';
import { findKey, nameTone, pressKeys } from './shared-cases';

/**
 * The hold of B, the kept state, the rest of a tone, and the hidden page. The cases of `Cfx400WatchTests` of the C# tests
 * have the same sources; those of the hidden page are only here. The numbers of the requirements are those of
 * epic-casio-cfx400.
 */

const seconds = 1000;
const minutes = 60 * seconds;
const days = 24 * 60 * minutes;
const tuesday = Date.UTC(2026, 5, 30, 22, 58, 50);

/** Presses keys that are written as in the shared cases, `H` with the hold of B. */
function press(watch: Cfx400Watch, keys: string): void {
  for (const key of keys) {
    watch.press(key === 'H' ? 'B' : findKey(key));
    if (key === 'H') {
      watch.hold('B');
    }
  }
}

const read = (watch: Cfx400Watch): string => writeDisplay(watch.display);
const readSetting = (watch: Cfx400Watch) => watch.display.time!.setting;
const totalSeconds = (tone: Tone) => tone.reduce((sum, part) => sum + part.seconds!, 0);

/** REQ-10, own choice of the build: the hold counts only for a B with no key since, outside the setting. */
test('only a held B with no key since starts the setting', () => {
  const watch = new Cfx400Watch(tuesday);
  watch.hold('B');
  expect(readSetting(watch)).toBeUndefined();

  press(watch, 'B5');
  watch.hold('B');
  expect(readSetting(watch)).toBeUndefined();

  press(watch, 'B');
  watch.hold('A');
  expect(readSetting(watch)).toBeUndefined();

  watch.setComputerTime(tuesday + 2 * seconds);
  watch.hold('B');
  expect(readSetting(watch)).toBe('Second');

  // A second hold of the same press, and a B that ends the setting, start nothing.
  press(watch, 'A');
  watch.hold('B');
  expect(readSetting(watch)).toBe('Hour');
  press(watch, 'B');
  watch.hold('B');
  expect(readSetting(watch)).toBeUndefined();
});

/** REQ-10, own choice of the build: a B pressed in a calculator mode and held does nothing. */
test('the hold does nothing in the calculator', () => {
  const watch = pressKeys('5B');
  watch.hold('B');
  expect(read(watch)).toBe('0.');
});

/** REQ-10, decided 2026-12-28: the setting keeps the difference while the computer's time goes on. */
test('the setting keeps the difference', () => {
  const watch = new Cfx400Watch(Date.UTC(2026, 5, 30, 22, 50, 50));
  press(watch, 'HAA55B');
  expect(watch.kept.difference).toBe(5 * minutes);
  watch.setComputerTime(Date.UTC(2026, 5, 30, 23, 50, 50));
  expect(read(watch)).toBe('TU 6-30 11:55 50:PM');
});

describe('kept state', () => {
  /** REQ-17, decided 2026-12-28: the watch keeps the memory, the unit, the 12/24 choice, and the difference. */
  test('comes back', () => {
    const watch = new Cfx400Watch(tuesday);
    expect(watch.kept).toEqual(newKeptState);
    press(watch, 'HAA03BA' + 'C5L×A×' + '7+');

    const kept = watch.kept;
    expect(kept).toMatchObject({ difference: -55 * minutes, is24Hour: true, unit: 'Rad' });
    const text = writeKeptState(kept);
    expect(text).toBe(
      '{"difference":-3300000,"is24Hour":true,"unit":"Rad","memory":"5E0","alarm":0,"isAlarmOn":false,"isSignalOn":false}');
    expect(readKeptState(text)).toEqual(kept);

    const again = new Cfx400Watch(tuesday + 60 * minutes, readKeptState(text));
    expect(read(again)).toBe('TU 6-30 23:03 50');
    press(again, 'CL÷');
    expect(read(again)).toBe('5.:M RAD');
  });

  /** REQ-17: the memory keeps all 12 digits and its sign, beyond the 8 shown. */
  test.each(['0E0', '-123456789012E-110', '999999999999E88', '1E-99'])('the memory %s comes back', (memory) => {
    const text =
      `{"difference":0,"is24Hour":false,"unit":"Gra","memory":"${memory}","alarm":0,"isAlarmOn":false,"isSignalOn":false}`;
    expect(writeKeptState(readKeptState(text)!)).toBe(text);
  });

  /** REQ-18, decided 2026-12-28: a damaged state is no state; the watch starts as a new one. */
  test.each([
    '',
    'not JSON',
    'abc',
    '[]',
    'null',
    '5',
    '{"is24Hour": true, "unit": "Rad", "memory": "5E0"}',
    '{"difference": "0", "is24Hour": true, "unit": "Rad", "memory": "5E0"}',
    '{"difference": 1.5, "is24Hour": true, "unit": "Rad", "memory": "5E0"}',
    '{"difference": 3162240000001, "is24Hour": true, "unit": "Rad", "memory": "5E0"}',
    '{"difference": -3162240000001, "is24Hour": true, "unit": "Rad", "memory": "5E0"}',
    '{"difference": 0, "unit": "Rad", "memory": "5E0"}',
    '{"difference": 0, "is24Hour": true, "memory": "5E0"}',
    '{"difference": 0, "is24Hour": true, "unit": "Rad"}',
    '{"difference": 0, "is24Hour": 1, "unit": "Rad", "memory": "5E0"}',
    '{"difference": 0, "is24Hour": true, "unit": "rad", "memory": "5E0"}',
    '{"difference": 0, "is24Hour": true, "unit": "1", "memory": "5E0"}',
    '{"difference": 0, "is24Hour": true, "unit": "Rad", "memory": 5}',
    '{"difference": 0, "is24Hour": true, "unit": "Rad", "memory": "1234567890123E0"}',
    '{"difference": 0, "is24Hour": true, "unit": "Rad", "memory": "1E100"}',
    '{"difference": 0, "is24Hour": true, "unit": "Rad", "memory": "1E-100"}',
    '{"difference": 0, "is24Hour": true, "unit": "Rad", "memory": "5"}',
    '{"difference": 0, "is24Hour": true, "unit": "Rad", "memory": "E0"}',
    '{"difference": 0, "is24Hour": true, "unit": "Rad", "memory": "5E"}',
    '{"difference": 0, "is24Hour": true, "unit": "Rad", "memory": "5-E0"}',
    '{"difference": 0, "is24Hour": true, "unit": "Rad", "memory": " 5E0"}',
    '{"difference": 0, "is24Hour": true, "unit": "Rad", "memory": "5E99999999999"}',
    '{"difference": 0, "is24Hour": true, "unit": "Rad", "memory": "5E0", "alarm": -1}',
    '{"difference": 0, "is24Hour": true, "unit": "Rad", "memory": "5E0", "alarm": 1440}',
    '{"difference": 0, "is24Hour": true, "unit": "Rad", "memory": "5E0", "alarm": 7.5}',
    '{"difference": 0, "is24Hour": true, "unit": "Rad", "memory": "5E0", "alarm": "6:45"}',
    '{"difference": 0, "is24Hour": true, "unit": "Rad", "memory": "5E0", "alarm": null}',
    '{"difference": 0, "is24Hour": true, "unit": "Rad", "memory": "5E0", "isAlarmOn": 1}',
    '{"difference": 0, "is24Hour": true, "unit": "Rad", "memory": "5E0", "isAlarmOn": null}',
    '{"difference": 0, "is24Hour": true, "unit": "Rad", "memory": "5E0", "isSignalOn": "true"}',
    '{"difference": 0, "is24Hour": true, "unit": "Rad", "memory": "5E0"',
  ])('the damaged text %s is no state', (text) => {
    expect(readKeptState(text)).toBeUndefined();
    expect(new Cfx400Watch(tuesday, readKeptState(text)).display).toEqual(new Cfx400Watch(tuesday).display);
  });

  /** REQ-18, own choice of the build: a difference of exactly 36 600 days is not damaged. */
  test.each([1, -1])('the largest difference is no damage, %d', (sign) => {
    const text = `{"difference": ${sign * 36_600 * days}, "is24Hour": true, "unit": "Rad", "memory": "5E0"}`;
    expect(readKeptState(text)?.difference).toBe(sign * 36_600 * days);
  });

  /** REQ-17, own choice: the alarm time and both states come back, and the marks with them. */
  test('the alarm comes back', () => {
    const reopen = (watch: Cfx400Watch) => new Cfx400Watch(tuesday, readKeptState(writeKeptState(watch.kept)));
    const watch = new Cfx400Watch(tuesday);
    press(watch, 'CCCB7A30BL');
    expect(writeKeptState(watch.kept)).toBe(
      '{"difference":0,"is24Hour":false,"unit":"Deg","memory":"0E0","alarm":450,"isAlarmOn":true,"isSignalOn":false}');

    const again = reopen(watch);
    expect(again.kept).toEqual(watch.kept);
    press(again, 'CCC');
    expect(read(again)).toBe('AL 10:58 7:30:AM Alarm');
    press(again, 'L');
    const third = reopen(again);
    press(third, 'CCC');
    expect(read(third)).toBe('AL 10:58 7:30:AM Signal');
  });

  /** REQ-17, own choice: a state without the alarm keeps its values and gets the alarm of a new watch. */
  test('a state without the alarm is not damaged', () => {
    const kept = readKeptState('{"difference": 60000, "is24Hour": true, "unit": "Rad", "memory": "5E0"}');
    expect(kept).toMatchObject<Partial<Cfx400KeptState>>({
      difference: minutes, is24Hour: true, unit: 'Rad', alarmMinute: 0, isAlarmOn: false, isSignalOn: false,
    });
    const watch = new Cfx400Watch(tuesday, kept);
    press(watch, 'CL÷');
    expect(read(watch)).toBe('5.:M RAD');
  });

  /** REQ-14, REQ-17, decided 2026-12-29: the stopwatch is not kept, and a beep does not come back with the sound. */
  test('the stopwatch is not kept', () => {
    const watch = new Cfx400Watch(tuesday);
    press(watch, 'CCCCA');
    expect(watch.currentTone).toBe(silence);
    watch.setRunningTime(5 * seconds);
    expect(read(watch)).toBe('ST 00 0:00 05');
    expect(watch.kept).toEqual(newKeptState);
  });

  /** Own choice of the build: other values are ignored, so that a later story may add some. */
  test('other values are ignored', () => {
    const text = '{"stopwatch": "6:45", "difference": 60000, "is24Hour": true, "unit": "Deg", "memory": "25E-1"}';
    expect(readKeptState(text)?.difference).toBe(minutes);
  });
});

const alarmState: Cfx400KeptState = { ...newKeptState, is24Hour: true, alarmMinute: 6 * 60 + 45, isAlarmOn: true };

/**
 * REQ-19, own choice: for a listener who turns the sound on meanwhile, the rest of the alarm of 20 s, and of the
 * demonstration; a signal does not come back.
 */
test('the current tone is the rest of the alarm', () => {
  const start = Date.UTC(2026, 5, 30, 6, 44, 59);
  const tones: string[] = [];
  const watch = new Cfx400Watch(start, { ...alarmState, isSignalOn: true }, (tone) => tones.push(nameTone(tone)));
  expect(watch.currentTone).toBe(silence);
  watch.setComputerTime(start + 1 * seconds);
  expect(nameTone(watch.currentTone)).toBe('Alarm');

  watch.setComputerTime(start + 6.05 * seconds); // 0.075 s of a beep are left.
  const rest = watch.currentTone;
  expect(rest[0]).toMatchObject({ volume: 1, seconds: 0.075 });
  expect(rest[1]).toMatchObject({ volume: 0, seconds: 0.125 });
  expect(totalSeconds(rest)).toBeCloseTo(20 - 5.05, 6);

  watch.setComputerTime(start + 21 * seconds);
  expect(watch.currentTone).toBe(silence);

  press(watch, 'CCCA');
  watch.setComputerTime(start + 23 * seconds);
  expect(totalSeconds(watch.currentTone)).toBeCloseTo(18, 6);
  watch.release('A');
  expect(watch.currentTone).toBe(silence);

  const hour = Date.UTC(2026, 5, 30, 10, 0, 0);
  watch.setComputerTime(hour - 1 * seconds);
  tones.length = 0;
  watch.setComputerTime(hour);
  expect(tones).toEqual(['Signal']);
  expect(watch.currentTone).toBe(silence);
});

/** REQ-24, own choice, decided 2026-12-29: a hidden page counts as not shown, and no alarm or signal is made up. */
describe('hidden page', () => {
  const start = Date.UTC(2026, 5, 30, 6, 44, 58);

  function open(kept: Cfx400KeptState) {
    const tones: string[] = [];
    return { watch: new Cfx400Watch(start, kept, (tone) => tones.push(nameTone(tone))), tones };
  }

  test('an alarm that begins in an absence of 3 s does not sound, and the next key acts as usual', () => {
    const { watch, tones } = open(alarmState);
    watch.setComputerTime(start + 3 * seconds, false);
    watch.setComputerTime(start + 4 * seconds);
    expect(tones).toEqual([]);
    expect(watch.currentTone).toBe(silence);
    press(watch, 'C');
    expect(read(watch)).toBe('C1:Alarm');
  });

  test('the same time without an absence sounds the alarm, which the next key only ends', () => {
    const { watch, tones } = open(alarmState);
    watch.setComputerTime(start + 3 * seconds);
    expect(tones).toEqual(['Alarm']);
    press(watch, 'C');
    expect(read(watch)).toBe('TU 6-30 6:45 01:Alarm');
  });

  test('an hourly signal in an absence of 3 s does not sound', () => {
    const hour = Date.UTC(2026, 5, 30, 10, 0, 0);
    const { watch, tones } = open({ ...newKeptState, isSignalOn: true });
    watch.setComputerTime(hour - 1 * seconds);
    watch.setComputerTime(hour + 2 * seconds, false);
    expect(tones).toEqual([]);
  });

  test('an alarm that began before an absence runs on by its 20 s', () => {
    const { watch, tones } = open(alarmState);
    watch.setComputerTime(start + 2 * seconds);
    watch.setComputerTime(start + 12 * seconds, false);
    expect(totalSeconds(watch.currentTone)).toBeCloseTo(10, 6);
    watch.setComputerTime(start + 22 * seconds, false);
    expect(watch.currentTone).toBe(silence);
    expect(tones).toEqual(['Alarm', 'End']);
  });
});

/** REQ-14, own choice: setting the computer's clock back by 1 h does not change a stopwatch that runs for 60 s. */
test('the clock of the computer does not change the stopwatch', () => {
  const watch = new Cfx400Watch(tuesday);
  press(watch, 'CCCCA');
  watch.setRunningTime(30 * seconds);
  watch.setComputerTime(tuesday - 60 * minutes);
  watch.setRunningTime(60 * seconds);
  watch.setComputerTime(tuesday - 60 * minutes + 30 * seconds);
  expect(watch.display.stopwatch).toEqual({ hundredths: '00', clock: '0:01', seconds: '00', isSplit: false });
});

/** Own choice of the build: a typed 31 June counts as the 30th; the seconds that go over midnight end it. */
test('a typed date ends when the seconds go over midnight', () => {
  const watch = new Cfx400Watch(Date.UTC(2026, 5, 30, 23, 59, 40));
  press(watch, 'HCC'); // Second, date, month
  press(watch, 'A31');
  expect(read(watch)).toBe('TU 6-31 11:59 40:PM Date');
  press(watch, 'A0');
  expect(read(watch)).toBe('WE 7-1 12:00 00:AM Second');
});

/** Own choice of the web version: the page lets go all keys when it is hidden or loses the keyboard. */
test('a key that goes up without its press does nothing', () => {
  const watch = new Cfx400Watch(tuesday);
  const before = watch.display;
  for (const key of ['A', 'B', 'L', 'Digit5'] satisfies Cfx400Key[]) {
    watch.release(key);
  }

  expect(watch.display).toEqual(before);
});
