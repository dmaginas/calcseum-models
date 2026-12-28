import { KeyInterruptState } from '../../shared/saturn/index.ts';
import type { Hp48gxKey } from './key';
import { KeyMatrix } from './key-matrix';
import { type Hp48gxMachine, unitsPerSecond } from './machine';

/** 30 ms: the program needs five equal samples in 10 ms. */
const pressTime = (unitsPerSecond * 30) / 1000;

/** 70 ms: more than a step of TIMER1, by which the program follows a key that is held. Otherwise it can miss the release. */
const releaseTime = (unitsPerSecond * 70) / 1000;

/** 500 ms: longer than the program works on an event of TIMER2 while it is off. */
const longestOnTime = (unitsPerSecond * 500) / 1000;

/**
 * The presses and releases that the keys have not made yet. They take effect in their order, and slowly enough that the
 * program sees each one (hp48gx-hardware.md, 12.1). This is our own choice: a click is shorter than a press on a real
 * key. KeyQueue.cs of Calcseum is the reference.
 */
export class KeyQueue {
  readonly #machine: Hp48gxMachine;

  readonly #changes: { key: Hp48gxKey; isDown: boolean }[] = [];

  /** The presses and releases of the engine itself, for example ON after a load. They come before those of the user. */
  readonly #ownChanges: { key: Hp48gxKey; isDown: boolean }[] = [];

  /** The keys that the user holds. */
  readonly #heldKeys = new Set<Hp48gxKey>();

  /** The keys that nobody looked at when they went down. */
  readonly #droppedKeys = new Set<Hp48gxKey>();

  /** The key that went down last, until its interrupt is taken. */
  #unservedKey: Hp48gxKey | undefined;

  /** ON is up for one step, so that it can go down again and wake the program. */
  #isOnUpForAStep = false;

  /** When ON no longer waits for its interrupt, because another one has been in service since it went down. */
  #endOfOnTime = 0;

  #nextChangeTime = 0;

  /** While this is true, the presses and releases of the user wait, and only those of the engine take effect. */
  isHoldingUserKeys = false;

  constructor(machine: Hp48gxMachine) {
    this.#machine = machine;
  }

  /** A press or a release still has to take effect, or the program has not seen the last press yet. */
  get isWaiting(): boolean {
    return this.#changes.length > 0 || this.#ownChanges.length > 0 || this.#unservedKey !== undefined;
  }

  /** No key is held or waits, and the program has surely seen the last release. */
  get isIdle(): boolean {
    return this.#heldKeys.size === 0 && this.#changes.length === 0 && this.areOwnKeysDone;
  }

  /** Whether a key of the engine still waits. */
  get hasOwnKeys(): boolean {
    return this.#ownChanges.length > 0 || this.#unservedKey !== undefined || this.#isOnUpForAStep;
  }

  /** The keys of the engine are done, and the program has surely seen the last release. Keys of the user may wait. */
  get areOwnKeysDone(): boolean {
    return !this.hasOwnKeys && this.#machine.time >= this.#nextChangeTime;
  }

  /** The engine presses and releases a key, before all keys of the user that wait. */
  tap(key: Hp48gxKey): void {
    this.#ownChanges.push({ key, isDown: true }, { key, isDown: false });
  }

  press(key: Hp48gxKey): void {
    if (!this.#heldKeys.has(key)) {
      this.#heldKeys.add(key);
      this.#changes.push({ key, isDown: true });
    }
  }

  release(key: Hp48gxKey): void {
    if (this.#heldKeys.delete(key)) {
      this.#changes.push({ key, isDown: false });
    }
  }

  /** The emulator moved the origin of the time of the machine back by these units. */
  moveTime(units: number): void {
    this.#endOfOnTime -= units;
    this.#nextChangeTime -= units;
  }

  /** Moves the keys as far as the program is ready for it. */
  update(): void {
    const machine = this.#machine;
    if (!machine.processor.isInInterrupt) {
      this.#endOfOnTime = machine.time + longestOnTime;
    }

    if (this.#isOnUpForAStep) {
      // In any case, because the step can also have woken the program.
      this.#isOnUpForAStep = false;
      this.#unservedKey = undefined;
      this.#apply('On', true);
      return;
    }

    const key = this.#unservedKey;
    if (key !== undefined) {
      if (machine.processor.keyInterruptState === KeyInterruptState.Served) {
        this.#nextChangeTime = machine.time + pressTime;
      } else if (key === 'On' && this.#isOffWithoutInterrupts) {
        // ON went down while the program went back to sleep, so that it did not see it. ON wakes only when it goes
        // down, so it is up for one step and then goes down again.
        machine.keys.set(key, false);
        this.#isOnUpForAStep = true;
        return;
      } else if (!this.#isIgnored(key) && !(key === 'On' && machine.time >= this.#endOfOnTime)) {
        return;
      }

      this.#unservedKey = undefined;
    }

    while (machine.time >= this.#nextChangeTime && this.#unservedKey === undefined) {
      const change = this.#ownChanges.shift() ?? (this.isHoldingUserKeys ? undefined : this.#changes.shift());
      if (change === undefined) {
        return;
      }

      this.#apply(change.key, change.isDown);
    }
  }

  /** The next key waits until the program has surely seen that no key is down. */
  waitAfterRelease(): void {
    this.#nextChangeTime = this.#machine.time + releaseTime;
  }

  #apply(key: Hp48gxKey, isDown: boolean): void {
    const machine = this.#machine;
    if (isDown && this.#isIgnored(key)) {
      this.#droppedKeys.add(key);
    } else if (isDown) {
      machine.keys.set(key, true);
      this.#endOfOnTime = machine.time + longestOnTime;
      if (this.#isOffWithoutInterrupts) {
        // No interrupt can come. The key wakes the program, which then reads the keys itself.
        this.#nextChangeTime = machine.time + pressTime;
      } else {
        this.#unservedKey = key;
      }
    } else if (!this.#droppedKeys.delete(key)) {
      machine.keys.set(key, false);
      this.waitAfterRelease();
    }
  }

  /** The calculator is off, and an interrupt that is still in service keeps those of the keys away. */
  get #isOffWithoutInterrupts(): boolean {
    return this.#machine.isSwitchedOff && this.#machine.processor.isInInterrupt;
  }

  /** The program sleeps and does not look at this key, for example while the calculator is off. */
  #isIgnored(key: Hp48gxKey): boolean {
    const processor = this.#machine.processor;
    return processor.isAsleep && !KeyMatrix.isSelected(key, processor.out);
  }
}
