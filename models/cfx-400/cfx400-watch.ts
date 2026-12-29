import { silence, type Tone } from '../../shared/sound/tone';
import { Cfx400BaseNCalculator } from './cfx400-base-n-calculator';
import { Cfx400Calculator } from './cfx400-calculator';
import { type Cfx400KeptState, newKeptState } from './cfx400-kept-state';
import { Cfx400Stopwatch } from './cfx400-stopwatch';
import { alarmTime, beepTone, createAlarmTone, signalTone } from './cfx400-tones';
import {
  type AlarmDisplay, type Cfx400Display, type StopwatchDisplay, type TimeDisplay, type TimePart, timeParts,
} from './display';
import { type Cfx400Key, digitOf } from './key';

type Mode = 'Time' | 'Scientific' | 'BaseN' | 'Alarm' | 'Stopwatch';

/** The calculator modes return at the 6th change of the minute after the last key (decided 2026-12-28). */
const returnMinutes = 6;

/** The alarm mode and its setting return at the 3rd change of the minute (decided 2026-12-28). */
const alarmReturnMinutes = 3;

const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;

/**
 * A longer step of the computer time is a jump, as after a sleep, and sounds nothing. A shorter one is running, so a short
 * stall of the page loses no alarm (own choice of the build).
 */
const longestStep = 5000;

const dayNames = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

/**
 * The watch with its time mode, its two calculator modes, its alarm mode, and its stopwatch, without a page, a clock, a
 * storage, or a sound device (cfx400-behaviour.md, Modes, Time and calendar, Alarm and sounds, and Stopwatch and light). C
 * steps through the modes in the order time, scientific, base-n, alarm, stopwatch, and back to the time, but after an
 * operation in a mode it goes straight to the time (p. 2); in a calculator mode only when the display is cleared.
 *
 * The page passes the computer's local time with `setComputerTime` and the running time with `setRunningTime`, calls `hold`
 * when B was held 2 s and `release` when a key goes up, ends `C1` and `C2` after 1 s with `endModeName`, and keeps `kept`.
 *
 * All times are in milliseconds. The computer time is the local wall clock written as if it were UTC, so a change to
 * summer time is a jump, as on the desktop.
 */
export class Cfx400Watch {
  readonly #scientific: Cfx400Calculator;
  readonly #stopwatch = new Cfx400Stopwatch();
  readonly #onTone: (tone: Tone) => void;
  #baseN = new Cfx400BaseNCalculator();
  #mode: Mode = 'Time';
  #modeName = '';

  /**
   * A key other than C was pressed since the watch entered the mode, so that C leaves it for the time (p. 2). A key that
   * only ends the alarm does not count (decided 2026-12-29).
   */
  #isUsed = false;

  #computerTime: number;
  #difference: number;
  #is24Hour: boolean;

  /** In minutes of the day. */
  #alarmMinute: number;
  #isAlarmOn: boolean;
  #isSignalOn: boolean;

  /** The computer time at which the sounding alarm began, or undefined while it does not sound. */
  #alarmStart: number | undefined;

  /**
   * The computer time at which the sound demonstration last began its 20 s, or undefined while A is not held in the alarm
   * mode.
   */
  #demonstrationStart: number | undefined;

  /** The flashing position in the time or the alarm mode, or undefined outside the setting. */
  #setting: TimePart | undefined;

  /** The last key was a B in the time mode outside the setting, so that holding it starts the setting. */
  #canHold = false;

  /** L is held since it was pressed in the time mode, and the watch is still in that mode. */
  #isLit = false;

  /** The minute of the shown time at the last key. */
  #lastKeyMinute: number;

  /**
   * A typed date that the month does not have, such as 31 in June, and the start of the day that stands for it, the last
   * day of the month. It is shown until B or until the date changes by itself (own choice of the build).
   */
  #typedDay: { readonly day: number; readonly date: number } | undefined;

