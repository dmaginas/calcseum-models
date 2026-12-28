import type { Tone, TonePart } from '../../shared/sound/tone';
import type { BeeperChange } from './beeper';

/** Own choice: half periods that differ by at most this share have the same pitch. */
const sameShare = 0.01;

/** Own choice: a level that stays longer, below 10 Hz, is silence, also when the bit is up. In seconds. */
const longestHalfPeriod = 0.05;

/** What the sound output has to do now. */
export interface ToneStep {
  /** The open tone from before has lasted so many seconds in all, and `tone` follows it. Without it, `tone` is a new one. */
  readonly after?: number;
  readonly tone: Tone;
}

/** A time with one pitch, or silence without a half period. All times are in seconds. */
interface Piece {
  readonly from: number;
  readonly to: number;
  readonly halfPeriod?: number;
}

/**
 * Turns the changes of the beeper into tones, once for each frame. Each time between two changes is a half period of a
 * square wave; half periods that differ by at most 1 % form one part. The changes count in the time of the machine, so
 * its speed sets the pitch. BeeperTones.cs of Calcseum is the reference for these rules. But there, each step replaces a
 * tone that still runs; here, the sound output keeps it until its pitch changes or it ends, and then hears its length.
 */
export class BeeperTones {
  #lastChange: number | undefined;

  /** The time of the machine at the last step. */
  #lastNow = 0;

  /** The mean half period of the part that sounds at the last change; undefined after silence. */
  #halfPeriod: number | undefined;

  /** The seconds and the number of the half periods of this part. */
  #runLength = 0;
  #runCount = 0;

  /** The tone whose last part is open in the sound output: its start, and the half period of this part. */
  #open: { from: number; halfPeriod: number } | undefined;

  /** The tone that runs is not heard any more, only the next one after a silence. */
  #isSkipping: boolean;

  /** @param isInTone The program can be in the middle of a tone already, which is then not heard. */
  constructor(isInTone = false) {
    this.#isSkipping = isInTone;
  }

  /** Call it when the sound output has ended its tone early: the rest of this tone is not heard. */
  skip(): void {
    // After silence, a single young change can be the start of a tone.
    const isStarting = this.#halfPeriod === undefined && this.#lastChange !== undefined
      && this.#lastNow - this.#lastChange < longestHalfPeriod;
    this.#isSkipping ||= this.#open !== undefined || isStarting;
    this.#open = undefined;
  }

  /**
   * @param changes The changes since the last step, oldest first.
   * @param now The time of the machine now, on the base of the changes.
   * @returns Undefined if the sound output goes on as it is.
   */
  next(changes: readonly BeeperChange[], now: number): ToneStep | undefined {
    this.#lastNow = now;
    let pieces: Piece[] = [];
    for (const { time } of changes) {
      if (this.#lastChange !== undefined) {
        this.#addInterval(pieces, this.#lastChange, time);
      }

      this.#lastChange = time;
    }

    const isRunning = now - (this.#lastChange ?? 0) < (this.#halfPeriod === undefined ? 0 : 2 * this.#halfPeriod);
    if (this.#isSkipping) {
      const pause = pieces.findIndex(({ halfPeriod }) => halfPeriod === undefined);
      // Before the second change, the half period is not known yet.
      const isSilent = !isRunning && (this.#halfPeriod !== undefined || now - (this.#lastChange ?? 0) >= longestHalfPeriod);
      if (pause < 0 && !isSilent) {
        return undefined;
      }

      this.#isSkipping = false;
      pieces = pause < 0 ? [] : pieces.slice(pause);
    }

    const open = this.#open;
    if (open && pieces[0] && isSame(pieces[0].halfPeriod, open.halfPeriod)) {
      pieces.shift(); // The open part went on.
    }

    // Gaps are merged, so there is at most one at each end. The one at the start counts only behind an open tone.
    if (!open && pieces[0] && pieces[0].halfPeriod === undefined) {
      pieces.shift();
    }

    const end = pieces[0]?.from ?? this.#lastChange!;
    if (pieces.at(-1)?.halfPeriod === undefined) {
      pieces.pop();
    }

    if (pieces.length === 0) {
      if (!open || isRunning) {
        return undefined;
      }

      this.#open = undefined;
      return { after: end - open.from, tone: [] };
    }

    const from = open?.from ?? end;
    this.#open = isRunning ? { from, halfPeriod: pieces.at(-1)!.halfPeriod! } : undefined;
    const tone = pieces.map((piece, i) => toPart(piece, isRunning && i === pieces.length - 1));
    return open ? { after: end - from, tone } : { tone };
  }

  #addInterval(pieces: Piece[], from: number, to: number): void {
    const interval = to - from;
    const before = this.#halfPeriod;
    const last = pieces.at(-1);
    if (interval > longestHalfPeriod || (before !== undefined && interval > 2 * before)) {
      this.#halfPeriod = undefined;
      if (last && last.halfPeriod === undefined) {
        pieces[pieces.length - 1] = { from: last.from, to };
      } else {
        pieces.push({ from, to });
      }

      return;
    }

    const goesOn = isSame(interval, before);
    this.#runLength = goesOn ? this.#runLength + interval : interval;
    this.#runCount = goesOn ? this.#runCount + 1 : 1;
    this.#halfPeriod = this.#runLength / this.#runCount;
    if (goesOn && last?.halfPeriod !== undefined) {
      pieces[pieces.length - 1] = { from: last.from, to, halfPeriod: this.#halfPeriod };
    } else {
      pieces.push({ from, to, halfPeriod: this.#halfPeriod });
    }
  }
}

function isSame(halfPeriod: number | undefined, mean: number | undefined): boolean {
  return halfPeriod !== undefined && mean !== undefined && Math.abs(halfPeriod - mean) <= mean * sameShare;
}

function toPart({ from, to, halfPeriod }: Piece, isOpen: boolean): TonePart {
  const frequency = halfPeriod === undefined ? 0 : 1 / (2 * halfPeriod);
  const part = { startFrequency: frequency, endFrequency: frequency, volume: frequency > 0 ? 1 : 0 };
  return isOpen ? part : { ...part, seconds: to - from };
}
