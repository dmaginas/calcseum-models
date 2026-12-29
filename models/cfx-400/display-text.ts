import type { Cfx400Display } from './display';

/**
 * The display in the notation of the shared cases, as `Keys.Read` of the C# tests. It is the label for screen readers and
 * what all tests compare: the text, and after a colon the signs that are lit, separated by spaces.
 *
 * - Calculator: the digits, the exponent after `|`, or `E` in an error; the signs `M`, `K`, the unit if it is not DEG, and
 *   the key position if it is not home: `27.6:K`, `1.|08`, `5.:M RAD F1`. In base-n the base: `0.:DEC Inv`.
 * - The name of a mode stands alone: `C1`.
 * - Time: `TU 6-30 10:58 50:PM Second`; while the year flashes, `TU 6-30 2026:PM Year`.
 * - Alarm: `AL 10:58 6:45:AM Hour`, the current time and the alarm time. Stopwatch: `ST 34 0:00 12:Split`.
 * - The marks and the light come last in every mode: `Alarm`, `Signal`, `Light`.
 */
export function writeDisplay(display: Cfx400Display): string {
  const [text, ...signs] = writeMode(display);
  const lit = [
    ...signs, display.isAlarmOn && 'Alarm', display.isSignalOn && 'Signal', display.isLit && 'Light',
  ].filter(Boolean);
  return text + (lit.length > 0 ? `:${lit.join(' ')}` : '');
}

type Signs = (string | false | undefined)[];

/** The text and the signs without the marks. */
function writeMode(display: Cfx400Display): [text: string, ...signs: Signs] {
  const { time, alarm, stopwatch, base, unit, position } = display;
  if (time) {
    return [[time.day, time.date, time.clock, time.seconds].filter(Boolean).join(' '), time.half, time.setting];
  }

  if (alarm) {
    return [`AL ${alarm.now} ${alarm.clock}`, alarm.half, alarm.setting];
  }

  if (stopwatch) {
    return [`ST ${stopwatch.hundredths} ${stopwatch.clock} ${stopwatch.seconds}`, stopwatch.isSplit && 'Split'];
  }

  if (display.modeName) {
    return [display.modeName];
  }

  return [
    display.isError ? 'E' : display.digits + (display.exponent && `|${display.exponent}`),
    display.hasMemory && !base && 'M',
    display.hasConstant && 'K',
    base ? base.toUpperCase() : unit !== 'Deg' && unit.toUpperCase(),
    position !== 'Home' && position,
  ];
}
