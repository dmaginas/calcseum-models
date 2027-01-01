import {
  EntrySymbol, FractionTemplate, isText, type Item, MixedTemplate, PowerTemplate, ReciprocalTemplate, RootTemplate, Row,
  Template, Texts,
} from './items';
import { Ti30xException } from './ti30x-error';

/**
 * The entry with its cursor (section Entry of ti30x-behaviour.md): the cursor stands in a row before the item at its
 * place, or at the end of the row.
 */
export class Entry {
  /** Above 300 digits the entry is full (decision of 2026-12-29; D3); a template counts as one. */
  static readonly largestSize = 300;

  /** Templates nest up to four levels (p. 1, D14). */
  static readonly largestLevel = 4;

  /** After 2nd [insert], a character is put before the one under the cursor. */
  isInserting = false;

  #top = new Row();
  #row = this.#top;
  #place = 0;

  get top(): Row {
    return this.#top;
  }

  /** The row of the cursor. */
  get row(): Row {
    return this.#row;
  }

  /** The place of the cursor in its row. */
  get place(): number {
    return this.#place;
  }

  get isEmpty(): boolean {
    return this.#top.count === 0;
  }

  /**
   * What a multi-tap key has just typed: the template whose empty field holds the cursor, or the symbol before the
   * cursor; null at the start of a row.
   */
  get justTyped(): Item | null {
    return this.#row.count === 0 && this.#row.owner !== null
      ? this.#row.owner
      : this.#place > 0 ? this.#row.at(this.#place - 1) : null;
  }

  /**
   * The items before the place that a template takes: a number, `ans` or a constant such as π, a parenthesis with its
   * contents and the function that opens it, or a template, each with the powers, reciprocals, percent signs,
   * factorials, and unit signs after it (D13; the rest is an own choice). Degrees, minutes, and seconds behind each
   * other are one angle and are taken as a whole. After `^` or `ˣ√` of Classic, it is only the operand behind them.
   */
  static countOperand(row: Row, place: number): number {
    if (place === 0) {
      return 0;
    }

    const item = row.at(place - 1);
    if (item instanceof PowerTemplate || isText(item, Texts.square, Texts.percent, Texts.reciprocal, Texts.factorial)) {
      const before = Entry.countOperand(row, place - 1);
      return before === 0 ? 0 : before + 1;
    }

    if (!(item instanceof EntrySymbol)) {
      return 1;
    }

    if (item.isUnit) {
      const angle = Entry.countOperand(row, place - 1);
      if (angle === 0) {
        return 0;
      }

      // A number with ′ or ″ goes on with the angle before it.
      const start = place - 1 - angle;
      const part = row.at(place - 2);
      const sign = start > 0 ? row.at(start - 1) : null;
      const isPart = part instanceof EntrySymbol && part.isNumberPart
        && sign instanceof EntrySymbol && Entry.continuesAngle(sign.text, item.text);
      return 1 + angle + (isPart ? Entry.countOperand(row, start) : 0);
    }

    if (item.text === Texts.close) {
      let depth = 0;
      for (let i = place - 1; i >= 0; i--) {
        const other = row.at(i);
        depth += isText(other, Texts.close) ? 1 : other instanceof EntrySymbol && other.isOpen ? -1 : 0;
        if (depth === 0) {
          return place - i;
        }
      }

      return 0;
    }

    if (item.isNumberPart) {
      let count = 0;
      while (count < place) {
        const part = row.at(place - 1 - count);
        if (!(part instanceof EntrySymbol) || !(part.isNumberPart || (part.text === Texts.negative && place - count >= 2
          && isText(row.at(place - 2 - count), Texts.exponent)))) {
          break;
        }

        count++;
      }

      return count;
    }

    return item.isConstant ? 1 : 0;
  }

  /** A number with the sign `next` behind the sign before it is a part of the same angle (own choice). */
  static continuesAngle(sign: string, next: string): boolean {
    return (sign === Texts.degree && (next === Texts.minute || next === Texts.second))
      || (sign === Texts.minute && next === Texts.second);
  }

