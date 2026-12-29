import { ArithmeticError } from './arithmetic-error';
import * as functions from './cfx400-functions';
import { Cfx400Number } from './cfx400-number';
import type { AngleUnit, Cfx400Display } from './display';
import { type Cfx400Key, digitOf } from './key';
import { findKeyFunction, type KeyFunction, type NumberFunction, type Operation } from './key-function';
import { NumberEntry } from './number-entry';
import { formatSexagesimal, toDecimal } from './sexagesimal';

/** "Up to 12 pairs of parentheses nestable in 4 levels" (p. 9, decided 2026-12-28). */
const maxOpenBrackets = 4;
const maxBracketsInCalculation = 12;

const hundred = Cfx400Number.fromInteger(100n);

/** xʸ and x^(1/y) before × ÷, these before + − (decided 2026-12-28). */
const priorities: Record<Operation, number> = { Add: 1, Subtract: 1, Multiply: 2, Divide: 2, Power: 3, Root: 3 };

const operations: Record<Operation, (first: Cfx400Number, second: Cfx400Number) => Cfx400Number> = {
  Add: (first, second) => first.add(second),
  Subtract: (first, second) => first.subtract(second),
  Multiply: (first, second) => first.multiply(second),
  Divide: (first, second) => first.divide(second),
  Power: functions.power,
  Root: functions.root,
};

const numberFunctions: Record<NumberFunction, (x: Cfx400Number, unit: AngleUnit) => Cfx400Number> = {
  Reciprocal: functions.reciprocal,
  Factorial: functions.factorial,
  SquareRoot: functions.squareRoot,
  Square: functions.square,
  CommonLogarithm: functions.commonLogarithm,
  PowerOfTen: functions.powerOfTenOf,
  NaturalLogarithm: functions.naturalLogarithm,
  Exponential: functions.exponential,
  Sine: functions.sine,
  ArcSine: functions.arcSine,
  Cosine: functions.cosine,
  ArcCosine: functions.arcCosine,
  Tangent: functions.tangent,
  ArcTangent: functions.arcTangent,
};

interface Pending {
  readonly operand: Cfx400Number;
  readonly operation: Operation;
}

/**
 * The scientific calculator of the CFX-400, without a page, a clock, or a sound. The behaviour and its sources are in
 * cfx400-behaviour.md, section Calculator.
 */
export class Cfx400Calculator {
  /**
   * The operations that wait for their second number, one list for each open bracket and one outside. In each list, each
   * operation comes before the others: a lower one was calculated when it came.
   */
  #levels: Pending[][] = [[]];

  /** The number in the display, unless the user is typing one. */
  #number = Cfx400Number.zero;

  #entry: NumberEntry | undefined;

  /** The number in the display is the first number of the last operation, which came directly before. */
  #isOperand = false;

  /** The text of °′″ ←, until a key changes the number. */
  #sexagesimal: string | undefined;

  /** The brackets opened since the calculation began. */
  #bracketCount = 0;

  /** The operation that was pressed twice, and its constant: the number before it. */
  #constant: Pending | undefined;

  /** Directly after `a × b %`: a, for the next + or −. */
  #percentBase: Cfx400Number | undefined;

  /** What °′″ → has taken so far, minutes only after two parts; undefined when the next press takes degrees. */
  #sexagesimalParts: { readonly degrees: Cfx400Number; readonly minutes?: Cfx400Number } | undefined;

  /** A number was typed since the last °′″ →. */
  #isNextPartTyped = false;

  #memory: Cfx400Number;
  #unit: AngleUnit;
  #position: 'Home' | 'F1' | 'F2' = 'Home';
  #isError = false;
  #isCleared = true;

  /** A calculator with the memory and the angle unit that the watch has kept. */
  constructor(memory = Cfx400Number.zero, unit: AngleUnit = 'Deg') {
    this.#memory = memory;
    this.#unit = unit;
  }

  /**
   * The display is cleared: at the start and after C, until a key other than L or A that does something. Then C goes to the
   * next mode (p. 7); the watch decides that, and this calculator only clears.
   */
  get isCleared(): boolean {
    return this.#isCleared;
  }

  /** The memory, which the watch keeps. */
  get memory(): Cfx400Number {
    return this.#memory;
  }

  /** The angle unit, which the watch keeps. */
  get unit(): AngleUnit {
    return this.#unit;
  }

