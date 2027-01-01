import { Evaluator } from './evaluator';
import { FunctionTable } from './function-table';
import { Functions } from './functions';
import type { Row } from './items';
import type { KeptTable } from './kept-state';
import { lazy } from './lazy';
import type { TermCount } from './series';
import { ActionRow, ChoiceRow, FieldRow, type PageRow, SetupPages } from './setup-pages';
import { Ti30xException } from './ti30x-error';
import type { Ti30xResult } from './ti30x-result';
import type { Value } from './value';

/**
 * TABLE SETUP (section Function table): the first x and the step of the table, or `x = ?`, with which the user types each
 * x. Unlike the pages of OPS and DISTR, it keeps its texts and its choice until a reset.
 */
export class TableSetup extends SetupPages {
  /** Its items have no label before them (p. 50). */
  static readonly modes: () => readonly string[] = lazy(() => ['Auto', 'x = ?']);

  readonly #start = new FieldRow('Start=', '0');
  readonly #step = new FieldRow('Step=', '1');
  readonly #mode = new ChoiceRow('', TableSetup.modes());
  protected readonly pages: readonly (readonly PageRow[])[];

  /** @param kept What was kept before; null for the texts and the choice of a reset. */
  constructor(kept: KeptTable | null = null) {
    super();
    this.pages = [[this.#start, this.#step, this.#mode, new ActionRow('CALC')]];
    if (kept !== null) {
      this.#start.text = kept.start;
      this.#step.text = kept.step;
      this.#mode.setItem = kept.isAsked ? 1 : 0;
    }
  }

  /**
   * The texts and the choice, which stay when the calculator is closed.
   * @param typed The text that is being typed into the chosen field; null if no field is open.
   */
  keep(typed: Row | null = null): KeptTable {
    return {
      start: this.#textOf(this.#start, typed), step: this.#textOf(this.#step, typed), isAsked: this.#mode.setItem === 1,
    };
  }

  #textOf(field: FieldRow, typed: Row | null): Row {
    return typed !== null && this.field === field ? typed : field.text;
  }

  get title(): string {
    return 'TABLE SETUP';
  }

  /** The table has its own screen, so no single result is ever shown here. */
  get resultName(): string {
    return '';
  }

  /**
   * Makes the table, after all checks in the order of the own choices.
   * @param functions The texts of f(x) and g(x), which can be wrong.
   * @param evaluate Evaluates Start or Step.
   * @param valueOf The value of a function, counted from 0, at an x, with the count of the terms; null if it has none
   * there.
   * @throws Ti30xException Invalid function, Syntax, Memory limit, Expression is too long, Step size, what Start or Step
   * throws, or Break.
   */
  createTable(
    functions: Functions, evaluate: (field: Row) => Ti30xResult,
    valueOf: (index: number, x: Value, terms: TermCount) => Ti30xResult | null): FunctionTable {
    const columns = functions.withText;
    if (columns.length === 0) {
      throw new Ti30xException('InvalidFunction');
    }

    functions.checkSyntax(columns);
    const isAuto = this.#mode.setItem === 0;
    if (isAuto) {
      SetupPages.checkFields([this.#start.text, this.#step.text]);
    }

    functions.checkUse(columns);
    for (const index of columns) {
      // Also with x = ?, where CALC calculates no cell yet.
      Evaluator.checkNesting(Functions.callOf(index), functions);
    }

    if (!isAuto) {
      return new FunctionTable(columns, valueOf);
    }

    const start = evaluate(this.#start.text).answer;
    const step = evaluate(this.#step.text).answer;
    if (step.number.isZero) {
      throw new Ti30xException('StepSize');
    }

    return new FunctionTable(columns, valueOf, { start, step });
  }
}