  clear(): void {
    this.set(new Row());
  }

  /** Takes this row as the entry, with the cursor at its end. */
  set(top: Row): void {
    this.#top = top;
    this.moveToEnd();
    this.isInserting = false;
  }

  moveToEnd(): void {
    this.#moveTo(this.#top, this.#top.count);
  }

  moveToStart(): void {
    this.#moveTo(this.#top, 0);
  }

  /**
   * A character typed in the middle replaces the one under the cursor (D15), unless it is inserted.
   * @returns False if the entry is full.
   */
  type(text: string): boolean {
    const symbol = new EntrySymbol(text);
    if (!this.isInserting && this.#place < this.#row.count && this.#row.at(this.#place) instanceof EntrySymbol) {
      this.#row.replace(this.#place++, symbol);
      return true;
    }

    if (this.#top.size >= Entry.largestSize) {
      return false;
    }

    this.#row.insert(this.#place++, symbol);
    return true;
  }

  /**
   * Types a symbol, or inserts an empty template with the cursor in its first field.
   * @returns False if the entry is full, or for a fifth level.
   */
  put(item: Item): boolean {
    return item instanceof Template ? this.#insertEmpty(item) : this.type((item as EntrySymbol).text);
  }

  /**
   * Puts another symbol or empty template in the place of `justTyped` (the multi-taps).
   * @returns False if a template has no room for a symbol; then the symbol stays (own choice).
   */
  replaceJustTyped(item: Item): boolean {
    // A template in the place of another one needs no new room and no new level.
    const typed = this.justTyped;
    if (typed === null) {
      throw new Error('Nothing was typed before the cursor.');
    }

    if (item instanceof Template && !(typed instanceof Template) && !this.#canInsert(0)) {
      return false;
    }

    const row = typed.container!;
    const place = row.indexOf(typed);
    row.replace(place, item);
    if (item instanceof Template) {
      this.#moveTo(item.fields[0]!, 0);
    } else {
      this.#moveTo(row, place + 1);
    }

    return true;
  }

  /** n/d: a number before the cursor becomes the numerator (p. 16, D13). */
  insertFraction(): boolean {
    return this.#insertTaking((taken) => new FractionTemplate(taken, new Row()), (template) => template.fields[1]!);
  }

