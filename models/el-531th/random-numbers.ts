import { El531thNumber } from './el531th-number';

/** The items in the order of their digits in the menu. */
export const randomItems = ['RAN', 'DICE', 'COIN', 'INT'] as const;

/** The function RANDOM: the chosen item and its numbers. `next` gives a random integer from 0 to below its argument. */
export class RandomNumbers {
  #item = 0;

  readonly #next: (count: number) => number;

  constructor(next: (count: number) => number) {
    this.#next = next;
  }

  get name(): string {
    return randomItems[this.#item]!;
  }

  choose(item: number): void {
    this.#item = item;
  }

  draw(): El531thNumber {
    switch (this.#item) {
      case 0:
        return El531thNumber.create(this.#next(1000), -3);
      case 1:
        return El531thNumber.create(this.#next(6) + 1, 0);
      case 2:
        return El531thNumber.create(this.#next(2), 0);
      default:
        return El531thNumber.create(this.#next(100), 0);
    }
  }
}
