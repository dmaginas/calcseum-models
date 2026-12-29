import { type Cfx400KeptState, newKeptState, readKeptState, writeKeptState } from './cfx400-kept-state';

/** All models share one storage, so the name begins with the folder (decided 2026-12-29). */
export const stateName = 'cfx-400.state';

type StateStorage = Pick<Storage, 'getItem' | 'setItem'>;

/**
 * Keeps the state of the watch after the page is closed. With two windows, the last change stays (decided 2026-12-29). The
 * watch also runs without the storage; then it keeps its values until the page is closed.
 */
export class StateStore {
  readonly #getStorage: () => StateStorage;

  /** What the watch had before, so that only a change is written. */
  #last: string;

  /** @param getStorage The browser can refuse the storage itself, so this can throw too. */
  constructor(getStorage: () => StateStorage = () => localStorage) {
    this.#getStorage = getStorage;
    this.#last = writeKeptState(this.read() ?? newKeptState);
  }

  /** The kept state, or undefined for a new watch: nothing is stored, it is damaged, or the browser refuses. */
  read(): Cfx400KeptState | undefined {
    try {
      return readKeptState(this.#getStorage().getItem(stateName) ?? '');
    } catch {
      return undefined;
    }
  }

  /**
   * Stores the state if it differs from the one before. A failed write goes unnoticed: the values stay in the watch until
   * the page is closed.
   */
  write(state: Cfx400KeptState): void {
    const text = writeKeptState(state);
    if (text === this.#last) {
      return;
    }

    this.#last = text;
    try {
      this.#getStorage().setItem(stateName, text);
    } catch {
      // See above.
    }
  }
}
