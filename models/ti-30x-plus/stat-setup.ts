import type { Row } from './items';
import type { Rational } from './rational';
import type { Regression } from './regression';
import { Statistics } from './statistics';
import type { Ti30xResult } from './ti30x-result';

/** A row of the setup screen: what is chosen, its items, and the one that is set, counted from 0. */
export interface SetupRow {
  /** x or y before the label, or nothing. */
  readonly variable: string;
  readonly label: string;
  readonly items: readonly string[];
  readonly setItem: number;
}

const lists = ['L1', 'L2', 'L3'];
const frequencies = ['ONE', ...lists];

/** Where the equation of a regression goes (p. 30, 40). */
const functions = ['NO', 'f(x)', 'g(x)'];

/**
 * The setup screen of 1-VAR STATS, of 2-VAR STATS, or of a regression: the lists that are set, and the chosen place (p. 35
 * to 40). It knows no keys and no dots. Each one opens with the default lists.
 */
export class StatSetup {
  readonly #hasTwoVariables: boolean;
  readonly #regression: Regression | null;

  /** The rows of the lists, FREQ last; behind them, a regression has RegEQ→. */
  readonly #listRows: number;
  readonly #rows: SetupRow[];
  #row = 0;
  #item: number;

  /** @param calculation The regression (p. 39, 40), or whether the statistics have two variables. */
  constructor(calculation: Regression | boolean) {
    this.#regression = typeof calculation === 'boolean' ? null : calculation;
    this.#hasTwoVariables = calculation !== false;
    const frequency: SetupRow = { variable: '', label: 'FREQ:', items: frequencies, setItem: 0 };
    this.#rows = this.#hasTwoVariables
      ? [
        { variable: 'x', label: 'DATA:', items: lists, setItem: 0 },
        { variable: 'y', label: 'DATA:', items: lists, setItem: 1 },
        frequency,
      ]
      : [{ variable: '', label: 'DATA:', items: lists, setItem: 0 }, frequency];
    this.#listRows = this.#rows.length;
    this.#item = this.#rows[0]!.setItem;
    if (this.#regression !== null) {
      this.#rows.push({ variable: '', label: 'RegEQ→:', items: functions, setItem: 0 });
    }
  }

  /** Null for a regression, whose screen has no room for a title. */
  get title(): string | null {
    return this.#regression !== null ? null : this.#hasTwoVariables ? '2-VAR STATS' : '1-VAR STATS';
  }

  /** The equation of a regression, which stands beside CALC (p. 39, 40); else null. */
  get equation(): string | null {
    return this.#regression?.equation ?? null;
  }

  get rows(): readonly SetupRow[] {
    return this.#rows;
  }

  /** The chosen row, counted from 0; behind the last one stands CALC. */
  get row(): number {
    return this.#row;
  }

  /** The chosen item of this row; 0 on CALC. */
  get item(): number {
    return this.#item;
  }

  get isOnCalc(): boolean {
    return this.#row === this.#rows.length;
  }

  /** The function that RegEQ→ names, counted from 0; null for NO and without a regression. */
  get target(): number | null {
    const item = this.#rows.at(-1)!.setItem;
    return this.#regression !== null && item > 0 ? item - 1 : null;
  }

  /**
   * The title of StatVars after the calculation: `1-Var:L1,1` or `ab^x:L1,L2,1`, with 1 for ONE (p. 35, 38, 40).
   */
  get resultTitle(): string {
    const names = this.#rows.slice(0, this.#listRows).map((row) => row.items[row.setItem]!);
    return `${this.#regression?.title ?? (this.#hasTwoVariables ? '2-Var' : '1-Var')}:`
      + names.map((name) => (name === 'ONE' ? '1' : name)).join(',');
  }

  moveLeft(): void {
    this.#item = Math.max(this.#item - 1, 0);
  }

  moveRight(): void {
    this.#item = this.isOnCalc ? 0 : Math.min(this.#item + 1, this.#rows[this.#row]!.items.length - 1);
  }

  moveUp(): void {
    this.#moveTo(this.#row - 1);
  }

  moveDown(): void {
    this.#moveTo(this.#row + 1);
  }

  /** enter on an item sets it and goes to the next row (p. 37). */
  set(): void {
    this.#rows[this.#row] = { ...this.#rows[this.#row]!, setItem: this.#item };
    this.moveDown();
  }

  /**
   * The statistics of the lists that are set.
   * @param elements L1, L2, and L3.
   * @throws Ti30xException The lists cannot be calculated.
   */
  calculate(elements: readonly (readonly Ti30xResult[])[]): Statistics {
    // A root or a multiple of π counts with its 13 digits.
    const numbersOf = (list: number): Rational[] => elements[list]!.map((element) => element.answer.number);
    const frequencyItem = this.#rows[this.#listRows - 1]!.setItem;
    const counts = frequencyItem > 0 ? numbersOf(frequencyItem - 1) : null;
    const first = numbersOf(this.#rows[0]!.setItem);
    if (this.#regression !== null) {
      return Statistics.ofRegression(this.#regression, first, numbersOf(this.#rows[1]!.setItem), counts);
    }

    return this.#hasTwoVariables
      ? Statistics.ofTwo(first, numbersOf(this.#rows[1]!.setItem), counts)
      : Statistics.ofOne(first, counts);
  }

  /** The equation of the regression with the coefficients of its values, for the function of RegEQ→. */
  write(statistics: Statistics): Row {
    const regression = this.#regression!;
    return regression.write(regression.coefficients.map((name) => Statistics.valueOf(statistics, name).number));
  }

  /** A row is entered on its set item; a step out of the rows stays where it is (own choice). */
  #moveTo(row: number): void {
    if (row >= 0 && row <= this.#rows.length) {
      this.#row = row;
      this.#item = this.isOnCalc ? 0 : this.#rows[row]!.setItem;
    }
  }
}
