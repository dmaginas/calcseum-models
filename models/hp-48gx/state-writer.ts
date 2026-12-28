/** Writes the values of the kept state as BinaryWriter of C# does: the lowest byte first, a boolean as one byte. */
export class StateWriter {
  #bytes = new Uint8Array(1 << 18);
  #view = new DataView(this.#bytes.buffer);
  #length = 0;

  byte(value: number): void {
    const place = this.#reserve(1);
    this.#view.setUint8(place, value);
  }

  boolean(value: boolean): void {
    this.byte(value ? 1 : 0);
  }

  int32(value: number): void {
    const place = this.#reserve(4);
    this.#view.setInt32(place, value, true);
  }

  uint32(value: number): void {
    const place = this.#reserve(4);
    this.#view.setUint32(place, value, true);
  }

  /** A whole number, exact up to 2^53, or a `bigint`. */
  int64(value: number | bigint): void {
    const place = this.#reserve(8);
    this.#view.setBigInt64(place, BigInt(value), true);
  }

  uint64(value: bigint): void {
    const place = this.#reserve(8);
    this.#view.setBigUint64(place, value, true);
  }

  bytes(values: Uint8Array): void {
    const place = this.#reserve(values.length);
    this.#bytes.set(values, place);
  }

  /** Everything that was written. */
  toBytes(): Uint8Array<ArrayBuffer> {
    return this.#bytes.slice(0, this.#length);
  }

  /** The place of the next value. It can replace the array, so call it before the array is used. */
  #reserve(length: number): number {
    const place = this.#length;
    this.#length += length;
    if (this.#length > this.#bytes.length) {
      const larger = new Uint8Array(2 * this.#length);
      larger.set(this.#bytes);
      this.#bytes = larger;
      this.#view = new DataView(larger.buffer);
    }

    return place;
  }
}