  /**
   * @param computerTime The computer's local time.
   * @param kept What the watch kept when the page was last closed, or undefined for a new watch.
   * @param onTone A new tone starts now and replaces the one before; `silence` only ends it. A tone that has run to its end
   *   is not reported. The engine plays nothing itself.
   */
  constructor(computerTime: number, kept: Cfx400KeptState = newKeptState, onTone: (tone: Tone) => void = () => {}) {
    this.#computerTime = computerTime;
    this.#difference = kept.difference;
    this.#is24Hour = kept.is24Hour;
    this.#alarmMinute = kept.alarmMinute;
    this.#isAlarmOn = kept.isAlarmOn;
    this.#isSignalOn = kept.isSignalOn;
    this.#scientific = new Cfx400Calculator(kept.memory, kept.unit);
    this.#onTone = onTone;
    this.#lastKeyMinute = this.#shownMinute;
  }

  /**
   * The memory, the angle unit, the 12/24 choice, the difference to the computer's time, and the alarm with the two states
   * of alarm and signal.
   */
  get kept(): Cfx400KeptState {
    return {
      difference: this.#difference,
      is24Hour: this.#is24Hour,
      unit: this.#scientific.unit,
      memory: this.#scientific.memory,
      alarmMinute: this.#alarmMinute,
      isAlarmOn: this.#isAlarmOn,
      isSignalOn: this.#isSignalOn,
    };
  }

  get display(): Cfx400Display {
    return {
      ...this.#modeDisplay,
      modeName: this.#modeName,
      isAlarmOn: this.#isAlarmOn,
      isSignalOn: this.#isSignalOn,
      isLit: this.#isLit,
    };
  }

