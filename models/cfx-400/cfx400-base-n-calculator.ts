import { ArithmeticError, DivideByZeroError } from './arithmetic-error';
import type { Cfx400Display, NumberBase } from './display';
import type { Cfx400Key } from './key';
import { type BaseNFunction, type BaseNOperation, findBaseNFunction } from './key-function';

/** The display has 8 digits (decided 2026-12-28). */
const entryDigits = 8;
const decimalLimit = 99_999_999;

const radixes: Record<NumberBase, number> = { Dec: 10, Bin: 2, Oct: 8, Hex: 16 };

/** The bits of a number as two's complement (decided 2026-12-28, figure on p. 12). */
const bits = { Bin: 8, Oct: 24, Hex: 32 };

/** × ÷ before + −, these before AND, AND before OR and XOR (decided 2026-12-28). */
const priorities: Record<BaseNOperation, number> = {
  Or: 0, Xor: 0, And: 1, Add: 2, Subtract: 2, Multiply: 3, Divide: 3,
};

interface Pending {
  readonly operand: number;
  readonly operation: BaseNOperation;
}

/**
 * The base-n calculator of the CFX-400: integers in DEC, BIN, OCT, and HEX, the four operations, AND, OR, XOR, and NEG. No
 * page, no clock, no sound. The behaviour and its sources are in cfx400-behaviour.md, section Base-n calculator, and its
 * own choices under Base-n. A number has at most 32 bits, so a JavaScript number holds each one exactly.
 */
export class Cfx400BaseNCalculator {
  /** The operations that wait for their second number; each comes before the ones before it. */
  #pending: Pending[] = [];

  /** The number in the display, unless the user is typing one. */
  #number = 0;

  /** The digits being typed, read as an unsigned number of the base; undefined when no number is typed. */
  #entry: number | undefined;

  /** The number in the display is the first number of the last operation, which came directly before. */
  #isOperand = false;

  /** The operation that was pressed twice, and its constant: the number before it. */
  #constant: Pending | undefined;

  #base: NumberBase = 'Dec';
  #position: 'Home' | 'Inv' = 'Home';
  #isError = false;
  #isCleared = true;

  /**
   * The display is cleared: at the start and after C, until a key other than L or A, or than a key that does nothing. Then
   * C goes to the next mode; the watch decides that.
   */
  get isCleared(): boolean {
    return this.#isCleared;
  }

  /** No memory sign and no angle unit in base-n; the unit is not shown. */
  get display(): Cfx400Display {
    const number = this.#entry === undefined ? this.#number : toSigned(this.#entry, this.#base);
    return {
      digits: this.#isError ? '0.' : format(number, this.#base),
      exponent: '',
      isError: this.#isError,
      hasMemory: false,
      hasConstant: this.#constant !== undefined,
      unit: 'Deg',
      position: this.#position,
      base: this.#base,
      modeName: '',
      isAlarmOn: false,
      isSignalOn: false,
      isLit: false,
    };
  }

  press(key: Cfx400Key): void {
    if (this.#isError) {
      if (key === 'C') {
        this.#clear();
      }

      return;
    }

    switch (key) {
      case 'L':
        return; // L does nothing in base-n (decided 2026-12-28).
      case 'A':
        this.#position = this.#position === 'Inv' ? 'Home' : 'Inv';
        return;
      case 'C':
        this.#clear();
        return;
      case 'B':
        this.#isCleared = false;
        this.#position = 'Home';
        this.#entry = 0;
        this.#isOperand = false;
        return;
    }

    const keyFunction = findBaseNFunction(key, this.#position);
    if (keyFunction === 'None' || (typeof keyFunction === 'number' && keyFunction >= radixes[this.#base])) {
      return; // Nothing changes, not even the indicator (own choice).
    }

    this.#isCleared = false;
    this.#position = 'Home';
    try {
      this.#run(keyFunction);
    } catch (error) {
      if (!(error instanceof ArithmeticError)) {
        throw error;
      }

      this.#isError = true;
    }
  }

  /** C clears all but the base, and ends an error. */
  #clear(): void {
    this.#pending = [];
    this.#constant = undefined;
    this.#position = 'Home';
    this.#isError = false;
    this.#isCleared = true;
    this.#show(0);
  }

  #run(keyFunction: Exclude<BaseNFunction, 'None'>): void {
    if (typeof keyFunction === 'number') {
      this.#appendDigit(keyFunction);
      return;
    }

    switch (keyFunction) {
      case 'Equals':
        this.#finish();
        break;
      case 'Negate':
        // NEG is the negative of the number shown; after an operation key, it becomes the second number.
        this.#show(check(-this.#takeNumber(), this.#base));
        break;
      case 'Dec':
      case 'Bin':
      case 'Oct':
      case 'Hex':
        this.#changeBase(keyFunction);
        break;
      default:
        this.#pressOperation(keyFunction);
        break;
    }
  }

  /** Up to 8 digits of the base; leading zeros do not count. A digit after a result starts a new number. */
  #appendDigit(digit: number): void {
    if (this.#entry === undefined) {
      this.#entry = 0;
      this.#isOperand = false;
    }

    const radix = radixes[this.#base];
    const value = this.#entry * radix + digit;
    if (value < radix ** entryDigits) {
      this.#entry = value;
    }
  }

  /**
   * A base key converts the number shown, an entry or an operand, and ends the entry (own choice, after examples 2 and 4
   * on p. 12, p. 13). A number that does not fit the new base is an error, and the base stays.
   */
  #changeBase(target: NumberBase): void {
    const isOperand = this.#isOperand;
    const number = check(this.#takeNumber(), target);
    this.#base = target;
    this.#show(number);
    this.#isOperand = isOperand;
  }

  /** The number shown, as typed or as it is. */
  #takeNumber(): number {
    if (this.#entry !== undefined) {
      this.#number = check(toSigned(this.#entry, this.#base), this.#base);
      this.#entry = undefined;
    }

    return this.#number;
  }

