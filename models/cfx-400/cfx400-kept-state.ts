import { ArithmeticError } from './arithmetic-error';
import { Cfx400Number, countDigits, innerDigits } from './cfx400-number';
import type { AngleUnit } from './display';

/**
 * What the watch keeps after the page is closed (decided 2026-12-28): the memory, the angle unit, the 12/24 choice, the
 * difference to the computer's time, and the alarm with the states of alarm and signal. A calculation in progress is not
 * kept.
 */
export interface Cfx400KeptState {
  /** The shown time minus the computer's time, in whole milliseconds. */
  readonly difference: number;
  readonly is24Hour: boolean;
  readonly unit: AngleUnit;
  readonly memory: Cfx400Number;

  /** The alarm time in minutes of the day. */
  readonly alarmMinute: number;
  readonly isAlarmOn: boolean;

  /** The hourly signal is on. */
  readonly isSignalOn: boolean;
}

/**
 * A difference beyond it is damaged (own choice of the build): the years 1980 to 2079 lie within 100 years of any computer
 * time until 2079.
 */
const maxDifference = 36_600 * 24 * 60 * 60 * 1000;

const minutesPerDay = 24 * 60;
const units: readonly unknown[] = ['Deg', 'Rad', 'Gra'] satisfies AngleUnit[];

/**
 * A new watch (decided 2026-12-28 and 2026-12-29): 12 hours, no difference, DEG, an empty memory, and the alarm at 0:00,
 * with alarm and signal off.
 */
export const newKeptState: Cfx400KeptState = {
  difference: 0,
  is24Hour: false,
  unit: 'Deg',
  memory: Cfx400Number.zero,
  alarmMinute: 0,
  isAlarmOn: false,
  isSignalOn: false,
};

/**
 * JSON with the names of the desktop app, but with the difference in milliseconds:
 * `{"difference":300000,"is24Hour":true,"unit":"Rad","memory":"5E0","alarm":450,"isAlarmOn":true,"isSignalOn":false}`.
 */
export function writeKeptState(state: Cfx400KeptState): string {
  const { difference, is24Hour, unit, memory, alarmMinute, isAlarmOn, isSignalOn } = state;
  return JSON.stringify({
    difference, is24Hour, unit, memory: memory.toString(), alarm: alarmMinute, isAlarmOn, isSignalOn,
  });
}

/**
 * The state of `writeKeptState`, or undefined when the text is damaged: not JSON, a value missing or of the wrong kind, an
 * unknown unit, a memory with more than 12 digits or beyond the range, a difference over 36 600 days, or an alarm outside
 * the day. The three values of the alarm may be missing, as on the desktop: they are those of a new watch. Other values are
 * ignored.
 */
export function readKeptState(text: string): Cfx400KeptState | undefined {
  let root: unknown;
  try {
    root = JSON.parse(text);
  } catch {
    return undefined;
  }

  if (typeof root !== 'object' || root === null) {
    return undefined;
  }

  // A value that JSON has is never undefined, so undefined means missing.
  const {
    difference, is24Hour, unit, memory: memoryText, alarm = 0, isAlarmOn = false, isSignalOn = false,
  } = root as Record<string, unknown>;
  const memory = typeof memoryText === 'string' ? readNumber(memoryText) : undefined;
  if (
    !isWholeNumber(difference, -maxDifference, maxDifference)
    || typeof is24Hour !== 'boolean'
    || !isUnit(unit)
    || !memory
    || !isWholeNumber(alarm, 0, minutesPerDay - 1)
    || typeof isAlarmOn !== 'boolean'
    || typeof isSignalOn !== 'boolean'
  ) {
    return undefined;
  }

  return { difference, is24Hour, unit, memory, alarmMinute: alarm, isAlarmOn, isSignalOn };
}

const isWholeNumber = (value: unknown, from: number, to: number): value is number =>
  Number.isInteger(value) && (value as number) >= from && (value as number) <= to;

const isUnit = (value: unknown): value is AngleUnit => units.includes(value);

/** The number as `Cfx400Number.toString` writes it: `-125E-2`. */
function readNumber(text: string): Cfx400Number | undefined {
  const [, digits, power] = /^(-?\d+)E([+-]?\d+)$/.exec(text) ?? [];
  let mantissa = BigInt(digits ?? 0);
  let exponent = Number(power);
  if (digits === undefined || Math.abs(exponent) > 1000) {
    return undefined;
  }

  if (mantissa === 0n) {
    return Cfx400Number.zero;
  }

  while (mantissa % 10n === 0n) {
    mantissa /= 10n;
    exponent++;
  }

  if (countDigits(mantissa) > innerDigits) {
    return undefined;
  }

  try {
    const number = Cfx400Number.create(mantissa, exponent);
    return number.isZero ? undefined : number; // Below 10^-99, which no memory can hold.
  } catch (error) {
    if (error instanceof ArithmeticError) {
      return undefined;
    }

    throw error;
  }
}
