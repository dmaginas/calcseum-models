import { El531thNumber } from './el531th-number';
import { El531thValue } from './el531th-value';

export const memoryNames = ['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M', 'Answer'] as const;

/** One of the memories; `Answer` is ANS, the last result. */
export type Memory = (typeof memoryNames)[number];

const zero = new El531thValue(El531thNumber.zero);

/** The ten memories. After the start, all are 0. They live only while the page is open. */
export class Memories {
  readonly #values = new Map<Memory, El531thValue>();

  get(memory: Memory): El531thValue {
    return this.#values.get(memory) ?? zero;
  }

  set(memory: Memory, value: El531thValue): void {
    this.#values.set(memory, value);
  }

  /** M has its own way of clearing. */
  clearAllButM(): void {
    const m = this.get('M');
    this.#values.clear();
    this.set('M', m);
  }
}
