import * as Arithmetic from './arithmetic';
import { Rational } from './rational';
import { TermCount } from './series';
import { Ti30xException } from './ti30x-error';
import { Ti30xResult } from './ti30x-result';
import { Value } from './value';

/** A row of the table: its x, and the value of each column; null where a function has no value there, drawn as Error. */
export interface TableRow {
  /** Null for an empty row of `x = ?`, which has no values. */
  readonly x: Ti30xResult | null;
  readonly values: readonly (Ti30xResult | null)[];
}

const emptyRow: TableRow = { x: null, values: [] };

/** The value of a function, counted from 0, at an x. */
type ValueOf = (index: number, x: Value, terms: TermCount) => Ti30xResult | null;

/**
 * The open table (section Function table): its rows, and the highlighted cell. It knows no keys and no dots. A row that was
 * calculated keeps its values and their forms while the table is open, so that a random number does not change either.
 */
export class FunctionTable {
  /** The rows on the screen, and all rows of `x = ?` (p. 50). */
  static readonly rowsShown = 3;

  readonly columns: readonly number[];
  readonly #valueOf: ValueOf;

  /** The first x and the distance to the next one; null for `x = ?`. */
  readonly #auto: { readonly start: Value; readonly step: Value } | null;

  /**
   * The calculated rows by their number k, which is below 0 above Start. An x outside of the range of the calculator gives
   * null.
   */
  readonly #rows = new Map<number, TableRow | null>();
  #top = 0;
  #row = 0;
  #column = 0;

  /**
   * @param columns The functions of the columns, counted from 0.
   * @param valueOf The value of a function at an x; null if it has none there. All cells of one key press get the same count
   * of the terms.
   * @param auto Start and Step of Auto; null for `x = ?`, whose rows are empty at first.
   * @throws Ti30xException Break.
   */
  constructor(
    columns: readonly number[], valueOf: ValueOf, auto: { readonly start: Value; readonly step: Value } | null = null) {
    this.columns = columns;
    this.#valueOf = valueOf;
    this.#auto = auto;
    if (auto !== null) {
      this.#calculateShown(this.#top);
    }
  }

  /** The number of the first row shown. */
  get top(): number {
    return this.#top;
  }

  /** The number of the highlighted row. */
  get row(): number {
    return this.#row;
  }

  /** The highlighted column: 0 for x, then the functions. */
  get column(): number {
    return this.#column;
  }

  /** An x is highlighted that the user can type. */
  get canType(): boolean {
    return this.#auto === null && this.#column === 0;
  }

  /** The highlighted value or x; null for an empty cell and for Error. */
  get value(): Ti30xResult | null {
    const row = this.at(this.#row);
    return this.#column === 0 ? row.x : row.values[this.#column - 1] ?? null;
  }

  /** A row on the screen; one whose x lies outside of the range is empty. */
  at(row: number): TableRow {
    return this.#rows.get(row) ?? emptyRow;
  }

  /** The row has no x, and so no values. */
  isEmpty(row: number): boolean {
    return this.at(row).x === null;
  }

  /** @throws Ti30xException Break, and then nothing has moved. */
  moveUp(): void {
    this.#moveTo(this.#row - 1);
  }

  /** @throws Ti30xException Break, and then nothing has moved. */
  moveDown(): void {
    this.#moveTo(this.#row + 1);
  }

  moveLeft(): void {
    this.#column = Math.max(this.#column - 1, 0);
  }

  moveRight(): void {
    this.#column = Math.min(this.#column + 1, this.columns.length);
  }

  /**
   * Gives the highlighted row of `x = ?` an x and calculates its values.
   * @throws Ti30xException Break, and then the row stays.
   */
  put(x: Ti30xResult): void {
    this.#rows.set(this.#row, this.#calculate(x, new TermCount()));
  }

  /** Empties the highlighted row of `x = ?`. */
  delete(): void {
    this.#rows.delete(this.#row);
  }

  /**
   * ◂▸≈ changes the form of the highlighted value or x (p. 49); an empty cell and Error stay.
   * @throws Ti30xException The value has no other form in the range of the calculator.
   */
  toggle(): void {
    const value = this.value;
    if (value === null) {
      return;
    }

    const toggled = Ti30xResult.toggle(value);
    const row = this.at(this.#row);
    this.#rows.set(this.#row, this.#column === 0
      ? { ...row, x: toggled }
      : { ...row, values: row.values.map((old, place) => (place === this.#column - 1 ? toggled : old)) });
  }

  /** With Auto, the rows have no end, except where x leaves the range (own choice). */
  #moveTo(row: number): void {
    if (this.#auto === null) {
      this.#row = Math.min(Math.max(row, 0), FunctionTable.rowsShown - 1);
      return;
    }

    const top = Math.min(Math.max(this.#top, row - FunctionTable.rowsShown + 1), row);
    this.#calculateShown(top);
    if (!this.isEmpty(row)) {
      this.#row = row;
      this.#top = top;
    }
  }

  /** Calculates the rows of Auto from this one on that are not known yet; after Break, none of them is kept. */
  #calculateShown(top: number): void {
    const terms = new TermCount();
    const added = Array.from({ length: FunctionTable.rowsShown }, (_, place) => top + place)
      .filter((row) => !this.#rows.has(row))
      .map((row) => {
        const x = this.#xOf(row);
        return { row, values: x === null ? null : this.#calculate(x, terms) };
      });
    for (const { row, values } of added) {
      this.#rows.set(row, values);
    }
  }

  /** Start + k × Step by the rules of + and ×, so that an exact x stays exact (own choice). */
  #xOf(row: number): Ti30xResult | null {
    const { start, step } = this.#auto!;
    try {
      const x = Arithmetic.add(start, Arithmetic.multiply(Value.exact(Rational.fromInteger(row)), step));
      return Ti30xResult.choose(x, true, false);
    } catch (error) {
      if (error instanceof Ti30xException) {
        return null;
      }

      throw error;
    }
  }

  #calculate(x: Ti30xResult, terms: TermCount): TableRow {
    return { x, values: this.columns.map((index) => this.#valueOf(index, x.answer, terms)) };
  }
}