  /** The second number of the last operation. Directly after an operation key, it drops the operation. */
  #takeOperand(): number {
    if (!this.#isOperand) {
      return this.#takeNumber();
    }

    this.#isOperand = false;
    return this.#pending.pop()!.operand;
  }

  #show(number: number): void {
    this.#number = number;
    this.#entry = undefined;
    this.#isOperand = false;
  }

  /**
   * As in the scientific mode: another operation key directly after one replaces it, and the same of + − × ÷ twice gives
   * the constant, but only while no other operation waits (decided 2026-12-28).
   */
  #pressOperation(operation: BaseNOperation): void {
    const hadConstant = this.#constant !== undefined;
    this.#constant = undefined; // Another operation key ends the constant.
    if (!this.#isOperand) {
      this.#push(operation, this.#takeNumber());
      return;
    }

    const last = this.#pending.pop()!;
    if (last.operation === operation && priorities[operation] >= priorities.Add && !hadConstant
      && this.#pending.length === 0) {
      this.#constant = last;
      this.#show(last.operand);
      return;
    }

    this.#push(operation, last.operand);
  }

  /** Calculates the waiting operations that come first, from the last one, and lets this one wait. */
  #push(operation: BaseNOperation, number: number): void {
    while (this.#pending.length > 0 && priorities[this.#pending.at(-1)!.operation] >= priorities[operation]) {
      number = this.#calculate(this.#pending.at(-1)!, number);
      this.#pending.pop();
    }

    this.#pending.push({ operand: number, operation });
    this.#show(number);
    this.#isOperand = true;
  }

  /** =: with a constant, the number shown and the constant; else all waiting operations. */
  #finish(): void {
    if (this.#constant) {
      const { operation, operand } = this.#constant;
      this.#show(this.#calculate({ operand: this.#takeNumber(), operation }, operand));
      return;
    }

    let number = this.#takeOperand();
    for (const pending of this.#pending.toReversed()) {
      number = this.#calculate(pending, number);
    }

    this.#pending = [];
    this.#show(number);
  }

  /**
   * Division cuts toward zero; the logical operations work on the two's complement (own choice). A product beyond 2^53 is
   * not exact, but far outside of each range.
   * @throws ArithmeticError A division by zero, or a result outside the range of the base.
   */
  #calculate({ operand: first, operation }: Pending, second: number): number {
    return check(calculate(operation, first, second), this.#base);
  }
}

function calculate(operation: BaseNOperation, first: number, second: number): number {
  switch (operation) {
    case 'Add':
      return first + second;
    case 'Subtract':
      return first - second;
    case 'Multiply':
      return first * second;
    case 'Divide':
      if (second === 0) {
        throw new DivideByZeroError();
      }

      return Math.trunc(first / second);
    case 'And':
      return first & second;
    case 'Or':
      return first | second;
    case 'Xor':
      return first ^ second;
  }
}

/**
 * DEC: −99999999 to 99999999; HEX, OCT, BIN: 32, 24, 8 bits as two's complement (decided 2026-12-28, figure on p. 12).
 * @throws ArithmeticError The number is outside the range.
 */
function check(number: number, base: NumberBase): number {
  const [from, to] = base === 'Dec' ? [-decimalLimit, decimalLimit] : [-(2 ** (bits[base] - 1)), 2 ** (bits[base] - 1) - 1];
  if (number < from || number > to) {
    throw new ArithmeticError('Out of the range of the base.');
  }

  return number + 0; // JavaScript has a −0, for example as the negative of 0.
}

/** Typed digits with the highest bit set are a negative number, except in DEC. */
const toSigned = (digits: number, base: NumberBase): number =>
  base !== 'Dec' && digits >= 2 ** (bits[base] - 1) ? digits - 2 ** bits[base] : digits;

/**
 * With a minus sign in DEC, as the two's complement in the other bases, and with a point. The hex digits are those of a
 * seven-segment display, `A b C d E F` (decided 2026-12-28).
 */
function format(number: number, base: NumberBase): string {
  const digits = base !== 'Dec' && number < 0 ? number + 2 ** bits[base] : number;
  return `${digits.toString(radixes[base]).replace(/[acef]/g, (letter) => letter.toUpperCase())}.`;
}
