import type { StateReader } from './state-reader';
import type { StateWriter } from './state-writer';

const request = 8;
const wake = 4;
const interrupt = 2;

/** TIMER1 or TIMER2 with its control nibble (hp48gx-hardware.md, 2.6). The event is the highest bit, not the value 0. */
export class HardwareTimer {
  readonly #range: number;
  readonly #highestBit: number;

  #control = 0;

  /** The timer woke the processor, and the next data transfer clears WKE. */
  #isWakeServed = false;

  /** Without a sign, below 2 to the power of the bits. */
  value = 0;

  constructor(bits: number) {
    this.#range = 2 ** bits;
    this.#highestBit = 2 ** (bits - 1);
  }

  /** The control nibble. SRQ cannot be written. */
  get control(): number {
    return this.#control | (this.isRequesting ? request : 0);
  }

  set control(value: number) {
    this.#control = value & ~request;
    this.#isWakeServed = false;
  }

  /** Bit 0: RUN of TIMER2, without a function in TIMER1. */
  get isBit0Set(): boolean {
    return (this.#control & 1) !== 0;
  }

  get isRequesting(): boolean {
    return this.#isHighestBitSet() && (this.#control & (wake | interrupt)) !== 0;
  }

  get isWaking(): boolean {
    return this.#isHighestBitSet() && (this.#control & wake) !== 0;
  }

  get isInterrupting(): boolean {
    return this.#isHighestBitSet() && (this.#control & interrupt) !== 0;
  }

  #isHighestBitSet(): boolean {
    return this.value >= this.#highestBit;
  }

  countDown(steps: number): void {
    const range = this.#range;
    this.value = (((this.value - steps) % range) + range) % range;
  }

  save(writer: StateWriter): void {
    writer.uint32(this.value);
    writer.int32(this.#control);
    writer.boolean(this.#isWakeServed);
  }

  load(reader: StateReader): void {
    this.value = reader.uint32();
    this.#control = reader.int32();
    this.#isWakeServed = reader.boolean();
  }

  /** The processor wakes up now. */
  markWake(): void {
    this.#isWakeServed = this.isWaking;
  }

  /** The processor finished an instruction that moved data. */
  finishTransfer(): void {
    if (this.#isWakeServed) {
      this.#control &= ~wake;
      this.#isWakeServed = false;
    }
  }
}
