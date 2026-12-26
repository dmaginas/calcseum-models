/** The program of an HP-35: 3 banks of 256 words with 10 bits each (hp35-processor.md, Parts). */
export class Hp35Rom {
  static readonly banks = 3;
  static readonly bankSize = 256;
  static readonly size = Hp35Rom.banks * Hp35Rom.bankSize;
  static readonly largestWord = 0b11_1111_1111;

  readonly #words: readonly number[];

  constructor(words: readonly number[]) {
    const isWord = (word: number) => Number.isInteger(word) && word >= 0 && word <= Hp35Rom.largestWord;
    if (words.length !== Hp35Rom.size || !words.every(isWord)) {
      throw new RangeError(`A ROM has ${Hp35Rom.size} words with 10 bits each.`);
    }

    this.#words = [...words];
  }

  /** An instruction can select 8 banks. The missing ones contain only "no operation"; that is our own choice. */
  read(bank: number, address: number): number {
    return this.#words[bank * Hp35Rom.bankSize + address] ?? 0;
  }
}
