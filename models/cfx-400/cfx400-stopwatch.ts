/** The end of the range, 23:59:59.99 (p. 6), where it stops by itself. */
const range = 24 * 60 * 60 * 1000 - 10;

/**
 * The stopwatch (cfx400-behaviour.md, Stopwatch, and Stopwatch and light): net time, split time, and the times of the first
 * and the second place (p. 6). It knows no clock: `advance` gets a running time that no setting of the computer's clock
 * changes. All times are in milliseconds.
 */
export class Cfx400Stopwatch {
  #now = 0;
  #measured = 0;
  #split: number | undefined;
  #isRunning = false;

  /** A split time is shown, while the stopwatch may run on. */
  get isSplit(): boolean {
    return this.#split !== undefined;
  }

  /** The split time or the measured time, not yet cut to 1/100 s. */
  get shown(): number {
    return this.#split ?? this.#measured;
  }

  /** @param now The running time, which never goes back. */
  advance(now: number): void {
    if (this.#isRunning) {
      this.#measured += now - this.#now;
      if (this.#measured >= range) {
        this.#measured = range;
        this.#isRunning = false;
      }
    }

    this.#now = now;
  }

  /**
   * A starts from the time reached, or stops; a split time stays shown.
   * @returns False at the end of the range, where A does nothing until the reset (decided 2026-12-29).
   */
  startOrStop(): boolean {
    if (this.#measured >= range) {
      return false;
    }

    this.#isRunning = !this.#isRunning;
    return true;
  }

  /** L releases a split time, takes one while the stopwatch runs, or else sets it to zero. */
  splitOrReset(): void {
    if (this.isSplit) {
      this.#split = undefined;
    } else if (this.#isRunning) {
      this.#split = this.#measured;
    } else {
      this.#measured = 0;
    }
  }
}
