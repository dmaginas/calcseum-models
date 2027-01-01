import { Evaluator } from './evaluator';
import { EntrySymbol, isText, type Item, Row, Texts } from './items';
import { Ti30xException } from './ti30x-error';

/**
 * The texts of f(x) and g(x) (section Function table), and what is wrong with them. It knows no keys and no screen, and
 * it evaluates nothing: `Evaluator` does, for `f(` and `g(` in an entry.
 */
export class Functions {
  /** f and g, counted from 0. */
  static readonly count = 2;

  readonly #texts: Row[] = [new Row(), new Row()];

  /** The functions that have a text, in their order: only these have a column in the table (p. 50). */
  get withText(): readonly number[] {
    return this.#texts.flatMap((text, index) => (text.count > 0 ? [index] : []));
  }

  /** The name with its variable, `f(x)` or `g(x)`. */
  static nameOf(index: number): string {
    return `${EntrySymbol.ofFunction(index)}${Texts.runningVariable}${Texts.close}`;
  }

  /** The entry `f(x)` or `g(x)`, which a cell of the table evaluates. */
  static callOf(index: number): Row {
    return new Row(new EntrySymbol(EntrySymbol.ofFunction(index)), new EntrySymbol(Texts.runningVariable));
  }

  /** The text of a function as it was typed; an empty row if it has none. */
  at(index: number): Row {
    return this.#texts[index]!;
  }

  setAt(index: number, text: Row): void {
    this.#texts[index] = text.clone();
  }

  /** The functions that an entry uses, also through each other, in their order. */
  usedBy(items: readonly Item[]): readonly number[] {
    const used = new Set<number>();
    const add = (added: readonly Item[]): void => {
      for (const item of added) {
        const index = item instanceof EntrySymbol ? item.tableFunction : null;
        if (index !== null && !used.has(index)) {
          used.add(index);
          add(this.at(index).descendants());
        }
      }
    };
    add(items);
    return [...used].sort((a, b) => a - b);
  }

  /**
   * Checks everything about the functions before one of them is evaluated, in the order of the own choices.
   * @throws Ti30xException Syntax, Invalid function, or Memory limit.
   */
  check(functions: readonly number[]): void {
    this.checkSyntax(functions);
    this.checkUse(functions);
  }

  /**
   * A text with → or a conversion is wrong too, because it stands for a value (own choice).
   * @throws Ti30xException Syntax, or Expression is too long.
   */
  checkSyntax(functions: readonly number[]): void {
    for (const text of functions.map((index) => this.at(index)).filter((row) => row.count > 0)) {
      if (text.descendants().some((item) =>
        isText(item, Texts.store) || (item instanceof EntrySymbol && item.isConversion))) {
        throw new Ti30xException('Syntax');
      }

      Evaluator.checkSyntax(text);
    }
  }

  /**
   * Checks which functions the given ones use: an empty one comes before a circle (own choice).
   * @throws Ti30xException Invalid function, or Memory limit.
   */
  checkUse(functions: readonly number[]): void {
    const usedByText = (index: number) => this.usedBy(this.at(index).descendants());
    const used = functions.map(usedByText);
    if ([...functions, ...used.flat()].some((index) => this.at(index).count === 0)) {
      throw new Ti30xException('InvalidFunction');
    }

    // f uses itself, or f and g use each other (p. 64).
    if (used.flat().some((inner) => usedByText(inner).includes(inner))) {
      throw new Ti30xException('MemoryLimit');
    }
  }
}
