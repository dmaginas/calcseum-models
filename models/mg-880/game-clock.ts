/** If the browser delivers no frame for a while, the game and the song make up only this much, in milliseconds. */
const longestStep = 100;

/** Measures the time between the frames and passes it on. While it is stopped, as on a hidden page, no time passes. */
export class GameClock {
  readonly #now: () => number;
  readonly #advance: (milliseconds: number) => void;

  /** Undefined while the clock is stopped. */
  #last: number | undefined;

  /**
   * @param now Tells the current time in milliseconds.
   * @param advance Gets the time since the last call.
   */
  constructor(now: () => number, advance: (milliseconds: number) => void) {
    this.#now = now;
    this.#advance = advance;
  }

  start(): void {
    this.#last = this.#now();
  }

  stop(): void {
    this.#last = undefined;
  }

  /** Call it at each frame, and before each key: a step that is due comes before the shot. */
  tick(): void {
    if (this.#last !== undefined) {
      const now = this.#now();
      const elapsed = now - this.#last;
      this.#last = now;
      this.#advance(Math.min(elapsed, longestStep));
    }
  }
}
