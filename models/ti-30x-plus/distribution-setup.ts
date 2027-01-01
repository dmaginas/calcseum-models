import { DataEditor } from './data-editor';
import * as Distributions from './distributions';
import { type Row, Texts } from './items';
import { lazy } from './lazy';
import * as NumberFunctions from './number-functions';
import { Rational } from './rational';
import { ActionRow, ChoiceRow, FieldRow, type PageRow, SetupPages } from './setup-pages';
import { type Ti30xError, Ti30xException } from './ti30x-error';
import { Ti30xResult } from './ti30x-result';
import * as Trigonometry from './trigonometry';
import { Value } from './value';

/** The items of the tab DISTR in their order (p. 32). */
export const distributionKinds = [
  'NormalPdf', 'NormalCdf', 'InverseNormal', 'BinomialPdf', 'BinomialCdf', 'PoissonPdf', 'PoissonCdf',
] as const;

export type DistributionKind = (typeof distributionKinds)[number];

/** The items of the row x:, counted from 0. */
const listItem = 1;
const allItem = 2;

/**
 * The pages that an item of DISTR opens over the home screen (section Distributions; own choice Pages), and what CALC
 * calculates from them.
 */
export class DistributionSetup extends SetupPages {
  /** The names of the functions, which are the items of the tab and the titles of the pages. */
  static readonly names: () => readonly string[] = lazy(() =>
    ['Normalpdf', 'Normalcdf', 'invNormal', 'Binomialpdf', 'Binomialcdf', 'Poissonpdf', 'Poissoncdf']);

  readonly #kind: DistributionKind;

  /** x: SINGLE, LIST, and for a binomial distribution ALL (p. 33). */
  readonly #range: ChoiceRow;

  /** The fields with the default values of p. 32 and 33; the others open empty (own choice). */
  readonly #x = new FieldRow('x=');
  readonly #mean: FieldRow;
  readonly #deviation = new FieldRow('sigma=', '1');
  readonly #lower = new FieldRow('LOWERbnd=', Texts.negative, '1', Texts.exponent, '9', '9');
  readonly #upper = new FieldRow('UPPERbnd=', '1', Texts.exponent, '9', '9');
  readonly #area = new FieldRow('area=', '1');
  readonly #trials = new FieldRow('TRIALS=n=');
  readonly #success = new FieldRow('p(SUCCESS)=');

  readonly #source = ChoiceRow.ofLists('xLIST:');
  readonly #targetRow = ChoiceRow.ofLists('SAVE TO:', 1);
  readonly #calculateRow = new ActionRow('CALC');

  constructor(kind: DistributionKind) {
    super();
    this.#kind = kind;
    this.#mean = new FieldRow('mu=', this.#isPoisson ? '1' : '0');
    this.#range = new ChoiceRow('x:', this.#isBinomial ? ['SINGLE', 'LIST', 'ALL'] : ['SINGLE', 'LIST'], 0, true);
  }

  /** From the second page on, the chosen SINGLE, LIST, or ALL stands behind the name (p. 41). */
  get title(): string {
    const name = DistributionSetup.names()[distributionKinds.indexOf(this.#kind)]!;
    return this.#isNormal || this.isOnFirstPage ? name : `${name} ${this.#range.items[this.#range.setItem]}`;
  }

  get resultName(): string {
    return 'VALUE=';
  }

  /** The list that LIST and ALL fill, counted from 0; null for a single value. */
  get targetList(): number | null {
    return this.#range.setItem > 0 ? this.#targetRow.setItem : null;
  }

  get #isBinomial(): boolean {
    return this.#kind === 'BinomialPdf' || this.#kind === 'BinomialCdf';
  }

  get #isPoisson(): boolean {
    return this.#kind === 'PoissonPdf' || this.#kind === 'PoissonCdf';
  }

