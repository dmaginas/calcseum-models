import type { Mg880Key } from './key';
import {
  add, divide, divideToPercent, findChange, format, isZero, markUp, type Mg880Number, multiply, negate, positions, type Result,
  takePercent, trim, zero,
} from './number';
import { NumberEntry } from './number-entry';

type Operation = '+' | '-' | '×' | '÷';

/**
 * What the number in the display is:
 * - `finished`: a result, or the zero at the start.
 * - `entered`: typed, or called from the memory.
 * - `afterOperation`: the first number after an operation key, or the constant.
 * - `cleared`: the zero that C leaves in place of an entered number.
 */
type State = 'finished' | 'entered' | 'afterOperation' | 'cleared';

/** The calculator of the MG-880 (mg880-behaviour.md, Calculator). */
export class Mg880Calculator {
  /** The number in the display, unless the user is typing one. */
  #number = zero;

  #entry: NumberEntry | undefined;
  #state: State = 'finished';

  /** The operation that waits for its second number, and its first number. */
  #pending: { operation: Operation; first: Mg880Number } | undefined;

  /** The operation that was pressed twice, and its second number. */
  #constant: { operation: Operation; second: Mg880Number } | undefined;

  /** Directly after `a × b %` or `a + b %`: this operation and a, for the next + or −. */
  #percent: { operation: Operation; first: Mg880Number } | undefined;

  #memory = zero;
  #isError = false;

  /** Only AC ends an error. */
  get isError(): boolean {
    return this.#isError;
  }

  get hasConstant(): boolean {
    return this.#constant !== undefined;
  }

  get hasMemory(): boolean {
    return !isZero(this.#memory);
  }

  /**
   * The 8 positions, right-justified; the decimal point belongs to the digit before it. An error shows `E` in the first
   * position.
   */
  get display(): string {
    const length = positions + 1;
    const text = format(this.#entry?.value ?? this.#number);
    return this.#isError ? `E${text.padStart(length - 1)}` : text.padStart(length);
  }

  press(key: Exclude<Mg880Key, 'GAME'>): void {
    if (this.#isError && key !== 'AC') {
      return;
    }

    switch (key) {
      case '.':
        this.#openEntry().appendPoint();
        break;
      case '+':
      case '-':
      case '×':
      case '÷':
        this.#pressOperation(key);
        break;
      case '%':
        this.#takePercent();
        break;
      case '=':
        this.#finish();
        break;
      case 'MR':
        this.#show(this.#memory, 'entered');
        break;
      case 'M+':
      case 'M-':
        this.#changeMemory(key);
        break;
      case 'C':
        this.#clear();
        break;
      case 'AC':
        this.#clearCalculation();
        this.#memory = zero;
        this.#isError = false;
        break;
      default:
        this.#openEntry().appendDigit(Number(key));
    }
  }

  /** Clears everything but the memory. */
  #clearCalculation(): void {
    this.#pending = undefined;
    this.#constant = undefined;
    this.#show(zero, 'finished');
  }

  #openEntry(): NumberEntry {
    if (!this.#entry) {
      this.#show(zero, 'entered');
      this.#entry = new NumberEntry();
    }

    return this.#entry;
  }

  #show(number: Mg880Number, state: State): void {
    this.#number = number;
    this.#entry = undefined;
    this.#percent = undefined;
    this.#state = state;
  }

  #showResult({ number, isError }: Result): void {
    this.#show(number, 'finished');
    this.#isError = isError;
  }

  /** The number in the display, without the zeros at the end of an entry. */
  #takeNumber(): Mg880Number {
    return this.#entry ? trim(this.#entry.value) : this.#number;
  }

  #pressOperation(key: Operation): void {
    const pending = this.#pending;
    if (this.#percent && (key === '-' || (key === '+' && this.#percent.operation === '×'))) {
      this.#completePercent(key, this.#percent.operation, this.#percent.first);
    } else if (this.#constant) {
      if (this.#state === 'entered' || this.#state === 'finished') {
        this.#start(key, this.#takeNumber());
      } else if (key !== this.#constant.operation) {
        this.#start(key, this.#constant.second);
      }
    } else if (!pending) {
      this.#start(key, this.#takeNumber());
    } else if (this.#state === 'entered') {
      this.#showResult(calculate(pending.operation, pending.first, this.#takeNumber()));
      if (!this.#isError) {
        this.#start(key, this.#number);
      }
    } else if (this.#state === 'afterOperation' && key === pending.operation) {
      this.#constant = { operation: key, second: pending.first };
      this.#pending = undefined;
    } else {
      this.#start(key, pending.first);
    }
  }

  #start(operation: Operation, first: Mg880Number): void {
    this.#constant = undefined;
    this.#pending = { operation, first };
    this.#show(first, 'afterOperation');
  }

  #finish(): void {
    const pending = this.#pending;
    if (this.#constant) {
      this.#showResult(calculate(this.#constant.operation, this.#takeNumber(), this.#constant.second));
    } else if (!pending) {
      this.#show(this.#takeNumber(), 'finished');
    } else {
      this.#pending = undefined;
      if (this.#state === 'entered') {
        this.#showResult(calculate(pending.operation, pending.first, this.#takeNumber()));
      } else {
        this.#show(pending.first, 'finished');
      }
    }
  }

  #takePercent(): void {
    if (!this.#pending || this.#state !== 'entered') {
      return;
    }

    const { operation, first } = this.#pending;
    const calculatePercent = { '+': markUp, '-': findChange, '×': takePercent, '÷': divideToPercent }[operation];
    const result = calculatePercent(first, this.#takeNumber());
    this.#pending = undefined;
    this.#showResult(result);
    if (operation === '+' || operation === '×') {
      this.#percent = { operation, first };
    }
  }

  /**
   * `a × b % +` and `a × b % −` add the share to a or take it from a. `a + b % −` shows how much higher the price is
   * than a.
   */
  #completePercent(key: '+' | '-', operation: Operation, first: Mg880Number): void {
    this.#showResult(operation === '+' ? calculate(key, this.#number, first) : calculate(key, first, this.#number));
  }

  #changeMemory(key: 'M+' | 'M-'): void {
    // Without a new number, the constant has nothing to calculate: the result of = counts once.
    if (!this.#constant || this.#state === 'entered') {
      this.#finish();
    }

    if (this.#isError) {
      return;
    }

    const memory = calculate(key === 'M+' ? '+' : '-', this.#memory, this.#number);
    if (memory.isError) {
      this.#showResult(memory);
    } else {
      this.#memory = memory.number;
      this.#show(this.#number, 'finished');
    }
  }

  #clear(): void {
    if (this.#state === 'entered') {
      this.#show(zero, 'cleared');
    } else {
      this.#clearCalculation();
    }
  }
}

function calculate(operation: Operation, first: Mg880Number, second: Mg880Number): Result {
  switch (operation) {
    case '+':
      return add(first, second);
    case '-':
      return add(first, negate(second));
    case '×':
      return multiply(first, second);
    case '÷':
      return divide(first, second);
  }
}
