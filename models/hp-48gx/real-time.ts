/** What the real time drives: Hp48gxEmulator. */
export interface TimedEngine {
  advance(milliseconds: number): void;
  addTime(milliseconds: number): void;
}

/** If the page stood still, the emulator makes up only this much, in milliseconds. The rest only moves its clock. */
export const longestStep = 100;

/** If the clock of the device goes back by less than this, in milliseconds, the emulator waits for it. */
export const longestWait = 1000;

/**
 * Gives the engine the time of the device, as Hp48gxView.Advance of Calcseum does. It reads no clock itself: the page
 * passes `Date.now()`, a difference of the time of day in UTC, so a change to or from summer time makes no jump, and a
 * device that sleeps does not stop it. While the page is hidden, the engine stands still; at the return its clock gets
 * the missed time (decision of 2026-12-27).
 */
export class RealTime {
  readonly #engine: TimedEngine;

  /** The time up to which the engine has got its time. */
  #last: number;

  /** Since when the page is hidden. */
  #hiddenSince: number | undefined;

  constructor(engine: TimedEngine, now: number) {
    this.#engine = engine;
    this.#last = now;
  }

  get isHidden(): boolean {
    return this.#hiddenSince !== undefined;
  }

  /** One frame: up to {@link longestStep} to the engine, the rest to its clock. A short step back is waited for. */
  pass(now: number): void {
    if (this.#hiddenSince !== undefined) {
      return;
    }

    const elapsed = now - this.#last;
    if (elapsed < 0 && elapsed > -longestWait) {
      return;
    }

    this.#last = now;
    const step = Math.min(Math.max(elapsed, 0), longestStep);
    if (elapsed !== step) {
      this.#engine.addTime(elapsed - step);
    }

    this.#engine.advance(step);
  }

  /** The engine gets the time up to now, then stands still. */
  hide(now: number): void {
    if (this.#hiddenSince === undefined) {
      this.pass(now);
      this.#hiddenSince = now;
    }
  }

  /** The clock gets the missed time, and the engine goes on. A short step back is waited for, as in a frame. */
  show(now: number): void {
    const since = this.#hiddenSince;
    if (since === undefined) {
      return;
    }

    // While the engine waited for a step back, it is ahead of the moment of hiding.
    this.#hiddenSince = undefined;
    this.#last = Math.max(this.#last, since);
    const missed = now - this.#last;
    if (missed < 0 && missed > -longestWait) {
      return;
    }

    this.#engine.addTime(missed);
    this.#last = now;
  }
}
