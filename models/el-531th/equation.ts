import type { Symbol } from './symbol';

/** The most characters of an equation, with its =; also of all stored equations together. */
export const maxEquationLength = 142;

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max);

/** The symbols of an equation without its =, and the cursor on one of them or behind the last one. */
export class Equation {
  static readonly empty = new Equation([], 0);

  readonly symbols: readonly Symbol[];
  readonly cursor: number;

  constructor(symbols: readonly Symbol[], cursor: number) {
    this.symbols = symbols;
    this.cursor = cursor;
  }

  get isEmpty(): boolean {
    return this.symbols.length === 0;
  }

  get isCursorAtEnd(): boolean {
    return this.cursor === this.symbols.length;
  }

  /** The number of characters: ANS and sin have three. */
  get length(): number {
    return this.symbols.reduce((sum, symbol) => sum + symbol.text.length, 0);
  }

  get text(): string {
    return this.symbols.map((symbol) => symbol.text).join('');
  }

  /** The number of characters before the cursor. */
  get cursorColumn(): number {
    return this.symbols.slice(0, this.cursor).reduce((sum, symbol) => sum + symbol.text.length, 0);
  }

  /** The characters at the cursor; at the end, the cursor needs a place of its own. */
  get cursorWidth(): number {
    return this.isCursorAtEnd ? 1 : this.symbols[this.cursor]!.text.length;
  }

  get containsMemory(): boolean {
    return this.symbols.some((symbol) => symbol.kind === 'Memory');
  }

  get isOnlyAFunctionBeforeArgument(): boolean {
    return this.symbols.length === 1 && this.symbols[0]!.isFunctionBeforeArgument;
  }

  /** A fraction or a time counts too. */
  get isOnlyANumber(): boolean {
    return !this.isEmpty && this.symbols.every((symbol) => symbol.isPartOfNumber || symbol.kind === 'Fraction');
  }

  get beforeCursor(): Symbol | null {
    return this.cursor > 0 ? this.symbols[this.cursor - 1]! : null;
  }

  /** A sign `r` needs a value before it, and a number has at most two of them. */
  get takesFractionSign(): boolean {
    let end = this.cursor;
    for (let signs = 0; signs < 2; signs++) {
      const start = this.findValueStart(end);
      if (start === null) {
        return false;
      }

      if (start === 0 || this.symbols[start - 1]!.kind !== 'Fraction') {
        return true;
      }

      end = start - 1;
    }

    return false;
  }

  equals(other: Equation): boolean {
    return this.cursor === other.cursor && this.symbols.length === other.symbols.length
      && this.symbols.every((symbol, i) => symbol.equals(other.symbols[i]!));
  }

  withSymbols(symbols: readonly Symbol[]): Equation {
    return new Equation(symbols, this.cursor);
  }

  moveTo(cursor: number): Equation {
    return new Equation(this.symbols, clamp(cursor, 0, this.symbols.length));
  }

  moveToEnd(): Equation {
    return this.moveTo(this.symbols.length);
  }

  append(symbols: Iterable<Symbol>): Equation {
    return new Equation([...this.symbols, ...symbols], 0).moveToEnd();
  }

  /**
   * Enters a symbol at the cursor. Of two operations in a row, the later one replaces the earlier one, except when it
   * overwrites the symbol at the cursor.
   */
  enter(symbol: Symbol, isOverwriting: boolean): Equation {
    const isReplacing = isOverwriting && !this.isCursorAtEnd;
    if (!isReplacing && symbol.isOperation && this.beforeCursor?.isOperation) {
      return this.withSymbols(this.symbols.with(this.cursor - 1, symbol));
    }

    const symbols = isReplacing
      ? this.symbols.with(this.cursor, symbol)
      : this.symbols.toSpliced(this.cursor, 0, symbol);
    return new Equation(symbols, this.cursor + 1);
  }

  /** Deletes the symbol at the cursor, or the one before it if the cursor is at the end. */
  delete(): Equation {
    if (this.isEmpty) {
      return this;
    }

    const place = this.isCursorAtEnd ? this.cursor - 1 : this.cursor;
    return new Equation(this.symbols.toSpliced(place, 1), place);
  }

  /**
   * The first symbol of the number, π, memory, statistics value, K, or parenthesis that ends before a place; null
   * without one.
   */
  private findValueStart(end: number): number | null {
    let place = end - 1;
    // The sign of an exponent is a part of the number.
    const isSignOfNumber = (sign: number) =>
      this.symbols[sign]!.kind === 'Sign' && (sign === 0 || this.symbols[sign - 1]!.kind !== 'Exponent');
    switch (place < 0 ? null : this.symbols[place]!.kind) {
      case 'Memory':
      case 'Statistics':
      case 'Pi':
      case 'Constant':
        return place;
      case 'Digit':
      case 'Point':
      case 'Sexagesimal':
        while (place > 0 && this.symbols[place - 1]!.isPartOfNumber && !isSignOfNumber(place - 1)) {
          place--;
        }

        return place;
      case 'Close':
        for (let open = 0; place >= 0; place--) {
          const kind = this.symbols[place]!.kind;
          open += kind === 'Close' ? 1 : kind === 'Open' ? -1 : 0;
          if (open === 0) {
            return place;
          }
        }

        return null;
      default:
        return null;
    }
  }
}
