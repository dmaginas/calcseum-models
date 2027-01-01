import { DataEditor } from './data-editor';
import { Functions } from './functions';
import { Row, Texts } from './items';
import type { ListFormula } from './list-formula';
import * as ModeMenu from './mode-menu';
import type { Statistics } from './statistics';
import { TableSetup } from './table-setup';
import type { HistoryPair } from './ti30x-calculator';
import { Ti30xResult } from './ti30x-result';

/**
 * All that the calculator keeps while it is off and after it is closed (Own choices of story 6: What is kept). Its start and
 * 2nd [reset] 2 take `newKeptState`, so that no part can be forgotten in one of them. `ans` and the result for ◂▸≈ are those
 * of the newest line of the history. `KeptStateText` writes and reads it.
 */
export interface KeptState {
  readonly settings: ModeMenu.ModeSettings;

  /** In the order of `Texts.variables`. */
  readonly variables: readonly Ti30xResult[];

  /** The oldest line first. */
  readonly history: readonly HistoryPair[];

  /** L1, L2, and L3. */
  readonly lists: readonly KeptList[];

  /** The last statistics or regression with their title; null before the first ones. */
  readonly statistics: { readonly title: string; readonly values: Statistics } | null;

  /** The texts of f(x) and g(x). */
  readonly functions: readonly Row[];
  readonly table: KeptTable;

  /** The text of 2nd [set op]. */
  readonly operation: Row;

  /** 2nd [op] has given no result since the operation was stored, so its counter starts again. */
  readonly isOperationNew: boolean;

  /** The text of 2nd [expr-eval]. */
  readonly expression: Row;

  /** The state of the random numbers, which a reset leaves alone. */
  readonly random: number;
}

/** A list of the data editor. */
export interface KeptList {
  readonly elements: readonly Ti30xResult[];
  readonly formula: ListFormula | null;
}

/** What TABLE SETUP keeps (p. 51). */
export interface KeptTable {
  readonly start: Row;
  readonly step: Row;

  /** `x = ?` is set, and not Auto. */
  readonly isAsked: boolean;
}

/** A reset calculator (p. 11). Each call gives rows of its own, because a row can change. */
export const newKeptState = (random: number): KeptState => ({
  settings: ModeMenu.defaultSettings(),
  variables: [...Texts.variables].map(() => Ti30xResult.zero),
  history: [],
  lists: Array.from({ length: DataEditor.listCount }, () => ({ elements: [], formula: null })),
  statistics: null,
  functions: Array.from({ length: Functions.count }, () => new Row()),
  table: new TableSetup().keep(),
  operation: new Row(),
  isOperationNew: false,
  expression: new Row(),
  random,
});
