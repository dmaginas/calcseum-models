import { El531thNumber } from './el531th-number';
import { NumberBase } from './number-base';
import { StatisticsFormulas } from './statistics-formulas';
import {
  DataError, DataItem, type DataItemKind, type StatisticsMode, type StatisticsValue, statisticsValues,
} from './statistics-mode';

export const maxDataItems = 100;

const once = El531thNumber.create(1, 0);

/** `y` is 0 in SD. `frequency` is null if none was typed; it is 1 then. */
interface DataSet {
  readonly x: El531thNumber;
  readonly y: El531thNumber;
  readonly frequency: El531thNumber | null;
}

const emptySet: DataSet = { x: El531thNumber.zero, y: El531thNumber.zero, frequency: null };

/**
 * The data of a statistics mode and what follows from them. It knows no keys, equations, or displays. The rules are in
 * el531th-behaviour.md, Statistics and Own choices for story 4.
 */
export class Statistics {
  readonly mode: StatisticsMode;

  #sets: DataSet[] = [];

  /** The place of the selected item among all items, from 0. */
  #selected: number | null = null;

  /** The items of a set in their order. A set without a frequency shows the frequency 1. */
  readonly #kinds: readonly DataItemKind[];

  constructor(mode: StatisticsMode) {
    this.mode = mode;
    this.#kinds = mode === 'SingleVariable' ? ['X', 'Frequency'] : ['X', 'Y', 'Frequency'];
  }

  get setCount(): number {
    return this.#sets.length;
  }

  get hasEarlierItem(): boolean {
    return this.#selected !== null && this.#selected > 0;
  }

  get hasLaterItem(): boolean {
    return this.#selected !== null && this.#selected < this.#itemCount - 1;
  }

  /** The item that `enter` corrects; null if it adds a set. */
  get selected(): DataItem | null {
    if (this.#selected === null) {
      return null;
    }

    const place = this.#placeOfSet(this.#selected);
    const kind = this.#kinds[this.#selected % this.#kinds.length]!;
    return new DataItem(kind, place + 1, getItem(this.#sets[place]!, kind));
  }

  /** The most values that `enter` takes. */
  get maxValues(): number {
    return this.#kinds.length - this.#firstKind;
  }

  /** The place of the selected item in its set; 0 for a new set. */
  get #firstKind(): number {
    return (this.#selected ?? 0) % this.#kinds.length;
  }

  get #itemCount(): number {
    return this.#sets.length * this.#kinds.length;
  }

  /** True if a mode has this value. */
  static has(mode: StatisticsMode, value: StatisticsValue): boolean {
    switch (value) {
      case 'CoefficientC':
        return mode === 'Quadratic';
      case 'Correlation':
        return mode !== 'SingleVariable' && mode !== 'Quadratic';
      default:
        return mode !== 'SingleVariable'
          || statisticsValues.indexOf(value) <= statisticsValues.indexOf('SumXSquared');
    }
  }

  clear(): void {
    this.#sets = [];
    this.#selected = null;
  }

  /**
   * Adds a data set, or corrects the selected item and the ones after it in its set. After an error, the data are the
   * same as before.
   * @param values x, then y except in SD, then the frequency if there is one; or those from the selected item on.
   */
  enter(values: readonly El531thNumber[]): DataError | null {
    const minValues = this.#selected === null ? this.#kinds.length - 1 : 1; // Only the frequency of a new set can be missing.
    if (values.length < minValues || values.length > this.maxValues) {
      return DataError.WrongCount;
    }

    const changed = this.#selected === null ? null : this.#placeOfSet(this.#selected);
    let set = changed === null ? emptySet : this.#sets[changed]!;
    for (const [i, value] of values.entries()) {
      const kind = this.#kinds[this.#firstKind + i]!;
      if (!this.#isSuitable(kind, value)) {
        return DataError.Unsuitable;
      }

      set = withItem(set, kind, value);
    }

    return this.#store(set, changed);
  }

  /** Enters the last data set once more. There must be data. */
  repeat(): DataError | null {
    const last = this.#sets.at(-1);
    if (last === undefined) {
      throw new Error('There are no data.');
    }

    return this.#store(last, null);
  }

  /**
   * Deletes the whole set of the selected item. The later ones move up, and no item is selected then. An item must be
   * selected.
   */
  deleteSelected(): void {
    if (this.#selected === null) {
      throw new Error('No item is selected.');
    }

    this.#sets.splice(this.#placeOfSet(this.#selected), 1);
    this.#selected = null;
  }

  endSelection(): void {
    this.#selected = null;
  }

  /** Selects the next item, or the first one if none is selected. False if there is none. */
  selectNext(): boolean {
    return this.#select(this.#selected === null ? 0 : this.#selected + 1);
  }

  /** Selects the item before, or the last one if none is selected. False if there is none. */
  selectPrevious(): boolean {
    return this.#select((this.#selected ?? this.#itemCount) - 1);
  }

  /** False without data. */
  selectFirst(): boolean {
    return this.#select(0);
  }

  /**
   * A value of the statistics, rounded to 14 digits.
   * @throws ArithmeticError A denominator is 0, or a sum or the value is 10^100 or more.
   */
  calculate(value: StatisticsValue): El531thNumber {
    if (!Statistics.has(this.mode, value)) {
      throw new Error(`${this.mode} has no ${value}.`);
    }

    return this.#createFormulas().calculate(value);
  }

  /**
   * x': the x of a y. In QUAD there can be two.
   * @throws ArithmeticError There is no such x, or a number is 10^100 or more.
   */
  estimateX(y: El531thNumber): [first: El531thNumber, second: El531thNumber | null] {
    return this.#createFormulas().estimateX(y);
  }

  /**
   * y': the y of an x.
   * @throws ArithmeticError There is no such y, or a number is 10^100 or more.
   */
  estimateY(x: El531thNumber): El531thNumber {
    return this.#createFormulas().estimateY(x);
  }

  #createFormulas(): StatisticsFormulas {
    return new StatisticsFormulas(
      this.mode, this.#sets.map(({ x, y, frequency }) => ({ x, y, frequency: frequency ?? once })));
  }

  #placeOfSet(item: number): number {
    return Math.floor(item / this.#kinds.length);
  }

  #select(place: number): boolean {
    if (place < 0 || place >= this.#itemCount) {
      return false;
    }

    this.#selected = place;
    return true;
  }

