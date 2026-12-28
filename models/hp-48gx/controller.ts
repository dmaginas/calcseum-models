import type { StateReader } from './state-reader';
import type { StateWriter } from './state-writer';

/** The bits of the size and of the address that count. */
const valueMask = 0xff000;

/**
 * One of the controllers that a program can move (hp48gx-hardware.md, 1.4 and 1.5). It takes a size and then an address,
 * or only an address if its size is fixed.
 */
export class MemoryController {
  readonly #sizeIdentity: number;
  readonly #addressIdentity: number;
  readonly #fixedMask: number | undefined;

  // The last values stay after UNCNFG, because C=ID shows them.
  #mask: number;
  #base = 0;
  #hasSize: boolean;

  isConfigured = false;

  /**
   * @param sizeIdentity The low byte of C=ID while the controller waits for its size.
   * @param addressIdentity The low byte of C=ID while the controller waits for its address.
   * @param fixedMask The mask of a controller with a fixed size.
   */
  constructor(sizeIdentity: number, addressIdentity: number, fixedMask?: number) {
    this.#sizeIdentity = sizeIdentity;
    this.#addressIdentity = addressIdentity;
    this.#fixedMask = fixedMask;
    this.#mask = fixedMask ?? 0;
    this.#hasSize = fixedMask !== undefined;
  }

  get identity(): number {
    return this.#hasSize ? this.#base | this.#addressIdentity : this.#mask | this.#sizeIdentity;
  }

  /** Takes the value of CONFIG. */
  configure(value: number): void {
    if (!this.#hasSize) {
      this.#mask = value & valueMask;
      this.#hasSize = true;
      return;
    }

    this.#base = value & this.#mask;
    this.isConfigured = true;
  }

  unconfigure(): void {
    this.isConfigured = false;
    this.#hasSize = this.#fixedMask !== undefined;
  }

  save(writer: StateWriter): void {
    writer.int32(this.#mask);
    writer.int32(this.#base);
    writer.boolean(this.#hasSize);
    writer.boolean(this.isConfigured);
  }

  load(reader: StateReader): void {
    this.#mask = reader.int32();
    this.#base = reader.int32();
    this.#hasSize = reader.boolean();
    this.isConfigured = reader.boolean();
  }

  isSelected(address: number): boolean {
    return this.isConfigured && (address & this.#mask) === this.#base;
  }
}
