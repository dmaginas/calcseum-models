import { numberPlaces } from './display';
import { randomItems } from './random-numbers';

export type MenuKind =
  | 'SetUp' | 'Notation' | 'Tab' | 'Mode' | 'Statistics' | 'MemoryClear' | 'ConfirmMemory' | 'ConfirmReset' | 'Random';

/** The items of each screen. The digits count on over the screens. */
const screens: Record<MenuKind, readonly (readonly string[])[]> = {
  SetUp: [['FSE', 'TAB']],
  Notation: [['FIX', 'SCI', 'ENG'], ['NORM1', 'NORM2']],
  Tab: [['TAB 0-9']],
  Mode: [['NORMAL', 'STAT']],
  Statistics: [['SD', 'LINE', 'QUAD'], ['EXP', 'LOG', 'PWR'], ['INV']], // As in `statisticsModes`.
  MemoryClear: [['MEM', 'RESET']],
  ConfirmMemory: [['CLEAR MEM?']],
  ConfirmReset: [['RESET?']],
  Random: [randomItems.slice(0, 2), randomItems.slice(2)],
};

/** A menu in the display: its items in the upper line and their digits below. `selected` is the item that ENT chooses. */
export class Menu {
  readonly kind: MenuKind;
  readonly selected: number;

  constructor(kind: MenuKind, selected = 0) {
    this.kind = kind;
    this.selected = selected;
  }

  private get screens(): readonly (readonly string[])[] {
    return screens[this.kind];
  }

  private get itemCount(): number {
    return this.screens.reduce((sum, screen) => sum + screen.length, 0);
  }

  get hasEarlierScreen(): boolean {
    return this.findScreen().first > 0;
  }

  get hasLaterScreen(): boolean {
    const { items, first } = this.findScreen();
    return first + items.length < this.itemCount;
  }

  get items(): string {
    return this.findScreen().items.join(' ');
  }

  /** The column of the selected item in the upper line; null if the menu waits for a digit. */
  get selectedColumn(): number | null {
    return this.kind === 'Tab' ? null : this.findColumn(this.selected - this.findScreen().first);
  }

  /** Each digit is in the column of its item. */
  get digitLine(): string {
    if (this.kind === 'Tab') {
      return '';
    }

    const { items, first } = this.findScreen();
    const line = Array.from({ length: numberPlaces }, () => ' ');
    for (let i = 0; i < items.length; i++) {
      line[this.findColumn(i)] = String(first + i);
    }

    return line.join('');
  }

  /** With RANDOM, a digit only selects its item; the numbers begin with ENT. */
  get needsConfirmation(): boolean {
    return this.kind === 'Random';
  }

  /** True if ENT or this digit chooses something. */
  hasItem(digit: number): boolean {
    return this.kind === 'Tab' || digit < this.itemCount;
  }

  select(selected: number): Menu {
    return new Menu(this.kind, selected);
  }

  move(step: number): Menu {
    return this.select(Math.min(Math.max(this.selected + step, 0), this.itemCount - 1));
  }

  /** Goes to the first item of the next screen, if there is one. */
  showLaterScreen(): Menu {
    const { items, first } = this.findScreen();
    return this.hasLaterScreen ? this.select(first + items.length) : this;
  }

  /** Goes to the first item of the screen before, if there is one. */
  showEarlierScreen(): Menu {
    if (!this.hasEarlierScreen) {
      return this;
    }

    const lastOfScreen = this.select(this.findScreen().first - 1);
    return this.select(lastOfScreen.findScreen().first);
  }

  private findScreen(): { items: readonly string[]; first: number } {
    let first = 0;
    for (const screen of this.screens) {
      if (this.selected < first + screen.length) {
        return { items: screen, first };
      }

      first += screen.length;
    }

    throw new Error(`The menu ${this.kind} has no item ${this.selected}.`);
  }

  private findColumn(item: number): number {
    return this.findScreen().items.slice(0, item).reduce((sum, text) => sum + text.length + 1, 0);
  }
}
