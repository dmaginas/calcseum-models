import { Hp35Rom } from './rom';

/** The number of digits of a register. Digit 0 is the lowest one. */
export const registerDigits = 14;

/** The pointer counts from 0 down to 15, although there are no digits 15 and 14. */
const pointerValues = 16;

const statusBits = 12;
const keyStatusBit = 0;

/**
 * What the keyboard has to know about an instruction: the program went to the address that is the key code, or it
 * asked for S0, and it was not set, so no key is down.
 */
export type KeyboardEvent = 'none' | 'key fetched' | 'no key found';

type Register = number[];

/** The digits from `high` down to `low`. */
interface Field {
  readonly high: number;
  readonly low: number;
}

const whole: Field = { high: registerDigits - 1, low: 0 };

const createRegister = (): Register => new Array<number>(registerDigits).fill(0);

const zero: readonly number[] = createRegister();

/**
 * The processor of the HP-35: each step executes one instruction. The instructions and their sources are in
 * `_bmad-output/epic-hp35-emulator/hp35-processor.md` of Calcseum.
 */
export class Hp35Processor {
  readonly #rom: Hp35Rom;

  readonly #a = createRegister();
  readonly #b = createRegister();
  readonly #c = createRegister();
  readonly #d = createRegister();
  readonly #e = createRegister();
  readonly #f = createRegister();
  readonly #m = createRegister();
  readonly #status = new Array<boolean>(statusBits).fill(false);

  #pointer = 0;
  #carry = false;
  #bank = 0;
  #address = 0;
  #returnAddress = 0;
  #isDisplayOn = false;

  #keyCode = 0;
  #isKeyDown = false;

  constructor(rom: Hp35Rom) {
    this.#rom = rom;
  }

  get a(): readonly number[] {
    return this.#a;
  }

  get b(): readonly number[] {
    return this.#b;
  }

  /** X of the stack. */
  get c(): readonly number[] {
    return this.#c;
  }

  /** Y of the stack. */
  get d(): readonly number[] {
    return this.#d;
  }

  /** Z of the stack. */
  get e(): readonly number[] {
    return this.#e;
  }

  /** T of the stack. */
  get f(): readonly number[] {
    return this.#f;
  }

  /** The memory of STO and RCL. */
  get m(): readonly number[] {
    return this.#m;
  }

  get status(): readonly boolean[] {
    return this.#status;
  }

  get pointer(): number {
    return this.#pointer;
  }

  get carry(): boolean {
    return this.#carry;
  }

  get bank(): number {
    return this.#bank;
  }

  /** The address of the next instruction in the bank. */
  get address(): number {
    return this.#address;
  }

  get returnAddress(): number {
    return this.#returnAddress;
  }

  get isDisplayOn(): boolean {
    return this.#isDisplayOn;
  }

  pressKey(code: number): void {
    this.#keyCode = code;
    this.#isKeyDown = true;
  }

  /** The code stays stored, and S0 stays set until the program resets it. */
  releaseKey(): void {
    this.#isKeyDown = false;
  }

  step(): KeyboardEvent {
    if (this.#isKeyDown) {
      this.#status[keyStatusBit] = true;
    }

    const word = this.#rom.read(this.#bank, this.#address);
    this.#address = (this.#address + 1) % Hp35Rom.bankSize;

    const hadCarry = this.#carry;
    this.#carry = false;
    switch (word & 0b11) {
      case 0b01:
        this.#returnAddress = this.#address;
        this.#address = word >> 2;
        return 'none';
      case 0b11:
        this.#address = hadCarry ? this.#address : word >> 2;
        return 'none';
      case 0b10:
        this.#calculate(word >> 5, this.#findField((word >> 2) & 0b111));
        return 'none';
      default:
        return this.#control(word);
    }
  }

  /** The instructions that end with 00. Words that hp35-processor.md does not list do nothing; that is our own choice. */
  #control(word: number): KeyboardEvent {
    const number = word >> 6;
    switch (word & 0b11_1111) {
      case 0b00_0100:
        this.#setStatus(number, true);
        break;
      case 0b01_0100:
        this.#carry = this.#status[number] ?? false;
        return number === keyStatusBit && !this.#carry ? 'no key found' : 'none';
      case 0b10_0100:
        this.#setStatus(number, false);
        break;
      case 0b11_0100:
        if (number === 0) {
          this.#status.fill(false);
        }

        break;
      case 0b00_1100:
        this.#pointer = number;
        break;
      case 0b10_1100:
        this.#carry = this.#pointer === number;
        break;
      case 0b01_1100:
        this.#decreasePointer();
        break;
      case 0b11_1100:
        this.#pointer = (this.#pointer + 1) % pointerValues;
        break;
      case 0b01_1000:
        if (this.#pointer < registerDigits) {
          this.#c[this.#pointer] = number;
        }

        this.#decreasePointer();
        break;
      case 0b10_1000:
      case 0b11_1000:
        this.#moveRegisters(number);
        break;
      case 0b01_0000:
        if ((number & 0b1) === 0) {
          this.#bank = word >> 7;
        } else if ((number & 0b10) !== 0) {
          this.#address = this.#keyCode;
          return 'key fetched';
        }

        break;
      case 0b11_0000:
        if ((number & 0b1) === 0) {
          this.#address = this.#returnAddress;
        }

        break;
    }

