import type { Tone } from '../../shared/sound/tone';
import { Cfx400Watch } from './cfx400-watch';
import { writeDisplay } from './display-text';
import { type Cfx400Key, digitKey } from './key';

/** Helpers for the tests that read the shared cases in the folder `cases`, as `Keys.cs` of the C# tests. */

export interface SharedCase {
  /** What the case is about; `SharedCase.cs` of the C# tests names the requirements of each group. */
  group: string;
  source: string;

  /**
   * Keys written as on the watch: the digits, `.`, `+ − × ÷ =` (the minus is U+2212), and the buttons `B C L A`; so `L=`
   * is (, and `A0` is °′″ ←. A display in brackets is expected at this point, in the notation of `writeDisplay`:
   * `12××2.3=[27.6:K]`. Spaces outside the brackets do not count.
   *
   * Steps that begin with a computer time in braces, `{2026-06-30 22:58:50}`, start in the time mode at that time; later
   * braces set a new computer time, `{22:59:40}` on the same date or with a date of their own. Any other steps start in the
   * scientific mode, cleared, as after C and the end of `C1`. `H` is B pressed and held 2 s; `U` lets go the last key.
   *
   * The tones that the watch reported since the last such check stand in angle brackets: `<Alarm>`, the whole alarm of
   * 20 s; `<Signal>`; `<Beep>`, the start or the stop of the stopwatch; `<End>`, silence; more than one with spaces; and
   * `<>` for none. A number in round brackets lets the computer time and the running time go on by so many seconds,
   * `(2.34)`, in steps of at most 5 s, so that an alarm between sounds.
   */
  steps: string;
}

const names = new Map<string, Cfx400Key>([
  ['.', 'Point'], ['+', 'Add'], ['−', 'Subtract'], ['×', 'Multiply'], ['÷', 'Divide'], ['=', 'Equals'],
  ['B', 'B'], ['C', 'C'], ['L', 'L'], ['A', 'A'],
]);

/** The computer time of steps that do not name one. */
const defaultStart = Date.UTC(2026, 5, 30, 12, 0, 0);

/** A longer step of the computer time is a jump for the watch (cfx400-behaviour.md, own choice). */
const longestStep = 5000;

const stepPattern =
  /\[(?<display>[^\]]+)\]|\{(?<time>[^}]+)\}|\((?<wait>[0-9.]+)\)|<(?<tones>[^>]*)>|(?<key>[0-9.+−×÷=BCLAHU])/g;

/** Presses the keys on a new watch and checks each display and each tone. The error names the case. */
export function checkDisplays({ group, source, steps }: SharedCase): void {
  const fail = (problem: string): never => {
    throw new Error(`${group}, ${source}: ${steps} ${problem}`);
  };
  const matches = [...steps.matchAll(stepPattern)];
  const startText = matches[0]?.groups!.time;
  let now = startText === undefined ? defaultStart : readTime(startText);
  let tones: string[] = [];
  const onTone = (tone: Tone) => tones.push(nameTone(tone));
  const watch = startText === undefined ? createCalculator(onTone) : new Cfx400Watch(now, undefined, onTone);
  let runningTime = 0;
  let lastKey: Cfx400Key = 'C';
  let end = 0;
  let checks = 0;
  for (const match of matches) {
    if (steps.slice(end, match.index).trim() !== '') {
      fail('has an unknown key');
    }

    end = match.index + match[0].length;
    const { display, time, wait, tones: expectedTones, key } = match.groups!;
    if (display !== undefined) {
      const actual = writeDisplay(watch.display);
      if (actual !== display) {
        fail(`shows ${actual} after ${steps.slice(0, end)}`);
      }

      checks++;
    } else if (time !== undefined) {
      now = readTime(time, now); // At the start, the same time again changes nothing.
      watch.setComputerTime(now);
    } else if (wait !== undefined) {
      for (let rest = Math.round(Number(wait) * 1000); rest > 0; rest -= longestStep) {
        runningTime += Math.min(rest, longestStep);
        now += Math.min(rest, longestStep);
        watch.setRunningTime(runningTime);
        watch.setComputerTime(now);
      }
    } else if (expectedTones !== undefined) {
      const actual = tones.join(' ');
      if (actual !== expectedTones) {
        fail(`sounds <${actual}> after ${steps.slice(0, end)}`);
      }

      tones = [];
      checks++;
    } else if (key === 'U') {
      watch.release(lastKey);
    } else {
      lastKey = key === 'H' ? 'B' : findKey(key!);
      watch.press(lastKey);
      if (key === 'H') {
        watch.hold('B');
      }
    }
  }

  if (steps.slice(end).trim() !== '') {
    fail('has an unknown key at the end');
  }

  if (checks === 0) {
    fail('has no display');
  }
}

/**
 * The name of a tone in the notation, or its length if it is none of the four (decided 2026-12-29): the alarm has 80 beeps
 * of 0.125 s with equal gaps, the signal one beep of 0.1 s, the stopwatch one of 0.05 s, all with 2048 Hz.
 */
export function nameTone(tone: Tone): string {
  const isBeep = (part: Tone[number] | undefined, seconds: number, volume = 1) =>
    part?.startFrequency === 2048 && part.endFrequency === 2048 && part.seconds === seconds && part.volume === volume;
  return tone.length === 0 ? 'End'
    : tone.length === 1 && isBeep(tone[0], 0.1) ? 'Signal'
    : tone.length === 1 && isBeep(tone[0], 0.05) ? 'Beep'
    : tone.length === 160 && tone.every((part, i) => isBeep(part, 0.125, 1 - i % 2)) ? 'Alarm'
    : `${tone.length} parts`;
}

export const findKey = (name: string): Cfx400Key => names.get(name) ?? digitKey(Number(name));

/** Presses the keys, written as in a shared case but without displays, on a new watch in the scientific mode. */
export function pressKeys(keys: string): Cfx400Watch {
  const watch = createCalculator();
  for (const key of keys) {
    watch.press(findKey(key));
  }

  return watch;
}

/** A new watch in the scientific mode, cleared, as after C and the end of `C1`. */
export function createCalculator(onTone?: (tone: Tone) => void): Cfx400Watch {
  const watch = new Cfx400Watch(defaultStart, undefined, onTone);
  watch.press('C');
  watch.endModeName();
  return watch;
}

/** `2026-06-30 22:58:50`, or `22:59:40` on the date of the time before. */
function readTime(text: string, before = 0): number {
  const date = text.length === 8 ? `${new Date(before).toISOString().slice(0, 10)} ${text}` : text;
  const time = Date.parse(`${date.replace(' ', 'T')}Z`);
  if (Number.isNaN(time)) {
    throw new Error(`${text} is no time`);
  }

  return time;
}