  #isSuitable(kind: DataItemKind, value: El531thNumber): boolean {
    const mode = this.mode;
    if (kind === 'Frequency') {
      const whole = NumberBase.findWhole(value);
      return whole !== null && whole >= 1n;
    }

    if (kind === 'X' ? mode === 'Logarithmic' || mode === 'Power' : mode === 'Exponential' || mode === 'Power') {
      return !value.isZero && !value.isNegative;
    }

    return !(kind === 'X' && mode === 'Inverse' && value.isZero);
  }

  /** @param place The set that is replaced; null for a new one. */
  #store(set: DataSet, place: number | null): DataError | null {
    // A frequency counts as an item only if it was typed.
    const countItems = (counted: DataSet) => this.#kinds.length - (counted.frequency === null ? 1 : 0);
    const count = this.#sets.reduce((sum, counted) => sum + countItems(counted), 0) + countItems(set)
      - (place === null ? 0 : countItems(this.#sets[place]!));
    if (count > maxDataItems) {
      return DataError.TooMany;
    }

    if (place === null) {
      this.#sets.push(set);
    } else {
      this.#sets[place] = set;
    }

    return null;
  }
}

function getItem(set: DataSet, kind: DataItemKind): El531thNumber {
  switch (kind) {
    case 'X':
      return set.x;
    case 'Y':
      return set.y;
    case 'Frequency':
      return set.frequency ?? once;
  }
}

/** A frequency that is almost whole becomes whole. */
function withItem(set: DataSet, kind: DataItemKind, value: El531thNumber): DataSet {
  switch (kind) {
    case 'X':
      return { ...set, x: value };
    case 'Y':
      return { ...set, y: value };
    case 'Frequency':
      return { ...set, frequency: El531thNumber.create(NumberBase.cut(value), 0) };
  }
}