    return 'none';
  }

  #setStatus(number: number, value: boolean): void {
    if (number < statusBits) {
      this.#status[number] = value;
    }
  }

  #decreasePointer(): void {
    this.#pointer = (this.#pointer + pointerValues - 1) % pointerValues;
  }

  #moveRegisters(operation: number): void {
    switch (operation) {
      case 0b0000:
        this.#isDisplayOn = !this.#isDisplayOn;
        break;
      case 0b0010:
        exchange(this.#c, this.#m, whole);
        break;
      case 0b0100:
        copy(this.#e, this.#f, whole);
        copy(this.#d, this.#e, whole);
        copy(this.#c, this.#d, whole);
        break;
      case 0b0110:
        copy(this.#d, this.#a, whole);
        copy(this.#e, this.#d, whole);
        copy(this.#f, this.#e, whole);
        break;
      case 0b1000:
        this.#isDisplayOn = false;
        break;
      case 0b1010:
        copy(this.#m, this.#c, whole);
        break;
      case 0b1100:
        exchange(this.#c, this.#d, whole);
        exchange(this.#d, this.#e, whole);
        exchange(this.#e, this.#f, whole);
        break;
      case 0b1110:
        for (const register of [this.#a, this.#b, this.#c, this.#d, this.#e, this.#f, this.#m]) {
          register.fill(0);
        }

        break;
    }
  }

  /** The pointer can stand at 14 or 15, where no digit is: then P is empty, and WP is the whole register. */
  #findField(code: number): Field {
    switch (code) {
      case 0b000: return { high: Math.min(this.#pointer, whole.high), low: this.#pointer };
      case 0b001: return { high: 12, low: 3 };
      case 0b010: return { high: 2, low: 0 };
      case 0b011: return whole;
      case 0b100: return { high: Math.min(this.#pointer, whole.high), low: 0 };
      case 0b101: return { high: 13, low: 3 };
      case 0b110: return { high: 2, low: 2 };
      default: return { high: 13, low: 13 };
    }
  }

  #calculate(operation: number, field: Field): void {
    const [a, b, c] = [this.#a, this.#b, this.#c];
    switch (operation) {
      case 0b00000: this.#subtract(zero, b, undefined, field); break;
      case 0b00001: copy(zero, b, field); break;
      case 0b00010: this.#subtract(a, c, undefined, field); break;
      case 0b00011: this.#subtract(c, zero, undefined, field, 1); break;
      case 0b00100: copy(b, c, field); break;
      case 0b00101: this.#subtract(zero, c, c, field); break;
      case 0b00110: copy(zero, c, field); break;
      case 0b00111: this.#subtract(zero, c, c, field, 1); break;
      case 0b01000: shiftLeft(a, field); break;
      case 0b01001: copy(a, b, field); break;
      case 0b01010: this.#subtract(a, c, c, field); break;
      case 0b01011: this.#subtract(c, zero, c, field, 1); break;
      case 0b01100: copy(c, a, field); break;
      case 0b01101: this.#subtract(zero, c, undefined, field); break;
      case 0b01110: this.#add(a, c, c, field); break;
      case 0b01111: this.#add(c, zero, c, field, 1); break;
      case 0b10000: this.#subtract(a, b, undefined, field); break;
      case 0b10001: exchange(b, c, field); break;
      case 0b10010: shiftRight(c, field); break;
      case 0b10011: this.#subtract(a, zero, undefined, field, 1); break;
      case 0b10100: shiftRight(b, field); break;
      case 0b10101: this.#add(c, c, c, field); break;
      case 0b10110: shiftRight(a, field); break;
      case 0b10111: copy(zero, a, field); break;
      case 0b11000: this.#subtract(a, b, a, field); break;
      case 0b11001: exchange(a, b, field); break;
      case 0b11010: this.#subtract(a, c, a, field); break;
      case 0b11011: this.#subtract(a, zero, a, field, 1); break;
      case 0b11100: this.#add(a, b, a, field); break;
      case 0b11101: exchange(a, c, field); break;
      case 0b11110: this.#add(a, c, a, field); break;
      case 0b11111: this.#add(a, zero, a, field, 1); break;
    }
  }

  #add(left: readonly number[], right: readonly number[], target: Register, { high, low }: Field, carry = 0): void {
    for (let i = low; i <= high; i++) {
      const sum = left[i]! + right[i]! + carry;
      target[i] = sum % 10;
      carry = sum >= 10 ? 1 : 0;
    }

    this.#carry = carry === 1;
  }

  /** Without a target it only compares. */
  #subtract(
    left: readonly number[],
    right: readonly number[],
    target: Register | undefined,
    { high, low }: Field,
    borrow = 0,
  ): void {
    for (let i = low; i <= high; i++) {
      const difference = left[i]! - right[i]! - borrow;
      borrow = difference < 0 ? 1 : 0;
      if (target) {
        // A loaded digit can be above 9, so the difference can be below -10.
        target[i] = (difference + 20) % 10;
      }
    }

    this.#carry = borrow === 1;
  }
}

function copy(source: readonly number[], target: Register, { high, low }: Field): void {
  for (let i = low; i <= high; i++) {
    target[i] = source[i]!;
  }
}

function exchange(first: Register, second: Register, { high, low }: Field): void {
  for (let i = low; i <= high; i++) {
    const digit = first[i]!;
    first[i] = second[i]!;
    second[i] = digit;
  }
}

function shiftLeft(register: Register, { high, low }: Field): void {
  for (let i = high; i >= low; i--) {
    register[i] = i > low ? register[i - 1]! : 0;
  }
}

function shiftRight(register: Register, { high, low }: Field): void {
  for (let i = low; i <= high; i++) {
    register[i] = i < high ? register[i + 1]! : 0;
  }
}
