/** The items that a menu shows below its title. */
export const menuItems = 3;

/**
 * The chosen item of a menu that is longer than the screen, for example RECALL VAR or a tab of math, and the first item
 * that it shows.
 */
export class ListChoice {
  static readonly first = new ListChoice(0, 0);

  readonly item: number;
  readonly top: number;

  constructor(item: number, top: number) {
    this.item = item;
    this.top = top;
  }

  /** ▲: the item above; on the first one it stays. */
  up(): ListChoice {
    return this.item === 0 ? this : new ListChoice(this.item - 1, Math.min(this.top, this.item - 1));
  }

  /** ▼: the item below; on the last one it stays. */
  down(count: number): ListChoice {
    return this.item === count - 1
      ? this
      : new ListChoice(this.item + 1, Math.max(this.top, this.item + 1 - (menuItems - 1)));
  }

  /** Another item, taken by its number; the shown items move only if it is not one of them. */
  moveTo(item: number): ListChoice {
    return new ListChoice(item, Math.min(Math.max(this.top, item - (menuItems - 1), 0), item));
  }

  /** ▲ in the menu of the statistics and in StatVars: the first item goes to the last one (p. 36, 40). */
  upRound(count: number): ListChoice {
    return this.item === 0 ? new ListChoice(count - 1, Math.max(0, count - menuItems)) : this.up();
  }

  /** ▼ there: the last item goes to the first one (own choice). */
  downRound(count: number): ListChoice {
    return this.item === count - 1 ? ListChoice.first : this.down(count);
  }
}
