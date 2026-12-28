import { findChecksum, readNumber, writeNumber } from './checksum';
import type { Hp48gxMachine } from './machine';
import { HardwareRegisters } from './registers';
import type { StateReader } from './state-reader';
import type { StateWriter } from './state-writer';

// Places in the RAM: the time of the next event of TIMER2, its CRC, and the time of the automatic switch-off.
const eventPlace = 0x58;
const checksumPlace = 0x65;
const switchOffPlace = 0x69;
const timeLength = 13;
const checksumLength = 4;

/** TIMER2 comes to its event after these steps, so that the program looks at its alarms. */
const stepsToEvent = 16;

const latestTime = 2 ** (4 * timeLength) - 1;

/** Times are counted in ticks of 100 ns, as in the C# engine, so that both round alike. */
export const ticksPerMillisecond = 10_000n;
export const ticksPerSecond = 10_000_000n;

/** The clock of the program begins with the year 0: 1970-01-01 is its day 719528 (hp48gx-hardware.md, 6.1). */
const ticksBefore1970 = 719_528n * 86_400n * ticksPerSecond;

/** Milliseconds as whole ticks. */
export function toTicks(milliseconds: number): bigint {
  return BigInt(Math.round(milliseconds * Number(ticksPerMillisecond)));
}

/**
 * Sets the clock of the original program in its memory, as soon as the program sleeps (hp48gx-hardware.md, 6.1 and
 * 12.3). Until then the change waits. ClockSetting.cs of Calcseum is the reference.
 */
export class ClockSetting {
  readonly #machine: Hp48gxMachine;

  /** Whether a new time waits. Otherwise only a difference can wait. */
  #isNewTime = false;

  /** The new time minus the clock of the registers, or the difference, in steps of TIMER2. */
  #steps = 0;

  /** What is too short for a step, in ticks times steps of a second. It stays for the next change. */
  #remainder = 0n;

  constructor(machine: Hp48gxMachine) {
    this.#machine = machine;
  }

  get #eventTime(): Uint8Array {
    return this.#machine.ram.subarray(eventPlace, eventPlace + timeLength);
  }

  get #eventChecksum(): Uint8Array {
    return this.#machine.ram.subarray(checksumPlace, checksumPlace + checksumLength);
  }

  get #switchOffTime(): Uint8Array {
    return this.#machine.ram.subarray(switchOffPlace, switchOffPlace + timeLength);
  }

  /** Replaces everything that waits. The local time of the date counts, as on a clock on the wall. */
  set(local: Date): void {
    this.#isNewTime = true;
    this.#steps = -this.#machine.registers.clock;
    this.#remainder = 0n;
    const localMilliseconds = local.getTime() - local.getTimezoneOffset() * 60_000;
    this.#addTicks(toTicks(localMilliseconds) + ticksBefore1970);
  }

  /** Comes on top of what waits. It can be negative. */
  add(milliseconds: number): void {
    this.#addTicks(toTicks(milliseconds));
  }

  /** Makes the change that waits, if the program allows it now. */
  update(): void {
    if ((!this.#isNewTime && this.#steps === 0) || !this.#isPossible()) {
      return;
    }

    const registers = this.#machine.registers;
    // TIMER2 counts with its sign here.
    const before = readNumber(this.#eventTime) - (registers.timer2 | 0);
    const after = limit(this.#steps + (this.#isNewTime ? registers.clock : before));
    registers.timer2 = stepsToEvent;
    writeNumber(this.#eventTime, limit(after + stepsToEvent));
    writeNumber(this.#eventChecksum, findChecksum(this.#eventTime));

    // The time without a key goes on where it was.
    const switchOff = readNumber(this.#switchOffTime);
    if (switchOff !== 0) {
      writeNumber(this.#switchOffTime, limit(switchOff + after - before));
    }

    this.#isNewTime = false;
    this.#steps = 0;
  }

  /** Keeps a change that still waits. */
  save(writer: StateWriter): void {
    writer.boolean(this.#isNewTime);
    writer.int64(this.#steps);
    writer.int64(this.#remainder);
  }

  load(reader: StateReader): void {
    this.#isNewTime = reader.boolean();
    this.#steps = Number(reader.int64());
    this.#remainder = reader.int64();
  }

  #addTicks(ticks: bigint): void {
    // BigInt divides towards 0, as Int128.DivRem does.
    const total = ticks * BigInt(HardwareRegisters.stepsPerSecond) + this.#remainder;
    const steps = total / ticksPerSecond;
    this.#steps += Number(steps);
    this.#remainder = total - steps * ticksPerSecond;
  }

  /**
   * The program sleeps, its clock runs, and it has set a time already. An interrupt in service holds the change back,
   * but not while the calculator is off, because there it can last until ON.
   */
  #isPossible(): boolean {
    const machine = this.#machine;
    const processor = machine.processor;
    return ((processor.isAsleep && !processor.isInInterrupt) || machine.isSwitchedOff)
      && machine.registers.isTimer2Running
      && readNumber(this.#eventTime) !== 0
      && readNumber(this.#eventChecksum) === findChecksum(this.#eventTime);
  }
}

function limit(time: number): number {
  return Math.min(Math.max(time, 1), latestTime);
}
