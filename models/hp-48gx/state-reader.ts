/** The content of a state is not what the engine writes: it ends too early, or it has a value that is not known. */
export class StateError extends Error {}

/** Reads the values that {@link StateWriter} wrote. If a value is missing, it throws a {@link StateError}. */
export class StateReader {
  readonly #bytes: Uint8Array;
  readonly #view: DataView;
  #place = 0;

  constructor(bytes: Uint8Array) {
    this.#bytes = bytes;
    this.#view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  get isAtEnd(): boolean {
    return this.#place === this.#bytes.length;
  }

  byte(): number {
    return this.#view.getUint8(this.#pass(1));
  }

  boolean(): boolean {
    return this.byte() !== 0;
  }

  int32(): number {
    return this.#view.getInt32(this.#pass(4), true);
  }

  uint32(): number {
    return this.#view.getUint32(this.#pass(4), true);
  }

  int64(): bigint {
    return this.#view.getBigInt64(this.#pass(8), true);
  }

  uint64(): bigint {
    return this.#view.getBigUint64(this.#pass(8), true);
  }

  bytes(length: number): Uint8Array {
    const place = this.#pass(length);
    return this.#bytes.subarray(place, place + length);
  }

  /** The place of the next value. */
  #pass(length: number): number {
    const place = this.#place;
    if (place + length > this.#bytes.length) {
      throw new StateError('The state ends too early.');
    }

    this.#place += length;
    return place;
  }
}
