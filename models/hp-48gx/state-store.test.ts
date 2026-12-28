import { afterEach, expect, test, vi } from 'vitest';
import { OwnRom } from './own-rom';
import type { Hp48gxRom } from './rom-file';
import { hashRom, wrapState } from './state-frame';
import { type OpenedState, type StateStorage, StateStore } from './state-store';

/** REQ-13, REQ-14: which state is stored and which stays, with a substitute for the storage of the browser. */

const rom = OwnRom.createTimerCounter().toRom();
const other = OwnRom.createTimerCounter().toRom('Y');

const keyOf = async (of: Hp48gxRom) => Buffer.from(await hashRom(of)).toString('hex');
const key = await keyOf(rom);

class Memory implements StateStorage {
  readonly states = new Map<string, unknown>();

  read(key: string): Promise<unknown> {
    return Promise.resolve(this.states.get(key));
  }

  write(key: string, state: Uint8Array): Promise<void> {
    this.states.set(key, state);
    return Promise.resolve();
  }
}

/** How far the program has counted. */
const readCount = ({ emulator }: OpenedState) => emulator.machine.ram[OwnRom.counterPlace]!;

async function keepAfter(storage: StateStorage, milliseconds: number, of = rom): Promise<OpenedState> {
  const opened = await new StateStore(storage).open(of);
  opened.emulator.advance(milliseconds);
  await opened.keep();
  return opened;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('the next visit goes on in the state', async () => {
  const storage = new Memory();
  const before = await keepAfter(storage, 300);
  expect(readCount(before)).toBeGreaterThan(1);

  const opened = await new StateStore(storage).open(rom);
  expect(opened.emulator.save()).toEqual(before.emulator.save());
});

test('each ROM has a state of its own', async () => {
  const storage = new Memory();
  const before = await keepAfter(storage, 300);
  expect(readCount(await new StateStore(storage).open(other))).toBe(0);
  await keepAfter(storage, 600, other);

  expect([...storage.states.keys()].sort()).toEqual([key, await keyOf(other)].sort());
  expect(readCount(await new StateStore(storage).open(rom))).toBe(readCount(before));
});

test('a damaged state gives an empty memory and is replaced', async () => {
  const storage = new Memory();
  await keepAfter(storage, 300);
  const good = storage.states.get(key) as Uint8Array;
  const changed = good.slice();
  changed[1000]! ^= 1;
  for (const damaged of [good.slice(0, 1000), changed, new Uint8Array(0)]) {
    storage.states.set(key, damaged);
    const opened = await new StateStore(storage).open(rom);
    expect(readCount(opened)).toBe(0);
    expect(storage.states.get(key)).toBe(damaged);

    await opened.keep();
    expect(storage.states.get(key)).not.toBe(damaged);
    expect((await new StateStore(storage).open(rom)).emulator.save()).toEqual(opened.emulator.save());
  }
});

test('a state that this engine cannot read gives an empty memory and stays', async () => {
  const storage = new Memory();
  const before = await keepAfter(storage, 300);
  const romHash = await hashRom(rom);
  const content = before.emulator.save();
  // Slot 2 takes no card of 64 KB (hp48gx-hardware.md, 12.6).
  const cardSize = 65_536;
  const withCard = new Uint8Array(content.length + cardSize);
  withCard.set(content);
  new DataView(withCard.buffer).setInt32(content.length - 4, cardSize, true);
  for (const unknown of [await wrapState(romHash, content, 3), await wrapState(romHash, withCard), { version: 3 }, null]) {
    storage.states.set(key, unknown);
    const opened = await keepAfter(storage, 100);
    expect(readCount(opened)).toBeLessThan(readCount(before));
    expect(storage.states.get(key)).toBe(unknown);
  }
});

test('after a read that failed, nothing is stored until the file arrives again', async () => {
  const storage = new Memory();
  const before = await keepAfter(storage, 300);
  const state = storage.states.get(key);
  const store = new StateStore(storage);
  const read = vi.spyOn(storage, 'read').mockRejectedValueOnce(new Error('Not readable'));

  const opened = await store.open(rom);
  expect(readCount(opened)).toBe(0);
  await opened.keep();
  expect(storage.states.get(key)).toBe(state);

  expect(readCount(await store.open(rom))).toBe(readCount(before));
  expect(read).toHaveBeenCalledTimes(2);
});

test('a read that comes after 2 seconds counts as failed', async () => {
  const storage = new Memory();
  await keepAfter(storage, 300);
  const state = storage.states.get(key);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  let answer = (_: unknown) => {};
  const isAsked = new Promise<void>((resolve) => {
    vi.spyOn(storage, 'read').mockImplementationOnce(() => {
      resolve();
      return new Promise((resolve) => (answer = resolve));
    });
  });

  const opening = new StateStore(storage).open(rom);
  await isAsked;
  vi.advanceTimersByTime(2000);
  const opened = await opening;
  answer(state);
  expect(readCount(opened)).toBe(0);
  await opened.keep();
  expect(storage.states.get(key)).toBe(state);
});

test('without SHA-256, as without HTTPS, the calculator runs and nothing is stored', async () => {
  const storage = new Memory();
  vi.stubGlobal('crypto', {});
  const opened = await keepAfter(storage, 300);
  expect(readCount(opened)).toBeGreaterThan(1);
  expect(storage.states.size).toBe(0);
});

test('a write that fails is no error, and the next one counts', async () => {
  const storage = new Memory();
  vi.spyOn(storage, 'write').mockRejectedValueOnce(new Error('No room'));
  const opened = await keepAfter(storage, 300);
  expect(storage.states.size).toBe(0);
  await opened.keep();
  expect(storage.states.size).toBe(1);
});

test('a write that hangs delays for 2 seconds, and then only the newest state of each ROM follows', async () => {
  const storage = new Memory();
  const store = new StateStore(storage);
  const [one, two] = [await store.open(rom), await store.open(other)];
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  let finish = () => {};
  const write = vi.spyOn(storage, 'write');
  const isAsked = new Promise<void>((resolve) => {
    write.mockImplementationOnce(() => {
      resolve();
      return new Promise((resolve) => (finish = resolve));
    });
  });

  const keeping = [one.keep()];
  await isAsked;
  for (let i = 0; i < 5; i++) {
    one.emulator.advance(100);
    keeping.push(one.keep());
  }

  keeping.push(two.keep());
  vi.advanceTimersByTime(2000);
  await Promise.all(keeping);
  expect(storage.states.size).toBe(0);

  // No timer goes on from here, so this would never end if it waited again.
  const blocked = await store.open(rom);
  expect(readCount(blocked)).toBe(0);
  await blocked.keep();

  finish();
  await vi.waitFor(() => expect(storage.states.size).toBe(2));
  expect(write).toHaveBeenCalledTimes(3);
  await blocked.keep();
  expect(write).toHaveBeenCalledTimes(3);
  const opened = await store.open(rom);
  expect(opened.emulator.save()).toEqual(one.emulator.save());
  await opened.keep();
  expect(write).toHaveBeenCalledTimes(4);
});

test('a read waits for the state of the same ROM that is on its way', async () => {
  const storage = new Memory();
  const store = new StateStore(storage);
  const before = await store.open(rom);
  before.emulator.advance(300);

  const keeping = before.keep();
  const opened = await store.open(rom);
  await keeping;
  expect(opened.emulator.save()).toEqual(before.emulator.save());
});
