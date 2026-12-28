/** The beeper went on or off at this time of the machine, in seconds. */
export interface BeeperChange {
  readonly time: number;
  readonly isOn: boolean;
}

/** Own choice: more than an hour of a tone of 8 Hz, so a caller that takes them in each frame loses none. */
export const mostChanges = 65_536;

/** Bit 11 of OUT (hp48gx-hardware.md, 4.2). */
const beeperBit = 0x800;

/**
 * Collects the changes of the beeper until somebody takes them. It plays nothing. The changes are not part of the kept
 * state. Beeper.cs of Calcseum is the reference.
 */
export class Beeper {
  #changes: BeeperChange[] = [];
  #isOn = false;

  /** Takes the level of OUT as it is, without a change: after a reset or a restored state. */
  start(output: number): void {
    this.#isOn = (output & beeperBit) !== 0;
  }

  /** Notes a change of the bit. The same level again is no change. */
  update(output: number, time: number): void {
    const isOn = (output & beeperBit) !== 0;
    if (isOn === this.#isOn) {
      return;
    }

    this.#isOn = isOn;
    this.#changes.push({ time, isOn });
    if (this.#changes.length === 2 * mostChanges) {
      this.#changes = this.#changes.slice(-mostChanges); // Seldom, because it takes time.
    }
  }

  /** The changes since the last call, oldest first, but only the newest {@link mostChanges}. */
  take(): BeeperChange[] {
    const changes = this.#changes;
    this.#changes = [];
    return changes.length > mostChanges ? changes.slice(-mostChanges) : changes;
  }
}
