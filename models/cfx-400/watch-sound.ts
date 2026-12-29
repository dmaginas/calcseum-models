import type { SoundOutput } from '../../shared/sound/sound-output';
import { silence, type Tone } from '../../shared/sound/tone';

/** So long the browser may take to open the sound output, and the alarm keeps its start (own choice). In milliseconds. */
const openingTime = 500;

/**
 * Decides what is heard of the tones of the watch, without a page. An alarm comes without a key, so the browser can refuse the
 * sound at its start: when it allows the sound later, only the rest is heard, as after a time in which the watch was not
 * audible. For a signal and a beep, the rule of the shared output counts: heard up to 1 s late, else not at all.
 */
export class WatchSound {
  readonly #output: SoundOutput;
  readonly #getRest: () => Tone;
  #isAudible = false;

  /**
   * Since when the alarm or the demonstration waits for the output: its start, or the last moment at which the output ran,
   * because a browser can also interrupt it, as for a call. Undefined if neither is the last tone.
   */
  #waitsSince: number | undefined;

  /** The waiting tone was taken back, so that it does not start from its beginning. */
  #isTakenBack = false;

  /** @param getRest The rest of the alarm or of the demonstration that sounds now, else `silence`. */
  constructor(output: SoundOutput, getRest: () => Tone) {
    this.#output = output;
    this.#getRest = getRest;
  }

  /** A new tone replaces the one before; nothing of a tone that ends here is heard later. */
  play(tone: Tone): void {
    if (!this.#isAudible) {
      return;
    }

    this.#forgetWaiting();
    if (tone.length === 0) {
      this.#output.stop();
      return;
    }

    this.#output.play(tone);
    if (this.#getRest().length > 0) {
      this.#waitsSince = performance.now();
    }
  }

  /** @param isAudible The sound is on, and the page is visible. */
  setAudible(isAudible: boolean): void {
    if (isAudible === this.#isAudible) {
      return;
    }

    if (isAudible) {
      this.#isAudible = true;
      this.play(this.#getRest());
    } else {
      this.play(silence);
      this.#isAudible = false;
    }
  }

  /**
   * Call it after each action of the user on the watch had its effect. It opens the output also without a tone, so that the
   * browser allows an alarm that comes later without a key.
   */
  open(): void {
    if (this.#isAudible) {
      this.update(); // Without a frame for a while, a tone that waited too long would now start from its beginning.
      this.#output.open();
    }
  }

  /** Call it in each frame, after the watch got the time. */
  update(): void {
    if (this.#waitsSince === undefined) {
      return;
    }

    if (this.#output.isRunning) {
      if (this.#isTakenBack) {
        this.play(this.#getRest());
      } else {
        this.#waitsSince = this.#getRest().length > 0 ? performance.now() : undefined;
      }
    } else if (!this.#isTakenBack && performance.now() - this.#waitsSince >= openingTime) {
      this.#output.stop();
      this.#isTakenBack = true;
    }
  }

  #forgetWaiting(): void {
    this.#waitsSince = undefined;
    this.#isTakenBack = false;
  }
}
