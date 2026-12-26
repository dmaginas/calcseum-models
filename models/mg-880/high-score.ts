/** All models share one storage, so the name begins with the folder. */
export const highScoreName = 'mg-880.high-score';

type ScoreStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** Keeps the high score after the page is closed. The game also runs without the storage. */
export class HighScore {
  readonly #getStorage: () => ScoreStorage;

  /** The highest score of this page, also if the browser refuses to store it. */
  #highest = 0;

  /** @param getStorage The browser can refuse the storage itself, so this can throw too. */
  constructor(getStorage: () => ScoreStorage = () => localStorage) {
    this.#getStorage = getStorage;
  }

  /** 0 if there is no usable value. */
  read(): number {
    return Math.max(this.#highest, this.#readStored());
  }

  /** A higher score in the storage stays: a second window can have written it. */
  raise(score: number): void {
    this.#highest = Math.max(this.#highest, score);
    if (score <= this.#readStored()) {
      return;
    }

    try {
      this.#getStorage().setItem(highScoreName, String(score).padStart(6, '0'));
    } catch {
      // The high score stays in the memory until the page is closed.
    }
  }

  #readStored(): number {
    try {
      const text = this.#getStorage().getItem(highScoreName) ?? '';
      return /^\d{1,6}$/.test(text) ? Number(text) : 0;
    } catch {
      return 0;
    }
  }
}