  get display(): Cfx400Display {
    const { digits, exponent } = this.#isError ? { digits: '0.', exponent: '' }
      : this.#entry ? this.#entry.text
      : this.#sexagesimal !== undefined ? { digits: this.#sexagesimal, exponent: '' }
      : this.#number.format();
    return {
      digits,
      exponent,
      isError: this.#isError,
      hasMemory: !this.#memory.isZero,
      hasConstant: this.#constant !== undefined,
      unit: this.#unit,
      position: this.#position,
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
        this.#position = this.#position === 'F1' ? 'Home' : 'F1';
        return;
      case 'A':
        this.#position = this.#position === 'F2' ? 'Home' : 'F2';
        return;
      case 'C':
        this.#clear();
        return;
      case 'B':
        this.#isCleared = false;
        this.#position = 'Home';
        this.#clearEntry();
        return;
    }

    const keyFunction = findKeyFunction(key, this.#position);
    this.#position = 'Home';
    if (this.#doesNothing(keyFunction)) {
      return;
    }

    this.#isCleared = false;
    try {
      this.#run(keyFunction, digitOf(key) ?? 0);
    } catch (error) {
      if (!(error instanceof ArithmeticError)) {
        throw error;
      }

      this.#isError = true;
    }
  }

  /** C clears all but the memory and the angle unit, and ends an error. */
  #clear(): void {
    this.#levels = [[]];
    this.#bracketCount = 0;
    this.#constant = undefined;
    this.#percentBase = undefined;
    this.#sexagesimalParts = undefined;
    this.#position = 'Home';
    this.#isError = false;
    this.#isCleared = true;
    this.#show(Cfx400Number.zero);
  }

