/** The angle unit in the top row of the display. */
export type AngleUnit = 'Deg' | 'Rad' | 'Gra';

/**
 * The lit quarter of the key function indicator: `Home`, the main labels, lower left; `F1` upper left; `F2` upper right;
 * `Inv`, base-n only, lower right (p. 11).
 */
export type KeyPosition = 'Home' | 'F1' | 'F2' | 'Inv';

/** The number base of the base-n mode (p. 11). */
export type NumberBase = 'Dec' | 'Bin' | 'Oct' | 'Hex';

/** The positions of the setting, in the order of A (p. 4). */
export const timeParts = ['Second', 'Hour', 'Minute', 'Year', 'Month', 'Date'] as const;

export type TimePart = (typeof timeParts)[number];

/** What the display shows (cfx400-behaviour.md, Display). The drawing needs no rules of the watch. */
export interface Cfx400Display {
  /**
   * The lower row of the calculator: up to 8 digits, always with a point, and a minus sign before them, for example
   * `-0.3333333`. After °′″ ←, degrees, minutes, and seconds with two small marks: `27°17′17`. With an error it is `0.`.
   * In base-n, the digits are those of the base, with the hex digits `A b C d E F`.
   */
  readonly digits: string;

  /** The exponent at the right of the upper row: empty, `08`, or `-03`. */
  readonly exponent: string;

  /** The sign `E` at the left of the lower row. */
  readonly isError: boolean;

  /** The sign `M`: the memory is not 0. */
  readonly hasMemory: boolean;

  /** The sign `K`: an operation has a constant. */
  readonly hasConstant: boolean;

  /** Not shown in the base-n mode, the time, the alarm, and the stopwatch mode. */
  readonly unit: AngleUnit;

  readonly position: KeyPosition;

  /** The base in the base-n mode, in the place of the angle unit. */
  readonly base?: NumberBase;

  /**
   * `C1` or `C2` on entering a mode, or empty. While it is shown, the display shows only the name, the key function
   * indicator, and the marks.
   */
  readonly modeName: string;

  /**
   * Only in the time mode. With `time`, `alarm`, or `stopwatch`, the display shows only that and the marks: the fields of
   * the calculator are empty, without signs, and the unit is the kept one, which is not shown.
   */
  readonly time?: TimeDisplay;

  /** Only in the alarm mode. */
  readonly alarm?: AlarmDisplay;

  /** Only in the stopwatch mode. */
  readonly stopwatch?: StopwatchDisplay;

  /** The alarm mark, five bars, in every mode (p. 5). */
  readonly isAlarmOn: boolean;

  /** The time-signal mark, a bell, in every mode (p. 5). */
  readonly isSignalOn: boolean;

  /** The light, while L is held in the time mode (p. 2). */
  readonly isLit: boolean;
}

/** The time mode (p. 2, p. 4): `TU 6-30 10:58 50` with `PM`. */
export interface TimeDisplay {
  /** The day of the week in the upper row: `SU MO TU WE TH FR SA`. */
  readonly day: string;

  /** Month and date in the upper row, without leading zeros: `6-30`, `7-4`. */
  readonly date: string;

  /**
   * Hours and minutes in the lower row, the hour without a leading zero: `10:58`, `0:05`. While the year flashes, its four
   * digits instead: `2026` (decided 2026-12-28).
   */
  readonly clock: string;

  /** The seconds at the right of the lower row: `50`; empty while the year flashes. */
  readonly seconds: string;

  /** `AM` or `PM` in the 12-hour system, else empty. */
  readonly half: string;

  /** The position that flashes in the setting. */
  readonly setting?: TimePart;
}

/** The alarm mode (p. 5): `AL 10:58` and `6:45` with `AM`. */
export interface AlarmDisplay {
  /** The time shown by the watch, small in the upper row, in the system set, without its half. */
  readonly now: string;

  /** The alarm time in the lower row, the hour without a leading zero: `6:45`. */
  readonly clock: string;

  /** `AM` or `PM` of the alarm time in the 12-hour system, else empty. */
  readonly half: string;

  /** The position that flashes in the setting, hour or minute. */
  readonly setting?: TimePart;
}

/** The stopwatch mode (p. 3, p. 6): `ST 99` and `23:59 59`. */
export interface StopwatchDisplay {
  /** The 1/100 s at the right of the upper row, two digits, cut and not rounded: `99`. */
  readonly hundredths: string;

  /** Hours and minutes in the lower row, the hour without a leading zero: `0:00`. */
  readonly clock: string;

  /** The seconds at the right of the lower row: `59`. */
  readonly seconds: string;

  /** The sign `SPLIT`: the time shown is a split time. */
  readonly isSplit: boolean;
}
