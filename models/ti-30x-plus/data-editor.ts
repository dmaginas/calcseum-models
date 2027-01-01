import { Evaluator } from './evaluator';
import type { KeptList } from './kept-state';
import type { ListFormula } from './list-formula';
import { Ti30xException } from './ti30x-error';
import type { Ti30xResult } from './ti30x-result';

/**
 * The three lists of the data editor with the highlighted cell and the rows shown (section Data editor). It knows no keys
 * and no screen. The cell behind the last element of a list can be highlighted too; it has no value. A list can have a
 * formula of other lists (section List formulas): every change of a list goes through `#follow`, which calculates the lists
 * that depend on it again.
 */
export class DataEditor {
  /** L1, L2, and L3 (p. 45). */
  static readonly listCount = 3;

  /** The elements that a list holds at most (p. 45). */
  static readonly largestLength = 50;

  /** The rows of the lists that are visible at once (p. 35). */
  static readonly rowsShown = 4;

  readonly #calculate: (formula: ListFormula) => readonly Ti30xResult[];
  readonly #lists: Ti30xResult[][] = allLists().map(() => []);
  readonly #formulas: (ListFormula | null)[] = allLists().map(() => null);
  #list = 0;
  #place = 0;
  #top = 0;

  /**
   * @param calculate Calculates all values of a formula from `lists` and stores the last one into the variable behind →, or
   * throws a `Ti30xException` before anything has changed.
   */
  constructor(calculate: (formula: ListFormula) => readonly Ti30xResult[]) {
    this.#calculate = calculate;
  }

  /** The elements of L1, L2, and L3, each with its exact form; the modes come in when they are shown. */
  get lists(): readonly (readonly Ti30xResult[])[] {
    return this.#lists;
  }

  /** The list of the highlighted cell, counted from 0. */
  get list(): number {
    return this.#list;
  }

  /** The place of the highlighted cell in its list, counted from 0. */
  get place(): number {
    return this.#place;
  }

  /** The first row shown, counted from 0; it moves only as far as the highlighted cell needs (own choice). */
  get top(): number {
    return this.#top;
  }

  /** The value of the highlighted cell; null on the dashes. */
  get value(): Ti30xResult | null {
    return this.#chosen[this.#place] ?? null;
  }

  /** The formula of the list of the highlighted cell; null without one. */
  get formula(): ListFormula | null {
    return this.formulaOf(this.#list);
  }

  /** The formula of a list, counted from 0; null without one. */
  formulaOf(list: number): ListFormula | null {
    return this.#formulas[list]!;
  }

  /** The list of the highlighted cell has a formula, so that its elements can be neither typed nor deleted (p. 46). */
  get isProtected(): boolean {
    return this.formula !== null;
  }

  /** The elements of the list of the highlighted cell. */
  get #chosen(): Ti30xResult[] {
    return this.#lists[this.#list]!;
  }

  /** The cell behind the last element, or the last element of a full list. */
  get #lastPlace(): number {
    return Math.min(this.#chosen.length, DataEditor.largestLength - 1);
  }

  moveUp(): void {
    this.#moveTo(this.#list, this.#place - 1);
  }

  moveDown(): void {
    this.#moveTo(this.#list, this.#place + 1);
  }

  /** To the same row of the list at the left, at most to its dashes (p. 36; own choice). */
  moveLeft(): void {
    this.#moveTo(this.#list - 1, this.#place);
  }

  moveRight(): void {
    this.#moveTo(this.#list + 1, this.#place);
  }

  moveToStart(): void {
    this.#moveTo(this.#list, 0);
  }

  moveToEnd(): void {
    this.#moveTo(this.#list, this.#lastPlace);
  }

  /** Highlights L1(1), as data does (p. 37). */
  moveToFirstCell(): void {
    this.#moveTo(0, 0);
  }

  /**
   * Puts a value into the highlighted cell; on the dashes, the list gets longer. In a list with a formula, it stays until
   * the next calculation: only ◂▸≈ does this (own choice).
   */
  put(value: Ti30xResult): void {
    // The dashes stand directly behind the last element.
    this.#chosen[this.#place] = value;
    this.#follow(this.#list);
  }

  /**
   * Removes the highlighted element, and the elements below move up; on the dashes and in a list with a formula it does
   * nothing.
   */
  delete(): void {
    if (this.value !== null && !this.isProtected) {
      this.#chosen.splice(this.#place, 1);
      this.#follow(this.#list);
    }
  }

  /** Clears one list; the highlighted cell stays in its column, at most on the dashes. A list with a formula stays. */
  clear(list: number): void {
    if (this.#formulas[list] === null) {
      this.#lists[list] = [];
      this.#follow(list);
    }
  }