  get #modeDisplay(): Cfx400Display {
    const empty: Cfx400Display = {
      digits: '', exponent: '', isError: false, hasMemory: false, hasConstant: false, unit: this.#scientific.unit,
      position: 'Home', modeName: '', isAlarmOn: false, isSignalOn: false, isLit: false,
    };
    switch (this.#mode) {
      case 'Scientific':
        return this.#scientific.display;
      case 'BaseN':
        return this.#baseN.display;
      case 'Time':
        return { ...empty, time: this.#showTime() };
      case 'Alarm':
        return { ...empty, alarm: this.#showAlarm() };
      case 'Stopwatch':
        return { ...empty, stopwatch: this.#showStopwatch() };
    }
  }

  /**
   * The rest of the alarm or of the demonstration that sounds now, for a listener who turns the sound on meanwhile; else
   * `silence`. A signal that was missed does not come back.
   */
  get currentTone(): Tone {
    const start = this.#alarmStart ?? this.#demonstrationStart;
    return start === undefined ? silence : createAlarmTone(this.#computerTime - start);
  }

  /** The time shown: the computer's time and the difference. */
  get #shown(): number {
    return this.#computerTime + this.#difference;
  }

  /** The typed date that the month does not have, while its day is shown. */
  get #typedDate(): number | undefined {
    return this.#typedDay?.date === startOfDay(this.#shown) ? this.#typedDay.day : undefined;
  }

  get #shownMinute(): number {
    return Math.floor(this.#shown / minute);
  }

  /**
   * The stopwatch runs on in every mode.
   * @param runningTime The time since the watch was opened. It never goes back, and setting the computer's clock does not
   *   change it.
   */
  setRunningTime(runningTime: number): void {
    this.#stopwatch.advance(runningTime);
  }

  /**
   * The time runs on; a calculator mode left alone returns to the time at the 6th change of the minute after the last key,
   * the alarm mode at the 3rd, the stopwatch mode never (decided 2026-12-29). If the time goes back, the minutes count from
   * the new minute (own choice of the build). A time that runs into the alarm minute or a full hour sounds, a time that
   * jumps does not.
   * @param isShown False for the time after an absence, in which the watch was not shown: then each step is a jump, also a
   *   short one (decided 2026-12-29).
   */
  setComputerTime(computerTime: number, isShown = true): void {
    const step = computerTime - this.#computerTime;
    const minuteBefore = this.#shownMinute;
    this.#computerTime = computerTime;
    const shownMinute = this.#shownMinute;
    const isRunning = isShown && step > 0 && step <= longestStep;
    this.#endTonesThatAreOver(isRunning);
    if (isRunning && shownMinute !== minuteBefore) {
      this.#startMinute(shownMinute);
    }

    this.#lastKeyMinute = Math.min(this.#lastKeyMinute, shownMinute);
    if (this.#mode !== 'Time' && this.#mode !== 'Stopwatch'
      && shownMinute - this.#lastKeyMinute >= (this.#mode === 'Alarm' ? alarmReturnMinutes : returnMinutes)) {
      // The calculation is cleared on the way: entering the scientific mode presses C, and base-n starts anew.
      this.#mode = 'Time';
      this.#modeName = '';
      this.#setting = undefined; // That of the alarm; its value stays.
      this.#canHold = false;
      this.#endDemonstration();
    }

    if (this.#typedDay && this.#typedDay.date !== startOfDay(this.#shown)) {
      this.#typedDay = undefined;
    }
  }

  /**
   * A key while the alarm sounds only ends it (decided 2026-12-29). A key during `C1` or `C2` ends the name and then acts
   * as usual, and so does a key during the demonstration (own choice).
   */
  press(key: Cfx400Key): void {
    if (this.#alarmStart !== undefined) {
      this.#alarmStart = undefined;
      this.#demonstrationStart = undefined;
      this.#canHold = false;
      this.#lastKeyMinute = this.#shownMinute; // It counts as a key for the return.
      this.#onTone(silence);
      return;
    }

    this.#endDemonstration();
    this.#modeName = '';
    this.#canHold = false;
    const mode = this.#mode;
    switch (mode) {
      case 'Time':
        this.#pressInTime(key);
        break;
      case 'Scientific':
        if (key !== 'C' || !this.#scientific.isCleared) {
          this.#scientific.press(key);
        } else if (this.#isUsed) {
          this.#mode = 'Time';
        } else {
          this.#mode = 'BaseN';
          this.#baseN = new Cfx400BaseNCalculator();
          this.#modeName = 'C2';
        }

        break;
      case 'BaseN':
        if (key !== 'C' || !this.#baseN.isCleared) {
          this.#baseN.press(key);
        } else {
          this.#mode = this.#isUsed ? 'Time' : 'Alarm';
        }

        break;
      case 'Alarm':
        this.#pressInAlarm(key);
        break;
      case 'Stopwatch':
        this.#pressInStopwatch(key);
        break;
    }

    this.#isUsed = this.#mode === mode && (this.#isUsed || key !== 'C');
    this.#isLit &&= this.#mode === 'Time';
    this.#lastKeyMinute = this.#shownMinute;
  }

  /**
   * The page tells that the key has been held 2 s. Only a B pressed in the time mode outside the setting, with no key since,
   * starts the setting at the seconds (own choice of the build).
   */
  hold(key: Cfx400Key): void {
    if (key === 'B' && this.#canHold) {
      this.#setting = 'Second';
      this.#canHold = false;
    }
  }

  /** The page tells that the key goes up. A that goes up ends the demonstration, and L the light. */
  release(key: Cfx400Key): void {
    if (key === 'A') {
      this.#endDemonstration();
    } else if (key === 'L') {
      this.#isLit = false;
    }
  }

  /** The name of the mode gives way to `0.`. */
  endModeName(): void {
    this.#modeName = '';
  }

  /**
   * The alarm sounds for 20 s, and the demonstration starts anew each 20 s. An alarm that ran to its end ended by itself;
   * one that a jump of the time ended may still be heard.
   */
  #endTonesThatAreOver(isRunning: boolean): void {
    const isOver = (start: number) => this.#computerTime < start || this.#computerTime - start >= alarmTime;
    if (this.#alarmStart !== undefined && isOver(this.#alarmStart)) {
      this.#alarmStart = undefined;
      if (!isRunning && this.#demonstrationStart === undefined) {
        this.#onTone(silence);
      }
    }

    if (this.#demonstrationStart !== undefined && isOver(this.#demonstrationStart)) {
      this.#demonstrationStart = this.#computerTime;
      this.#onTone(createAlarmTone());
    }
  }

