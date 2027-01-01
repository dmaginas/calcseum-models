/** All models share one storage, so the name begins with the folder (decided 2027-01-01). */
export const stateName = 'ti-30x-plus.state';

type StateStorage = Pick<Storage, 'getItem' | 'setItem'>;

/**
 * Keeps the text of `Ti30xCalculator.keptText` after the page is closed, without knowing its format. With two windows, the
 * last change stays (decided 2027-01-01). The calculator also runs without the storage; then it keeps its values until
 * the page is closed.
 */
export class StateStore {
  readonly #getStorage: () => StateStorage;

  /** The text that the storage holds, or that the calculator started with: only another one is written. */
  #written: string | null = null;

  /** @param getStorage The browser can refuse the storage itself, so this can throw too. */
  constructor(getStorage: () => StateStorage = () => localStorage) {
    this.#getStorage = getStorage;
  }

  /** The kept text, or null if there is none or the browser refuses. The calculator checks it. */
  read(): string | null {
    try {
      return this.#getStorage().getItem(stateName);
    } catch {
      return null;
    }
  }

  /** The text of the calculator at its start, which needs not be written. */
  startWith(text: string): void {
    this.#written = text;
  }

  /** Stores the text if it changed. A failed write goes unnoticed, and the next key tries again. */
  write(text: string): void {
    if (text === this.#written) {
      return;
    }

    try {
      this.#getStorage().setItem(stateName, text);
      this.#written = text;
    } catch {
      // See above.
    }
  }
}