  /**
   * Clears all lists without a formula and highlights L1(1) (p. 35, 40); the others are calculated again, and are empty
   * then too.
   */
  clearAll(): void {
    const cleared = allLists().filter((list) => this.#formulas[list] === null);
    for (const list of cleared) {
      this.#lists[list] = [];
    }

    this.#follow(...cleared);
    this.moveToFirstCell();
  }

  /**
   * Puts new elements in the place of a whole list, for a sort or a sequence, as one change, and highlights the first one.
   * After an error, the list stays (own choice of story 20).
   * @param create Creates all new elements from those of before.
   * @throws Ti30xException First Formula for a list with a formula, then what the creation throws.
   */
  replace(list: number, create: (elements: readonly Ti30xResult[]) => readonly Ti30xResult[]): void {
    if (this.#formulas[list] !== null) {
      throw new Ti30xException('Formula');
    }

    this.#lists[list] = [...create(this.#lists[list]!)];
    this.#follow(list);
    this.#moveTo(list, 0);
  }

  /**
   * Gives the list of the highlighted cell a formula, fills the list with it, and highlights its first element (p. 47).
   * After an error, the formula and the list of before stay (own choice).
   * @throws Ti30xException In this order: Syntax, Formula without a name of a list or for a circle, Dimension mismatch, or
   * what the calculation throws.
   */
  setFormula(formula: ListFormula): void {
    Evaluator.checkSyntax(formula.entry);
    if (formula.lists.length === 0 || this.#leadsTo(formula, this.#list)) {
      throw new Ti30xException('Formula');
    }

    this.#lists[this.#list] = [...this.#calculate(formula)];
    this.#formulas[this.#list] = formula;
    this.#follow(this.#list);
    this.moveToStart();
  }

  clearFormulas(): void {
    this.#formulas.fill(null);
  }

  /**
   * Puts kept lists with their formulas in the place of all lists and highlights L1(1). Nothing is calculated again: the
   * kept values count.
   * @param lists One for each list, with formulas that pass `checkFormulas`.
   */
  restore(lists: readonly KeptList[]): void {
    for (const list of allLists()) {
      this.#lists[list] = [...lists[list]!.elements];
      this.#formulas[list] = lists[list]!.formula;
    }

    this.moveToFirstCell();
  }

  /**
   * Checks kept formulas as `setFormula` does each new one.
   * @param formulas One for each list; null for a list without one.
   * @throws Ti30xException Syntax, Expression is too long, or Formula without a name of a list or for a circle.
   */
  static checkFormulas(formulas: readonly (ListFormula | null)[]): void {
    const open = allLists().filter((list) => formulas[list] !== null);
    for (const list of open) {
      Evaluator.checkSyntax(formulas[list]!.entry);
    }

    while (open.length > 0) {
      // Without a circle, there is always a formula that needs none of the other lists with an open one.
      const next = open.findIndex((list) => !formulas[list]!.lists.some((source) => open.includes(source)));
      if (next < 0 || formulas[open[next]!]!.lists.length === 0) {
        throw new Ti30xException('Formula');
      }

      open.splice(next, 1);
    }
  }

  /** Deletes the formula of one list; its values stay (p. 46; own choice). */
  clearFormula(list: number): void {
    this.#formulas[list] = null;
  }

  /**
   * Calculates every list again that depends on the changed ones, also over another formula, each once and after those that
   * it needs. One that cannot be calculated is empty, without a message, and keeps its formula (own choice).
   */
  #follow(...changed: readonly number[]): void {
    let pending = allLists().filter((list) => {
      const formula = this.#formulas[list]!;
      return formula !== null && changed.some((source) => this.#leadsTo(formula, source));
    });
    while (pending.length > 0) {
      // No formula leads back to its own list, so there is always one that needs none of the others.
      const next = pending.find((list) => !this.#formulas[list]!.lists.some((source) => pending.includes(source)))!;
      try {
        this.#lists[next] = [...this.#calculate(this.#formulas[next]!)];
      } catch (error) {
        if (!(error instanceof Ti30xException)) {
          throw error;
        }

        this.#lists[next] = [];
      }

      pending = pending.filter((list) => list !== next);
    }

    // The list of the highlighted cell may have become shorter.
    this.#moveTo(this.#list, this.#place);
  }

  /** Whether the formula needs this list, itself or over the formula of another list. */
  #leadsTo(formula: ListFormula, list: number): boolean {
    return formula.lists.some((source) => {
      const next = this.#formulas[source]!;
      return source === list || (next !== null && this.#leadsTo(next, list));
    });
  }

  /** A step out of the lists stays where it is. */
  #moveTo(list: number, place: number): void {
    this.#list = Math.min(Math.max(list, 0), DataEditor.listCount - 1);
    this.#place = Math.min(Math.max(place, 0), this.#lastPlace);
    this.#top = Math.min(Math.max(this.#top, this.#place - DataEditor.rowsShown + 1, 0), this.#place);
  }
}

/** The numbers of L1, L2, and L3, counted from 0. */
const allLists = (): number[] => Array.from({ length: DataEditor.listCount }, (_, list) => list);
