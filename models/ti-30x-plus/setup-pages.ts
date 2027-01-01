import { DataEditor } from './data-editor';
import { Evaluator } from './evaluator';
import { EntrySymbol, isText, Row, Texts } from './items';
import { Ti30xException } from './ti30x-error';
import type { Ti30xResult } from './ti30x-result';

/** A row of a page of OPS or of DISTR, or of TABLE SETUP. */
export type PageRow = ChoiceRow | FieldRow | NextPageRow | ActionRow;

/** A row in which one of the items is set, for example that of the three lists. */
export class ChoiceRow {
  readonly kind = 'Choice';
  readonly label: string;
  readonly items: readonly string[];

  /** The item that is set, counted from 0. */
  setItem: number;
  readonly setsAtOnce: boolean;

  /** @param setsAtOnce ◀ and ▶ set the item, as in `x: SINGLE LIST ALL` (p. 41); elsewhere, only enter does. */
  constructor(label: string, items: readonly string[], setItem = 0, setsAtOnce = false) {
    this.label = label;
    this.items = items;
    this.setItem = setItem;
    this.setsAtOnce = setsAtOnce;
  }

  /** The choice of L1, L2, or L3. */
  static ofLists(label: string, setItem = 0): ChoiceRow {
    return new ChoiceRow(label, Array.from({ length: DataEditor.listCount }, (_, list) => EntrySymbol.ofList(list)), setItem);
  }
}

/** A field for an expression, which is evaluated only when the pages calculate. */
export class FieldRow {
  readonly kind = 'Field';
  readonly name: string;
  text: Row;

  /**
   * @param name What stands before the text, with its colon or its equals sign.
   * @param text The default value, in symbols.
   */
  constructor(name: string, ...text: readonly string[]) {
    this.name = name;
    this.text = new Row(...text.map((symbol) => new EntrySymbol(symbol)));
  }
}

/** The last row of the first page of a sequence, which only goes on to the next page (p. 47). */
export class NextPageRow {
  readonly kind = 'NextPage';
  readonly text: string;

  constructor(text: string) {
    this.text = text;
  }
}

/** The line at the bottom that calculates or stores, for example CALC or DONE. */
export class ActionRow {
  readonly kind = 'Action';
  readonly label: string;

  constructor(label: string) {
    this.label = label;
  }
}

/**
 * What the pages of OPS and of DISTR and TABLE SETUP have in common (sections OPS, Distributions, and Function table):
 * their rows, the chosen place, and the page that shows a single result with STORE. It knows no keys and no dots. What the
 * pages hold stays when another page is shown.
 */
export abstract class SetupPages {
  readonly #store = new ChoiceRow('STORE:', ['No', ...Texts.variables]);
  readonly #resultRows: readonly PageRow[] = [this.#store, new ActionRow('DONE')];
  #page = 0;
  #result: Ti30xResult | null = null;
  #row = 0;
  #item = 0;

  /** The inverted title of the shown page; null for a page without one. */
  abstract get title(): string | null;

  /** What stands before a single result. */
  abstract get resultName(): string;

  /** The rows of all pages before a result is shown; which ones there are can depend on what is set. */
  protected abstract readonly pages: readonly (readonly PageRow[])[];

  /** The first page is shown, and no result. */
  protected get isOnFirstPage(): boolean {
    return this.#page === 0 && this.#result === null;
  }

  /** The single result, once it was calculated: the page with STORE is shown then. */
  get result(): Ti30xResult | null {
    return this.#result;
  }

  /** The rows of the shown page. */
  get rows(): readonly PageRow[] {
    return this.#result === null ? this.pages[this.#page]! : this.#resultRows;
  }

  get hasNextPage(): boolean {
    return this.#result === null && this.#page < this.pages.length - 1;
  }

  /** The chosen row of the shown page, counted from 0. */
  get row(): number {
    return this.#row;
  }

  /** The chosen item, in a row of items; else 0. */
  get item(): number {
    return this.#item;
  }

  /** The chosen field; null if none is chosen. */
  get field(): FieldRow | null {
    const row = this.#chosen;
    return row instanceof FieldRow ? row : null;
  }

  get isOnItems(): boolean {
    return this.#choice !== null;
  }

  /** The row that only goes on to the next page is chosen. */
  get isBeforeFields(): boolean {
    return this.#chosen instanceof NextPageRow;
  }

  /** The line that calculates or stores is chosen. */
  get isOnAction(): boolean {
    return this.#chosen instanceof ActionRow;
  }

  /** The variable that STORE is set to; null for No. */
  get target(): EntrySymbol | null {
    return this.#store.setItem > 0 ? new EntrySymbol(this.#store.items[this.#store.setItem]!) : null;
  }

  get #chosen(): PageRow {
    return this.rows[this.#row]!;
  }

  get #choice(): ChoiceRow | null {
    const row = this.#chosen;
    return row instanceof ChoiceRow ? row : null;
  }

  /** Chooses the first row, as when the page was opened first. */
  moveToStart(): void {
    this.#moveTo(0);
  }

  moveLeft(): void {
    this.#moveToItem(this.#item - 1);
  }

  moveRight(): void {
    this.#moveToItem(this.#item + 1);
  }

  /** ▲ goes from the first row to the last one of the page before; on the first page it stays (own choice). */
  moveUp(): void {
    if (this.#row > 0) {
      this.#moveTo(this.#row - 1);
    } else if (this.#page > 0 && this.#result === null) {
      this.#page--;
      this.#moveTo(this.rows.length - 1);
    }
  }

  /** ▼ goes on without setting, from the last row to the next page (own choice). */
  moveDown(): void {
    if (this.#row < this.rows.length - 1) {
      this.#moveTo(this.#row + 1);
    } else if (this.hasNextPage) {
      this.#page++;
      this.#moveTo(0);
    }
  }

  /** enter on an item sets it and goes on. */
  set(): void {
    const choice = this.#choice;
    if (choice !== null) {
      choice.setItem = this.#item;
    }

    this.moveDown();
  }

  /** Shows a single result with STORE on No (p. 41, 48). */
  showResult(result: Ti30xResult): void {
    this.#result = result;
    this.#moveTo(0);
  }

  /**
   * Checks all fields before one is evaluated: an empty one, one with →, or a wrong one gives Syntax (own choice).
   * @throws Ti30xException Syntax.
   */
  protected static checkFields(fields: readonly Row[]): void {
    for (const field of fields) {
      if (field.descendants().some((item) => isText(item, Texts.store))) {
        throw new Ti30xException('Syntax');
      }

      Evaluator.checkSyntax(field);
    }
  }

  #moveToItem(item: number): void {
    const choice = this.#choice;
    if (choice !== null) {
      this.#item = Math.min(Math.max(item, 0), choice.items.length - 1);
      if (choice.setsAtOnce) {
        choice.setItem = this.#item;
      }
    }
  }

  /** A row of items is entered on its set item. */
  #moveTo(row: number): void {
    this.#row = row;
    this.#item = this.#choice?.setItem ?? 0;
  }
}