  /**
   * The shown time runs into this minute. If the alarm and the signal fall together, only the alarm sounds; the signal also
   * does not break off a demonstration.
   */
  #startMinute(shownMinute: number): void {
    if (this.#isAlarmOn && startOfDay(this.#shown) / minute + this.#alarmMinute === shownMinute) {
      this.#alarmStart = this.#computerTime;
      if (this.#demonstrationStart !== undefined) {
        this.#demonstrationStart = this.#computerTime; // Both are the same tone, which starts anew.
      }

      this.#onTone(createAlarmTone());
    } else if (this.#isSignalOn && shownMinute % 60 === 0
      && this.#alarmStart === undefined && this.#demonstrationStart === undefined) {
      this.#onTone(signalTone);
    }
  }

  /** The demonstration ends, but not an alarm that began meanwhile. */
  #endDemonstration(): void {
    if (this.#demonstrationStart !== undefined) {
      this.#demonstrationStart = undefined;
      if (this.#alarmStart === undefined) {
        this.#onTone(silence);
      }
    }
  }

  /**
   * A key in the alarm mode (p. 5): B starts and ends the setting at once, L steps through the states, a held A sounds the
   * alarm, and C goes on to the stopwatch, or after an operation to the time. In the setting, A and C change between hour
   * and minute, the digits enter as in the setting of the time, and L does nothing (decided 2026-12-29).
   */
  #pressInAlarm(key: Cfx400Key): void {
    if (this.#setting) {
      const digit = digitOf(key);
      if (key === 'B') {
        this.#setting = undefined;
      } else if (key === 'A' || key === 'C') {
        this.#setting = this.#setting === 'Hour' ? 'Minute' : 'Hour';
      } else if (digit !== undefined) {
        this.#enterAlarm(this.#setting, digit);
      }

      return;
    }

    switch (key) {
      case 'B':
        this.#setting = 'Hour';
        break;
      case 'C':
        this.#mode = this.#isUsed ? 'Time' : 'Stopwatch';
        break;
      case 'L':
        // Both on, both off, only the alarm, only the signal, and back to both on.
        [this.#isAlarmOn, this.#isSignalOn] = [!this.#isAlarmOn, this.#isAlarmOn !== this.#isSignalOn];
        break;
      case 'A':
        this.#demonstrationStart = this.#computerTime;
        this.#onTone(createAlarmTone());
        break;
    }
  }

  /**
   * A key in the stopwatch mode (p. 6): A starts and stops with a beep, L takes and releases a split time and resets, and C
   * goes on to the time. Other keys do nothing (own choice).
   */
  #pressInStopwatch(key: Cfx400Key): void {
    switch (key) {
      case 'A':
        if (this.#stopwatch.startOrStop()) {
          this.#onTone(beepTone);
        }

        break;
      case 'L':
        this.#stopwatch.splitOrReset();
        break;
      case 'C':
        this.#mode = 'Time';
        break;
    }
  }

  #enterAlarm(setting: TimePart, digit: number): void {
    let [hours, minutes] = [Math.floor(this.#alarmMinute / 60), this.#alarmMinute % 60];
    if (setting === 'Hour') {
      hours = fit(hours, digit, 0, 23) ?? hours;
    } else {
      minutes = fit(minutes, digit, 0, 59) ?? minutes;
    }

    this.#alarmMinute = hours * 60 + minutes;
  }

  /** A key in the time mode. L lights the display, also in the setting (own choice of the build). */
  #pressInTime(key: Cfx400Key): void {
    this.#isLit ||= key === 'L';
    if (!this.#setting) {
      switch (key) {
        case 'A':
          this.#is24Hour = !this.#is24Hour;
          break;
        case 'C':
          this.#mode = 'Scientific';
          this.#scientific.press('C'); // The display was cleared; this brings the indicator home.
          this.#modeName = 'C1';
          break;
        case 'B':
          this.#canHold = true;
          break;
      }

      return;
    }

    const digit = digitOf(key);
    if (key === 'B') {
      this.#setting = undefined;
      this.#typedDay = undefined; // A date that does not exist becomes the last day of the month.
    } else if (key === 'A' || key === 'C') {
      const count = timeParts.length;
      this.#setting = timeParts[(timeParts.indexOf(this.#setting) + (key === 'A' ? 1 : count - 1)) % count]!;
    } else if (digit !== undefined) {
      this.#enter(this.#setting, digit);
    }
  }

  /**
   * A digit enters from the right into the two digits of the position, else the digit alone, else nothing; the hour is
   * typed in 24 hours. On the seconds, only 0 works: it sets 00, from 30 s on one minute more. Each digit changes the
   * difference at once (decided 2026-12-28).
   */
  #enter(setting: TimePart, digit: number): void {
    const shown = readTime(this.#shown);
    const shownDay = this.#typedDate ?? shown.day;
    switch (setting) {
      case 'Second':
        if (digit === 0) {
          // Setting the seconds also sets the parts of a second to 0 (own choice of the build).
          this.#difference += (this.#shownMinute + (shown.seconds >= 30 ? 1 : 0)) * minute - this.#shown;
        }

        break;
      case 'Hour':
        this.#difference += ((fit(shown.hours, digit, 0, 23) ?? shown.hours) - shown.hours) * hour;
        break;
      case 'Minute':
        this.#difference += ((fit(shown.minutes, digit, 0, 59) ?? shown.minutes) - shown.minutes) * minute;
        break;
      case 'Year': {
        // The two digits stand for 1980 to 2079 (decided 2026-12-28).
        const year = fit(shown.year % 100, digit, 0, 99)!;
        this.#setDate((year >= 80 ? 1900 : 2000) + year, shown.month, shownDay);
        break;
      }

      case 'Month': {
        const month = fit(shown.month, digit, 1, 12);
        if (month !== undefined) {
          this.#setDate(shown.year, month, shownDay);
        }

        break;
      }

      case 'Date': {
        const date = fit(shownDay, digit, 1, 31);
        if (date !== undefined) {
          this.#setDate(shown.year, shown.month, date);
        }

        break;
      }
    }
  }

  /**
   * A date that the month does not have is shown as typed and counts as the last day of the month (own choice of the
   * build); B makes it the last day.
   * @param month From 1 to 12.
   */
  #setDate(year: number, month: number, dayOfMonth: number): void {
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const date = Date.UTC(year, month - 1, Math.min(dayOfMonth, lastDay));
    this.#difference += date - startOfDay(this.#shown);
    this.#typedDay = dayOfMonth > lastDay ? { day: dayOfMonth, date } : undefined;
  }

  #showTime(): TimeDisplay {
    const shown = readTime(this.#shown);
    const isYear = this.#setting === 'Year';
    return {
      day: dayNames[shown.dayOfWeek]!,
      date: `${shown.month}-${this.#typedDate ?? shown.day}`,
      clock: isYear ? String(shown.year).padStart(4, '0') : this.#showClock(shown.hours, shown.minutes),
      seconds: isYear ? '' : twoDigits(shown.seconds),
      half: this.#showHalf(shown.hours),
      setting: this.#setting,
    };
  }

  #showAlarm(): AlarmDisplay {
    const shown = readTime(this.#shown);
    const hours = Math.floor(this.#alarmMinute / 60);
    return {
      now: this.#showClock(shown.hours, shown.minutes),
      clock: this.#showClock(hours, this.#alarmMinute % 60),
      half: this.#showHalf(hours),
      setting: this.#setting,
    };
  }

  #showStopwatch(): StopwatchDisplay {
    const hundredths = Math.floor(this.#stopwatch.shown / 10); // Below 24 hours, and cut.
    const seconds = Math.floor(hundredths / 100);
    return {
      hundredths: twoDigits(hundredths % 100),
      clock: `${Math.floor(seconds / 3600)}:${twoDigits(Math.floor(seconds / 60) % 60)}`,
      seconds: twoDigits(seconds % 60),
      isSplit: this.#stopwatch.isSplit,
    };
  }

  /** Hours and minutes in the system set, the hour without a leading zero. */
  #showClock(hours: number, minutes: number): string {
    return `${this.#is24Hour ? hours : (hours + 11) % 12 + 1}:${twoDigits(minutes)}`;
  }

  #showHalf(hours: number): string {
    return this.#is24Hour ? '' : hours < 12 ? 'AM' : 'PM';
  }
}

const twoDigits = (value: number): string => String(value).padStart(2, '0');

const startOfDay = (time: number): number => Math.floor(time / day) * day;

/** The parts of a time; the month counts from 1. `Date` only calculates here, it tells no time. */
function readTime(time: number) {
  const date = new Date(time);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    dayOfWeek: date.getUTCDay(),
    hours: date.getUTCHours(),
    minutes: date.getUTCMinutes(),
    seconds: date.getUTCSeconds(),
  };
}

/** The last digit of the value and the new one, else the new digit alone, else undefined. */
function fit(value: number, digit: number, from: number, to: number): number | undefined {
  return [value % 10 * 10 + digit, digit].find((number) => number >= from && number <= to);
}
