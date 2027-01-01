import { DataEditor } from './data-editor';
import { EntrySymbol } from './items';
import { lazy } from './lazy';

/**
 * The menu of the key data in the data editor with its three tabs (section Data editor), and NAMES, the menu of the same
 * key while a formula is typed (section List formulas). The items of OPS open a `ListOperation`.
 */

/** A tab of a menu with tabs, as the screen shows it. */
export interface MenuTab {
  readonly title: string;
  readonly labels: readonly string[];
}

export const clearTab = 0;
export const formulaTab = 1;

/** OPS, whose items stand in the order of `listOperationKinds`. */
export const operationsTab = 2;

export const tabs = lazy<readonly MenuTab[]>(() => [
  { title: 'CLR', labels: ['Clear L1', 'Clear L2', 'Clear L3', 'Clear ALL'] },
  { title: 'FORMULA', labels: ['Add/Edit Frmla', 'Clear L1 Frmla', 'Clear L2 Frmla', 'Clear L3 Frmla', 'Clear ALL'] },
  { title: 'OPS', labels: ['Sort Sm-Lg...', 'Sort Lg-Sm...', 'Sequence...', 'Sum List...'] },
]);

/** NAMES (p. 47): one tab, whose items are the names of the lists. */
export const names = lazy<readonly MenuTab[]>(() => [
  { title: 'NAMES', labels: Array.from({ length: DataEditor.listCount }, (_, list) => EntrySymbol.ofList(list)) },
]);
