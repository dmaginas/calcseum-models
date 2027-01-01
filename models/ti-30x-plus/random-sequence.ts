/**
 * The random numbers of the calculator (section Random numbers of ti30x-behaviour.md): each one is 40014 times the one
 * before it modulo 2147483563, the first generator of L'Ecuyer (1988). After the start 5 it gives the two numbers that
 * p. 43 prints. It has no random source of its own (INV-3): whoever creates it gives the start.
 */
export class RandomSequence {
  /** Every number is above 0 and below this one. */
  static readonly modulus = 2_147_483_563;

  /** The start in place of 0, from which only 0 would follow (own choice). */
  static readonly defaultStart = 12_345;

  static readonly #multiplier = 40_014;

  #state: number = RandomSequence.defaultStart;

  /** @param start A whole number of 0 or more. */
  constructor(start: bigint | number) {
    this.restart(start);
  }

  /** The last number, or the start; a sequence that starts here goes on in the same way. */
  get state(): number {
    return this.#state;
  }

  /** Starts again at a whole number of 0 or more, which counts modulo `modulus` (p. 42, own choice). */
  restart(start: bigint | number): void {
    if (start < 0) {
      throw new RangeError(`The start ${start} is below 0`);
    }

    this.#state = Number(BigInt(start) % BigInt(RandomSequence.modulus)) || RandomSequence.defaultStart;
  }

  /** The next number, from 1 to `modulus` − 1. */
  next(): number {
    this.#state = RandomSequence.#multiplier * this.#state % RandomSequence.modulus;
    return this.#state;
  }
}
