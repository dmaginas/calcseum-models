import { Hp48gxEmulator } from './emulator';
import type { Hp48gxRom } from './rom-file';
import { hashRom, unwrapState, wrapState } from './state-frame';

/** A storage that does not answer must not hold up the calculator, in milliseconds. */
export const longestAnswer = 2000;

/** Where the states lie, one under each key. Both functions can fail, or never answer. */
export interface StateStorage {
  /** The state under this key; undefined if there is none. */
  read(key: string): Promise<unknown>;

  /** Replaces the state under this key, completely or not at all. */
  write(key: string, state: Uint8Array): Promise<void>;
}

/** An emulator that goes on in the state of its ROM, or starts with an empty memory. */
export interface OpenedState {
  readonly emulator: Hp48gxEmulator;

  /**
   * Stores the state of this moment. It never fails, and it is done after {@link longestAnswer} at the latest. If the
   * state of the ROM could not be read, it stores nothing, so that an empty memory never replaces a good state.
   */
  keep(): Promise<void>;
}

/**
 * Keeps the memory of the calculator on the device, one state for each ROM, whatever the name of its file. Only this
 * module reaches the storage, and nothing may send a state.
 */
export class StateStore {
  readonly #storage: StateStorage;

  /** The newest state of each ROM that waits to be written, by the hash of the ROM. */
  readonly #waiting = new Map<string, { romHash: Uint8Array; content: Uint8Array }>();

  /** The writing of all states that wait, one after the other. It does not fail. */
  #writing: Promise<void> | undefined;

  /** {@link OpenedState.keep} has waited in vain for the writing, which still goes on. */
  #isHanging = false;

  constructor(storage: StateStorage = indexedDbStorage) {
    this.#storage = storage;
  }

  /**
   * It never fails, and it is done after {@link longestAnswer} at the latest. While a write hangs, a read would only wait
   * behind it, so it counts as failed at once: a change of the ROM has waited for the write already.
   */
  async open(rom: Hp48gxRom): Promise<OpenedState> {
    const found = this.#isHanging ? undefined : await limit(this.#find(rom));
    if (found === undefined) {
      return { emulator: new Hp48gxEmulator(rom), keep: () => Promise.resolve() };
    }

    const { romHash, emulator } = found;
    return { emulator, keep: () => this.#keep(romHash, emulator.save()) };
  }

  /**
   * The emulator in its stored state, or with an empty memory if there is none or if it is damaged. It is undefined if
   * there is a state that this engine cannot read; that one has to stay.
   */
  async #find(rom: Hp48gxRom): Promise<{ romHash: Uint8Array; emulator: Hp48gxEmulator } | undefined> {
    const romHash = await hashRom(rom);
    await this.#writing; // The last state of the same ROM can still be on its way.
    const state = await this.#storage.read(toKey(romHash));
    if (state === undefined) {
      return { romHash, emulator: new Hp48gxEmulator(rom) };
    }

    const content = state instanceof Uint8Array ? await unwrapState(romHash, state) : 'unknown';
    if (content === 'damaged') {
      return { romHash, emulator: new Hp48gxEmulator(rom) };
    }

    const emulator = content === 'unknown' ? undefined : Hp48gxEmulator.restore(rom, content);
    return emulator && { romHash, emulator };
  }

  async #keep(romHash: Uint8Array, content: Uint8Array): Promise<void> {
    this.#waiting.set(toKey(romHash), { romHash, content });
    const writing = (this.#writing ??= this.#writeAll());
    await limit(writing);
    if (this.#writing === writing) {
      this.#isHanging = true;
    }
  }

  async #writeAll(): Promise<void> {
    for (const [key, { romHash, content }] of this.#waiting) {
      this.#waiting.delete(key); // A newer state that comes meanwhile is added again, and its turn comes too.
      try {
        await this.#storage.write(key, await wrapState(romHash, content));
      } catch {
        // The state before stays, and the next one is written at its time.
      }
    }

    this.#writing = undefined;
    this.#isHanging = false;
  }
}

function toKey(romHash: Uint8Array): string {
  return Array.from(romHash, (value) => value.toString(16).padStart(2, '0')).join('');
}

/** The answer, or undefined if it fails or comes too late. */
async function limit<T>(answer: Promise<T>): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), longestAnswer);
  });
  try {
    return await Promise.race([answer, late]);
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

// All models of the repository share one origin, so the name of the database is that of the folder.
const databaseName = 'hp-48gx';
const storeName = 'states';

let database: Promise<IDBDatabase> | undefined;

/** A transaction that does not finish, for example because the page ends, leaves the state before it. */
const indexedDbStorage: StateStorage = {
  read: (key) => runTransaction('readonly', (store) => store.get(key)),
  write: async (key, state) => {
    await runTransaction('readwrite', (store) => store.put(state, key));
  },
};

async function runTransaction<T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const opened = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = opened.transaction(storeName, mode);
    const request = act(transaction.objectStore(storeName));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = transaction.onabort = () => reject(transaction.error);
  });
}

/** One connection for the whole page, so that reads and writes keep their order. After a failure, the next call tries again. */
function openDatabase(): Promise<IDBDatabase> {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => {
      const opened = request.result;
      // Another page needs a new form of the storage.
      opened.onversionchange = () => {
        database = undefined;
        opened.close();
      };
      opened.onclose = () => (database = undefined);
      resolve(opened);
    };
    request.onerror = () => reject(request.error);
  }).catch((error: unknown) => {
    database = undefined;
    throw error;
  });
  return database;
}