  get #isNormal(): boolean {
    return !this.#isBinomial && !this.#isPoisson;
  }

  get #isCumulative(): boolean {
    return this.#kind === 'BinomialCdf' || this.#kind === 'PoissonCdf';
  }

  protected get pages(): readonly (readonly PageRow[])[] {
    switch (this.#kind) {
      case 'NormalPdf': return [[this.#x, this.#mean, this.#deviation, this.#calculateRow]];
      case 'NormalCdf': return [[this.#mean, this.#deviation], [this.#lower, this.#upper, this.#calculateRow]];
      case 'InverseNormal': return [[this.#area, this.#mean, this.#deviation, this.#calculateRow]];
      default: return [
        [this.#range],
        this.#isBinomial ? [this.#trials, this.#success] : [this.#mean],
        this.#range.setItem === listItem ? [this.#source, this.#targetRow, this.#calculateRow]
          : this.#range.setItem === allItem ? [this.#targetRow, this.#calculateRow]
            : [this.#x, this.#calculateRow],
      ];
    }
  }

  /**
   * The value, or those of a list, in the order of the errors of the own choices: Syntax in any field, other errors of the
   * fields, their conditions in the order of the pages, Break, List Dimension, and then a wrong x in the list.
   * @param lists L1, L2, and L3.
   * @param evaluate Evaluates a field.
   * @throws Ti30xException One of these errors, or Overflow.
   */
  calculate(
    lists: readonly (readonly Ti30xResult[])[], evaluate: (field: Row) => Ti30xResult): readonly Ti30xResult[] {
    const fields = this.pages.flat().filter((row) => row instanceof FieldRow);
    SetupPages.checkFields(fields.map((field) => field.text));
    const values = new Map(fields.map((field) => [field, evaluate(field.text).answer]));

    // An exact root or multiple of π has far more than 13 digits.
    const number = (field: FieldRow): Rational => Trigonometry.approximate(values.get(field)!);

    const deviation = (): Rational => {
      const value = number(this.#deviation);
      if (value.sign <= 0) {
        throw new Ti30xException('Deviation');
      }

      return value;
    };

    const probability = (field: FieldRow, error: Ti30xError): Rational => {
      const value = number(field);
      if (value.sign < 0 || value.isGreater(Rational.one)) {
        throw new Ti30xException(error);
      }

      return value;
    };

    const normalProbability = (): Rational => {
      const width = deviation();
      const lower = number(this.#lower);
      const upper = number(this.#upper);
      if (lower.isGreater(upper)) {
        throw new Ti30xException('Bounds');
      }

      return Distributions.normalProbability(lower, upper, number(this.#mean), width);
    };

    // Null without a field for x.
    const singleX = (): readonly bigint[] | null => {
      const x = values.get(this.#x);
      return x === undefined ? null : [natural(x)];
    };

    const listOfX = (): readonly bigint[] => {
      const list = lists[this.#source.setItem]!;
      if (list.length === 0) {
        throw new Ti30xException('ListDimension');
      }

      return list.map((element) => natural(element.answer));
    };

    const binomial = (): readonly Rational[] => {
      const trials = natural(values.get(this.#trials)!);
      const isAll = this.#range.setItem === allItem;
      if (isAll && trials >= DataEditor.largestLength) {
        throw new Ti30xException('Trials');
      }

      const success = probability(this.#success, 'Probability');
      const single = singleX();
      checkCount(trials);
      return Distributions.binomial(
        this.#isCumulative, Number(trials), success,
        isAll ? Array.from({ length: Number(trials) + 1 }, (_, x) => BigInt(x)) : single ?? listOfX());
    };

    const poisson = (): readonly Rational[] => {
      const mean = number(this.#mean);
      if (mean.sign <= 0) {
        throw new Ti30xException('Mean');
      }

      const events = singleX() ?? listOfX();
      checkCount(events.reduce((most, x) => (x > most ? x : most)));
      return Distributions.poisson(this.#isCumulative, mean, events);
    };

    const calculateAll = (): readonly Rational[] => {
      switch (this.#kind) {
        case 'NormalPdf': return [Distributions.normalDensity(number(this.#x), number(this.#mean), deviation())];
        case 'NormalCdf': return [normalProbability()];
        case 'InverseNormal': {
          const area = probability(this.#area, 'Area');
          return [Distributions.normalInverse(area, number(this.#mean), deviation())];
        }

        default: return this.#isBinomial ? binomial() : poisson();
      }
    };

    // Rounded only here, once, and always a decimal number.
    return calculateAll().map((result) => Ti30xResult.choose(Value.decimal(result), false, false));
  }
}

/** @throws Ti30xException Break: the calculation would take too long (own choice). */
function checkCount(count: bigint): void {
  if (count > Distributions.most) {
    throw new Ti30xException('Break');
  }
}

/** @throws Ti30xException Whole number. */
function natural(value: Value): bigint {
  const whole = NumberFunctions.wholeOf(value);
  if (whole === null || whole < 0n) {
    throw new Ti30xException('WholeNumber');
  }

  return whole;
}
