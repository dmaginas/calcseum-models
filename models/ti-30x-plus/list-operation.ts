import * as Arithmetic from './arithmetic';
import { DataEditor } from './data-editor';
import type { Row } from './items';
import * as NumberFunctions from './number-functions';
import { Rational } from './rational';
import * as Series from './series';
import { ActionRow, ChoiceRow, FieldRow, NextPageRow, type PageRow, SetupPages } from './setup-pages';
import { Ti30xException } from './ti30x-error';
import { Ti30xNumber } from './ti30x-number';
import { Ti30xResult } from './ti30x-result';
import { Value } from './value';

/** The items of the menu OPS in their order (p. 47). */
export const listOperationKinds = ['SortUp', 'SortDown', 'Sequence', 'Sum'] as const;

export type ListOperationKind = (typeof listOperationKinds)[number];

/**
 * The pages that an item of OPS opens over the data editor (section OPS), and what they do with a list. A sort has one page;
 * a sequence has two, and a sum one before its result.
 */
export class ListOperation extends SetupPages {
  /** The fields of the second page of SEQUENCE FILL (p. 48). */
  static readonly expression = 0;
  static readonly start = 1;
  static readonly end = 2;
  static readonly stepSize = 3;

  /** The length that a list can have, on the first page of SEQUENCE FILL and in the message List Dimension (p. 47, 64). */
  static readonly listLengths = '1≤dim(list)≤50';

  readonly kind: ListOperationKind;
  readonly #list: ChoiceRow;

  /** EXPR opens empty, the others with 1 (own choice). */
  readonly #fields: readonly FieldRow[] = [
    new FieldRow('EXPR IN x:'), new FieldRow('START x:', '1'), new FieldRow('END x:', '1'), new FieldRow('STEP SIZE:', '1'),
  ];
  protected readonly pages: readonly (readonly PageRow[])[];

  constructor(kind: ListOperationKind) {
    super();
    this.kind = kind;
    this.#list = ChoiceRow.ofLists(kind === 'Sequence' ? 'FILL LIST:' : kind === 'Sum' ? 'SUM LIST:' : 'SORT LIST:');
    this.pages = kind === 'Sequence'
      ? [[this.#list, new NextPageRow(ListOperation.listLengths)], [...this.#fields, new ActionRow('SEQUENCE FILL')]]
      : [[this.#list, new ActionRow(kind === 'Sum' ? 'CALC' : 'SORT')]];
  }

  get title(): string | null {
    switch (this.kind) {
      case 'SortUp': return 'SORT SM-LG';
      case 'SortDown': return 'SORT LG-SM';
      case 'Sequence': return this.isOnFirstPage ? 'SEQUENCE FILL' : null;
      default: return 'SUM LIST';
    }
  }

  get resultName(): string {
    return 'SUM OF LIST=';
  }

  /** The list that is sorted, filled, or summed, counted from 0. */
  get list(): number {
    return this.#list.setItem;
  }

  /** The texts of the fields of a sequence. */
  get fields(): readonly Row[] {
    return this.#fields.map((row) => row.text);
  }

  /**
   * The elements by their size, each in its exact form. Elements with the same 13 digits keep their order, also from large
   * to small (own choice).
   */
  static sort(list: readonly Ti30xResult[], isDescending: boolean): readonly Ti30xResult[] {
    return list
      .map((element) => ({ element, digits: Ti30xNumber.fromRational(element.answer.number).toRational() }))
      .sort((left, right) => (isDescending ? right.digits.compareTo(left.digits) : left.digits.compareTo(right.digits)))
      .map(({ element }) => element);
  }

  /**
   * The sum of a list by the rules of +, so that it stays exact where they allow it (own choice).
   * @throws Ti30xException List Dimension for an empty list (p. 62 to 65), or Overflow.
   */
  static sum(list: readonly Ti30xResult[]): Ti30xResult {
    if (list.length === 0) {
      throw new Ti30xException('ListDimension');
    }

    const total = Series.evaluate(
      false, Value.exact(Rational.one), Value.exact(Rational.fromInteger(list.length)), () => {},
      (place) => list[Number(place.number.numerator) - 1]!.answer);
    return Ti30xResult.choose(total, true, false);
  }

  /**
   * The values of a sequence: EXPR for x = START + k × STEP up to END, in the order of the errors of the own choices. The
   * terms of all elements count together.
   * @param fields EXPR, START, END, and STEP SIZE.
   * @param evaluate Evaluates a field, for an element with the value of x and the count of the terms.
   * @throws Ti30xException Syntax in any field, what START, END, or STEP SIZE throws, Step size, List Dimension, or what the
   * first element that fails throws.
   */
  static sequence(
    fields: readonly Row[], evaluate: (field: Row, x: Value | null, terms: Series.TermCount | null) => Ti30xResult,
  ): readonly Ti30xResult[] {
    SetupPages.checkFields(fields);
    const start = evaluate(fields[ListOperation.start]!, null, null).answer;
    const end = evaluate(fields[ListOperation.end]!, null, null).answer;
    const step = evaluate(fields[ListOperation.stepSize]!, null, null).answer;
    if (step.number.isZero) {
      throw new Ti30xException('StepSize');
    }

    const count = countElements(start, end, step);
    const terms = new Series.TermCount();
    const values: Ti30xResult[] = [];
    for (let k = 0; k < count; k++) {
      const x = Arithmetic.add(start, Arithmetic.multiply(Value.exact(Rational.fromInteger(k)), step));
      values.push(evaluate(fields[ListOperation.expression]!, x, terms));
    }

    return values;
  }
}

/**
 * The number of elements, by the rules of − and ÷: multiples of π and roots are divided exactly, and a decimal step such as
 * 0.3333333333333 reaches 1 (own choice).
 * @throws Ti30xException List Dimension for none or more than 50.
 */
function countElements(start: Value, end: Value, step: Value): number {
  let steps: Rational;
  try {
    steps = NumberFunctions.floor(Arithmetic.divide(Arithmetic.subtract(end, start), step)).number;
  } catch (error) {
    throw error instanceof Ti30xException && error.error === 'Overflow' ? new Ti30xException('ListDimension') : error;
  }

  if (steps.sign < 0 || steps.isAtLeast(Rational.fromInteger(DataEditor.largestLength))) {
    throw new Ti30xException('ListDimension');
  }

  return Number(steps.numerator) + 1;
}