  /** B: the number being typed starts again from 0; the calculation stays. */
  #clearEntry(): void {
    this.#startEntry(new NumberEntry());
    this.#percentBase = undefined;
  }

  /** ) without an open bracket does nothing (decided 2026-12-28), and so does % outside a × b or a ÷ b. */
  #doesNothing(keyFunction: KeyFunction): boolean {
    switch (keyFunction) {
      case 'CloseBracket':
        return this.#levels.length === 1;
      case 'Percent': {
        const [first, ...others] = this.#levels[0]!;
        const isProduct = first?.operation === 'Multiply' || first?.operation === 'Divide';
        return this.#levels.length > 1 || others.length > 0 || !isProduct || this.#isOperand;
      }

      default:
        return false;
    }
  }

  #run(keyFunction: KeyFunction, digit: number): void {
    const percentBase = this.#percentBase;
    this.#percentBase = undefined;
    let keepsParts = false;
    switch (keyFunction) {
      case 'Digit':
        this.#openEntry().appendDigit(digit);
        keepsParts = true;
        break;
      case 'Point':
        this.#openEntry().appendPoint();
        keepsParts = true;
        break;
      case 'Exponent':
        if (this.#entry) {
          this.#entry.startExponent();
        } else {
          this.#startEntry(NumberEntry.startWithExponent());
        }

        keepsParts = true;
        break;
      case 'ChangeSign':
        if (this.#entry) {
          this.#entry.changeSign();
          keepsParts = true;
        } else {
          this.#show(this.#number.negate());
        }

        break;
      case 'Add':
      case 'Subtract':
        if (percentBase) {
          // a × b % +: a plus its share, a × b % −: a minus it.
          this.#show(operations[keyFunction](percentBase, this.#number));
        } else {
          this.#pressOperation(keyFunction);
        }

        break;
      case 'Multiply':
      case 'Divide':
      case 'Power':
      case 'Root':
        this.#pressOperation(keyFunction);
        break;
      case 'Equals':
        this.#finish();
        break;
      case 'OpenBracket':
        this.#openBracket();
        break;
      case 'CloseBracket':
        this.#show(this.#closeLevel());
        break;
      case 'Percent':
        this.#takePercent();
        break;
      case 'MemoryRecall':
        this.#show(this.#memory);
        break;
      case 'Pi':
        this.#show(functions.pi);
        break;
      case 'MemoryIn':
        this.#finishForMemory();
        this.#memory = this.#number;
        break;
      case 'MemoryAdd':
        this.#finishForMemory();
        this.#memory = this.#memory.add(this.#number);
        break;
      case 'MemorySubtract':
        this.#finishForMemory();
        this.#memory = this.#memory.subtract(this.#number);
        break;
      case 'Degrees':
      case 'Radians':
      case 'Grads':
        // Only the unit changes; the number, an entry, and the text of °′″ ← stay.
        this.#unit = keyFunction === 'Degrees' ? 'Deg' : keyFunction === 'Radians' ? 'Rad' : 'Gra';
        this.#percentBase = percentBase;
        return;
      case 'ToDecimal':
        this.#toDecimal();
        keepsParts = true;
        break;
      case 'ToSexagesimal': {
        const shown = this.#takeNumber();
        const text = formatSexagesimal(shown);
        this.#show(shown);
        this.#sexagesimal = text;
        break;
      }

      default:
        this.#show(numberFunctions[keyFunction](this.#takeNumber(), this.#unit));
        break;
    }

    if (!keepsParts) {
      this.#sexagesimalParts = undefined;
    }
  }

  #openEntry(): NumberEntry {
    return this.#entry ?? this.#startEntry(new NumberEntry());
  }

  #startEntry(entry: NumberEntry): NumberEntry {
    this.#entry = entry;
    this.#isOperand = false;
    this.#sexagesimal = undefined;
    this.#isNextPartTyped = this.#sexagesimalParts !== undefined;
    return entry;
  }

  /** A result, or a number that a key brings: a digit after it starts a new number. */
  #show(number: Cfx400Number): void {
    this.#number = number;
    this.#entry = undefined;
    this.#isOperand = false;
    this.#sexagesimal = undefined;
  }

  /**
   * The number in the display, as the user typed it or as it is.
   * @throws OverflowError The typed number is 10^100 or larger.
   */
  #takeNumber(): Cfx400Number {
    if (this.#entry) {
      this.#number = this.#entry.value;
      this.#entry = undefined;
    }

    return this.#number;
  }

  get #level(): Pending[] {
    return this.#levels.at(-1)!;
  }

  /** The second number of the last operation. Directly after an operation key, it drops the operation (own choice). */
  #takeOperand(): Cfx400Number {
    if (!this.#isOperand) {
      return this.#takeNumber();
    }

    this.#isOperand = false;
    return this.#level.pop()!.operand;
  }

  /**
   * + − × ÷ xʸ x^(1/y). Another operation key directly after one replaces it, the same of + − × ÷ twice gives the constant
   * (decided 2026-12-28); but only while no other operation waits and no bracket is open (own choice).
   */
  #pressOperation(operation: Operation): void {
    const hadConstant = this.#constant !== undefined;
    this.#constant = undefined; // Another operation key ends the constant.
    if (!this.#isOperand) {
      this.#push(operation, this.#takeNumber());
      return;
    }

    const last = this.#level.pop()!;
    if (last.operation === operation && priorities[operation] < priorities.Power && !hadConstant
      && this.#levels.length === 1 && this.#level.length === 0) {
      this.#constant = last;
      this.#show(last.operand);
      return;
    }

    this.#push(operation, last.operand);
  }

  /** Calculates the waiting operations that come first, from the last one, and lets this one wait. */
  #push(operation: Operation, number: Cfx400Number): void {
    const level = this.#level;
    while (level.length > 0 && priorities[level.at(-1)!.operation] >= priorities[operation]) {
      const last = level.at(-1)!;
      number = operations[last.operation](last.operand, number);
      level.pop();
    }

    level.push({ operand: number, operation });
    this.#show(number);
    this.#isOperand = true;
  }

  /** =: with a constant, the number shown and the constant; else all waiting operations, and = closes the brackets. */
  #finish(): void {
    this.#bracketCount = 0; // A new calculation begins, also after a constant.
    if (this.#constant) {
      const { operation, operand } = this.#constant;
      this.#show(operations[operation](this.#takeNumber(), operand));
      return;
    }

    let number = this.#closeLevel();
    while (this.#levels.length > 1 || this.#level.length > 0) {
      number = this.#closeLevel();
    }

    this.#show(number);
  }

  /** Calculates the operations of the innermost level, and closes its bracket. */
  #closeLevel(): Cfx400Number {
    let number = this.#takeOperand();
    for (const { operand, operation } of this.#level.toReversed()) {
      number = operations[operation](operand, number);
    }

    if (this.#levels.length > 1) {
      this.#levels.pop();
    } else {
      this.#levels = [[]];
    }

    this.#number = number;
    return number;
  }

  /** A 5th open bracket and a 13th in one calculation are errors (own choice). A number before ( is dropped. */
  #openBracket(): void {
    if (this.#levels.length > maxOpenBrackets || this.#bracketCount === maxBracketsInCalculation) {
      throw new ArithmeticError('Too many brackets.');
    }

    this.#constant = undefined;
    this.#bracketCount++;
    this.#show(this.#takeNumber());
    this.#levels.push([]);
  }

  /** Min, M+, and M− finish an open calculation, like = (own choice). */
  #finishForMemory(): void {
    this.#bracketCount = 0;
    if (this.#levels.length > 1 || this.#level.length > 0 || (this.#constant && this.#entry)) {
      this.#finish();
    } else {
      this.#show(this.#takeNumber());
    }
  }

  /** a × b % shows a × b ÷ 100, a ÷ b % shows a ÷ b × 100 (own choice). */
  #takePercent(): void {
    const { operand: first, operation } = this.#level[0]!;
    const second = this.#takeNumber();
    this.#levels = [[]];
    if (operation === 'Multiply') {
      this.#show(first.multiply(second).divide(hundred));
      this.#percentBase = first;
    } else {
      this.#show(first.divide(second).multiply(hundred));
    }
  }

  /**
   * °′″ →: the number shown as degrees; after a newly typed number, as minutes, and then as seconds (decided 2026-12-28).
   * Each press shows the decimal value.
   */
  #toDecimal(): void {
    const number = this.#takeNumber();
    const parts = this.#isNextPartTyped ? this.#sexagesimalParts : undefined;
    this.#isNextPartTyped = false;
    if (!parts) {
      this.#sexagesimalParts = { degrees: number };
      this.#show(number);
    } else if (!parts.minutes) {
      this.#sexagesimalParts = { degrees: parts.degrees, minutes: number };
      this.#show(toDecimal(parts.degrees, number, Cfx400Number.zero));
    } else {
      this.#sexagesimalParts = undefined;
      this.#show(toDecimal(parts.degrees, parts.minutes, number));
    }
  }
}
