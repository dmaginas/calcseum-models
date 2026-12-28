/** So long after the last work the state is stored, in milliseconds, so that quick typing does not store at each key. */
export const pauseAfterWork = 500;

/** A program that is awake for so long calculates. The blinking of the cursor and the clock in the display take less. */
export const shortestWork = 250;

/** While the page is shown, the state is stored at least so often: with some reserve, once a minute. */
export const longestTimeWithoutKeeping = 55_000;

/**
 * Decides when the page stores the state of the calculator (hp48gx-hardware.md, 12.7). It reads no clock itself: the page
 * passes `performance.now()`, which does not jump when the clock of the device is set.
 */
export class KeepTimes {
  /** A key or a calculation changed the state since it was stored. */
  #isChanged = false;

  #lastWork = 0;

  /** Since when each frame has found the program at work. */
  #busySince: number | undefined;

  #lastKeeping: number;

  constructor(now: number) {
    this.#lastKeeping = now;
  }

  /** A key went down or up, or the program calculates. */
  noteWork(now: number): void {
    this.#isChanged = true;
    this.#lastWork = now;
  }

  /**
   * One frame.
   * @param isIdle The program sleeps, and no key waits for it.
   * @returns Whether the page has to store the state now.
   */
  isDue(now: number, isIdle: boolean, isKeyDown: boolean): boolean {
    this.#busySince = isIdle ? undefined : this.#busySince ?? now;
    if (isKeyDown || (this.#busySince !== undefined && now - this.#busySince >= shortestWork)) {
      this.noteWork(now);
    }

    const isDone = this.#isChanged && isIdle && now - this.#lastWork >= pauseAfterWork;
    if (!isDone && now - this.#lastKeeping < longestTimeWithoutKeeping) {
      return false;
    }

    // A state from the middle of the work does not replace the one after it.
    this.#isChanged &&= !isDone;
    this.#lastKeeping = now;
    return true;
  }
}
