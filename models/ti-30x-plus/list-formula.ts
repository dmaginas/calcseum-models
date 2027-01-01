import { EntrySymbol, type Row } from './items';
import { TermCount } from './series';
import { Ti30xException } from './ti30x-error';
import type { Ti30xResult } from './ti30x-result';
import type { Value } from './value';

/**
 * The formula of a list (section List formulas): an entry in which L1, L2, and L3 stand for their elements in the row that
 * is calculated.
 */
export class ListFormula {
  /** The formula as it was typed. */
  readonly entry: Row;

  /** The lists whose names stand in the formula, counted from 0. */
  readonly lists: readonly number[];

  /** @param entry The edit line, of which the formula keeps a copy. */
  constructor(entry: Row) {
    this.entry = entry.clone();
    const lists = this.entry.descendants().map((item) => (item instanceof EntrySymbol ? item.list : null));
    this.lists = [...new Set(lists.filter((list) => list !== null))].sort((left, right) => left - right);
  }

  /**
   * Calculates one value for each row of the lists; empty lists give none.
   * @param lists The elements of L1, L2, and L3.
   * @param evaluate Evaluates the formula for one row, from the element of each list in it; the count of the terms is that
   * of all rows together (own choice Long calculations).
   * @returns The values, and the variable or rand behind →, if there is one and at least one value.
   * @throws Ti30xException Dimension mismatch, or what the first row that fails throws.
   */
  calculate(
    lists: readonly (readonly Ti30xResult[])[],
    evaluate: (elements: (list: number) => Value, terms: TermCount) => { result: Ti30xResult; store: EntrySymbol | null },
  ): { values: readonly Ti30xResult[]; store: EntrySymbol | null } {
    const { length } = lists[this.lists[0]!]!;
    if (this.lists.some((list) => lists[list]!.length !== length)) {
      throw new Ti30xException('DimensionMismatch');
    }

    const terms = new TermCount();
    const values: Ti30xResult[] = [];
    let store: EntrySymbol | null = null;
    for (let row = 0; row < length; row++) {
      const evaluated = evaluate((list) => lists[list]![row]!.answer, terms);
      store = evaluated.store;
      values.push(evaluated.result);
    }

    return { values, store };
  }
}
