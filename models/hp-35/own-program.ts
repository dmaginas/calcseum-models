import { Hp35Rom } from './rom';

/** Helpers for the tests: programs of our own for the processor. The words are from hp35-processor.md, Instructions. */

export const fields = {
  P: 0b000, mantissa: 0b001, X: 0b010, W: 0b011, WP: 0b100, MS: 0b101, XS: 0b110, S: 0b111,
} as const;

/** Arithmetic operations. */
export const clearC = 0b00110;
export const copyAToB = 0b01001;
export const copyCToA = 0b01100;
export const increaseC = 0b01111;
export const exchangeBAndC = 0b10001;
export const shiftALeft = 0b01000;
export const increaseA = 0b11111;

/** Instructions without a parameter. */
export const noOperation = 0;
export const clearStatus = 0b0000_11_0100;
export const decreasePointer = 0b01_1100;
export const increasePointer = 0b11_1100;
export const toggleDisplay = 0b10_1000;
export const exchangeCAndM = 0b0010_10_1000;
export const stackUp = 0b0100_10_1000;
export const stackDown = 0b0110_10_1000;
export const displayOff = 0b1000_10_1000;
export const copyMToC = 0b1010_10_1000;
export const rotateDown = 0b1100_10_1000;
export const clearRegisters = 0b1110_10_1000;
export const returnToCaller = 0b01_10000;
export const goToKey = 0b1_10_10000;

export const call = (address: number) => (address << 2) | 0b01;
export const goToIfNoCarry = (address: number) => (address << 2) | 0b11;
export const calculate = (operation: number, field: number) => (operation << 5) | (field << 2) | 0b10;
export const setStatus = (bit: number) => (bit << 6) | 0b00_0100;
export const testStatus = (bit: number) => (bit << 6) | 0b01_0100;
export const resetStatus = (bit: number) => (bit << 6) | 0b10_0100;
export const setPointer = (digit: number) => (digit << 6) | 0b00_1100;
export const testPointer = (digit: number) => (digit << 6) | 0b10_1100;
export const loadDigit = (digit: number) => (digit << 6) | 0b01_1000;
export const selectBank = (bank: number) => (bank << 7) | 0b1_0000;

export class OwnProgram {
  readonly #words = new Array<number>(Hp35Rom.size).fill(noOperation);
  #next = 0;

  /** The address in the bank where the next word goes. */
  get here(): number {
    return this.#next % Hp35Rom.bankSize;
  }

  at(bank: number, address: number): this {
    this.#next = bank * Hp35Rom.bankSize + address;
    return this;
  }

  add(...words: number[]): this {
    for (const word of words) {
      this.#words[this.#next++] = word;
    }

    return this;
  }

  /** Does nothing for this number of instructions. */
  wait(instructions: number): this {
    return this.add(...new Array<number>(instructions).fill(noOperation));
  }

  /** Loads 14 digits, the sign of the mantissa first. The pointer stands at 15 then. */
  loadC(digits: string): this {
    return this.add(setPointer(13), ...Array.from(digits, (digit) => loadDigit(Number(digit))));
  }

  /** Loads the registers A, B, and C of the arithmetic operations. */
  load(a: string, b: string, c: string): this {
    return this.loadC(b).add(calculate(exchangeBAndC, fields.W)).loadC(a).add(calculate(copyCToA, fields.W)).loadC(c);
  }

  /** Stays at this address. */
  stop(): this {
    return this.add(goToIfNoCarry(this.here));
  }

  toRom(): Hp35Rom {
    return new Hp35Rom(this.#words);
  }

  /** The lines of a ROM file (hp35-processor.md, ROM file). */
  toLines(): string[] {
    const toOctal = (number: number) => number.toString(8).padStart(4, '0');
    return this.#words.map((word, i) => `${toOctal(i)}:${toOctal(word)}`);
  }
}

/**
 * Writes the keys 1, 2, and 3 from the right into the ten digits of the display. After the key 3, the program
 * is busy for about half a second. It serves a key once and waits until the key is up.
 */
export function createKeyRecorder(): OwnProgram {
  const waitForRelease = 101;
  const waitForKey = 105;
  const program = new OwnProgram()
    .add(goToIfNoCarry(100))
    // The three keys have the octal codes 34, 33, and 32.
    .at(0, 0o32).add(goToIfNoCarry(130), goToIfNoCarry(120), goToIfNoCarry(110))
    .at(0, 100).add(toggleDisplay)
    .add(resetStatus(0), testStatus(0), goToIfNoCarry(waitForKey), goToIfNoCarry(waitForRelease))
    .add(testStatus(0), goToIfNoCarry(waitForKey), goToKey);
  for (const [address, digit] of [[110, 1], [120, 2], [130, 3]] as const) {
    program.at(0, address).add(calculate(shiftALeft, fields.mantissa), setPointer(3));
    for (let i = 0; i < digit; i++) {
      program.add(calculate(increaseA, fields.P));
    }

    program.add(goToIfNoCarry(digit < 3 ? waitForRelease : 140));
  }

  // 1000 times two instructions, until the three digits of X in C are zero again.
  return program.at(0, 140).add(calculate(increaseC, fields.X), goToIfNoCarry(140), goToIfNoCarry(waitForRelease));
}

/** Switches the display on and then counts every second instruction. It needs `delay` more instructions before. */
export function createCounter(delay = 0): OwnProgram {
  const program = new OwnProgram().add(toggleDisplay).wait(delay);
  const loop = program.here;
  return program.add(calculate(increaseA, fields.mantissa), goToIfNoCarry(loop));
}
