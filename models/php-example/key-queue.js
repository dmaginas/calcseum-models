/** As many keys as one request may have. */
const longest = 100;

const pause = 1_000;

/** The server says that it will never accept this request. */
export class RefusedError extends Error {}

/**
 * Sends keys to an engine that answers late. Only one request is on its way at a time, and it has all keys that waited
 * until then, so none is lost and none overtakes another. It knows nothing of the page.
 */
export class KeyQueue {
  /** @type {string[]} */
  #waiting = [];

  #isRunning = false;

  /** The state of the engine, as the server sent it last. @type {unknown} */
  #state = null;

  #send;
  #show;

  /**
   * @param {(request: { state: unknown, keys: string[] }) => Promise<{ state: unknown, display: string }>} send
   * @param {(display: string | undefined, isWaiting: boolean) => void} show Without a display, the old one stays.
   */
  constructor(send, show) {
    this.#send = send;
    this.#show = show;
  }

  /** @param {string} key */
  press(key) {
    this.#waiting.push(key);
    this.#show(undefined, true);
    if (!this.#isRunning) {
      void this.#run();
    }
  }

  async #run() {
    this.#isRunning = true;
    while (this.#waiting.length > 0) {
      const keys = this.#waiting.slice(0, longest);
      try {
        const { state, display } = await this.#send({ state: this.#state, keys });
        this.#state = state;
        this.#waiting.splice(0, keys.length);
        this.#show(display, this.#waiting.length > 0);
      } catch (error) {
        if (error instanceof RefusedError) {
          // The same request again would never end, for example after an update of the server. Start anew.
          this.#state = null;
          this.#waiting = [];
          this.#show('Error', false);
        } else {
          await new Promise((resolve) => setTimeout(resolve, pause));
        }
      }
    }

    this.#isRunning = false;
  }
}