  /** 2nd [U n/d]: a number before the cursor becomes the whole number (p. 5). */
  insertMixed(): boolean {
    return this.#insertTaking(
      (taken) => new MixedTemplate(taken, new Row(), new Row()), (template) => template.fields[1]!);
  }

  /** 2nd [ⁿ√]: a number before the cursor becomes the index (p. 6). */
  insertRoot(): boolean {
    return this.#insertTaking((taken) => new RootTemplate(taken, new Row()), (template) => template.fields[1]!);
  }

  /** 2nd [1/x]: the number before the cursor goes below the 1 (p. 20). */
  insertReciprocal(): boolean {
    return this.#insertTaking((taken) => new ReciprocalTemplate(taken), () => null);
  }

  /** 2nd [√]: the cursor goes into the radicand. */
  insertSquareRoot(): boolean {
    return this.#insertEmpty(new RootTemplate(null, new Row()));
  }

  /** xⁿ: the cursor goes into the exponent. */
  insertPower(): boolean {
    return this.#insertEmpty(new PowerTemplate(new Row()));
  }

  /**
   * Puts a copy of an entry or a result at the cursor (enter in the history).
   * @returns False if it would need a fifth level.
   * @throws Ti30xException Expression is too long.
   */
  paste(content: Row): boolean {
    if (this.#top.size + content.size > Entry.largestSize) {
      throw new Ti30xException('ExpressionTooLong');
    }

    if (this.#row.level + content.depth > Entry.largestLevel) {
      return false;
    }

    for (const item of content.clone().items) {
      this.#row.insert(this.#place++, item);
    }

    return true;
  }

  /** delete removes the item under the cursor, at the end of a row the one before it. */
  delete(): void {
    if (this.#place < this.#row.count) {
      this.#row.removeAt(this.#place);
    } else if (this.#place > 0) {
      this.#row.removeAt(--this.#place);
    }
  }

  /** ▶ goes into a template, through its fields, and leaves it after the last one (own choice). */
  moveRight(): void {
    const { owner } = this.#row;
    if (this.#place < this.#row.count) {
      const next = this.#row.at(this.#place);
      if (next instanceof Template) {
        this.#moveTo(next.fields[0]!, 0);
      } else {
        this.#place++;
      }
    } else if (owner !== null && owner.container !== null) {
      const field = indexOf(owner, this.#row);
      if (field + 1 < owner.fields.length) {
        this.#moveTo(owner.fields[field + 1]!, 0);
      } else {
        this.#moveTo(owner.container, owner.container.indexOf(owner) + 1);
      }
    }
  }

  /** ◀ goes the same way back. */
  moveLeft(): void {
    const { owner } = this.#row;
    if (this.#place > 0) {
      const before = this.#row.at(this.#place - 1);
      if (before instanceof Template) {
        const last = before.fields.at(-1)!;
        this.#moveTo(last, last.count);
      } else {
        this.#place--;
      }
    } else if (owner !== null && owner.container !== null) {
      const field = indexOf(owner, this.#row);
      if (field > 0) {
        const previous = owner.fields[field - 1]!;
        this.#moveTo(previous, previous.count);
      } else {
        this.#moveTo(owner.container, owner.container.indexOf(owner));
      }
    }
  }

  /**
   * ▼ in a numerator, also deeper in it, goes to the end of the denominator.
   * @returns False if the cursor is in no numerator.
   */
  moveDown(): boolean {
    return this.#moveBetween(true);
  }

  /**
   * ▲ in a denominator goes to the end of the numerator.
   * @returns False if the cursor is in no denominator; then ▲ goes to the history.
   */
  moveUp(): boolean {
    return this.#moveBetween(false);
  }

  #moveBetween(isDown: boolean): boolean {
    let row: Row | null = this.#row;
    while (row !== null && row.owner !== null) {
      const owner: Template = row.owner;
      if (owner instanceof FractionTemplate || owner instanceof MixedTemplate) {
        const [from, to] = isDown ? [owner.numerator, owner.denominator] : [owner.denominator, owner.numerator];
        if (row === from) {
          this.#moveTo(to, to.count);
          return true;
        }
      }

      row = owner.container;
    }

    return false;
  }

  #moveTo(row: Row, place: number): void {
    this.#row = row;
    this.#place = place;
  }

  #insertEmpty(template: Template): boolean {
    if (!this.#canInsert(0)) {
      return false;
    }

    this.#row.insert(this.#place, template);
    this.#moveTo(template.fields[0]!, 0);
    return true;
  }

  /**
   * @param create Creates the template with the taken items as its first field.
   * @param next The field for the cursor if the items were taken, or null for the place after the template.
   */
  #insertTaking(create: (taken: Row) => Template, next: (template: Template) => Row | null): boolean {
    const count = Entry.countOperand(this.#row, this.#place);
    const start = this.#place - count;
    const depth = new Row(...this.#row.items.slice(start, this.#place).map((item) => item.clone())).depth;
    if (!this.#canInsert(depth)) {
      return false;
    }

    const template = create(new Row(...this.#row.cut(start, count)));
    this.#row.insert(start, template);
    const field = next(template);
    if (count === 0) {
      this.#moveTo(template.fields[0]!, 0);
    } else if (field !== null) {
      this.#moveTo(field, field.count);
    } else {
      this.#place = start + 1;
    }

    return true;
  }

  /** A fifth level, or a template in a full entry, is refused (D14). */
  #canInsert(depthOfTaken: number): boolean {
    return this.#top.size < Entry.largestSize && this.#row.level + 1 + depthOfTaken <= Entry.largestLevel;
  }
}

function indexOf(template: Template, field: Row): number {
  const index = template.fields.indexOf(field);
  if (index < 0) {
    throw new Error('The row is no field of its template.');
  }

  return index;
}
