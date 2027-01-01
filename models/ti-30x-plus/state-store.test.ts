import { expect, test, vi } from 'vitest';
import { press, readNewestPair } from './shared-cases';
import { stateName, StateStore } from './state-store';
import { Ti30xCalculator } from './ti30x-calculator';

/** The storage of the browser, with a substitute. The numbers of the requirements are those of epic-ti30x-plus. */

function createStorage(stored: string | null = null) {
  return { getItem: vi.fn((_: string) => stored), setItem: vi.fn((_: string, value: string) => void (stored = value)) };
}

/** A calculator with its storage, as Ti30x.svelte joins them. */
function open(getStorage: () => Pick<Storage, 'getItem' | 'setItem'>) {
  const store = new StateStore(getStorage);
  const calculator = new Ti30xCalculator(7, store.read());
  store.startWith(calculator.keptText);
  return {
    calculator,
    press(keys: string): void {
      press(calculator, keys);
      store.write(calculator.keptText);
    },
  };
}

/** REQ-24, decided 2027-01-01: the name of the state; own choice of story 6: a change is written, and comes back. */
test('a changed state is written once and comes back', () => {
  const storage = createStorage();
  const first = open(() => storage);
  first.press('5');
  expect(storage.setItem).not.toHaveBeenCalled(); // An unfinished entry is not kept.
  first.press('sto→ x enter');
  first.press('clear');
  expect(storage.setItem.mock.calls).toEqual([['ti-30x-plus.state', first.calculator.keptText]]);
  expect(stateName).toBe('ti-30x-plus.state');

  const second = open(() => storage);
  second.press('x + 1 enter');
  expect(readNewestPair(second.calculator.screen)).toBe('x+1|6');
});

/** REQ-25, own choice of story 6: a damaged state is a reset calculator, and stays until the next change. */
test.each(['abc', '', '{}', '{"format":2}'])('the damaged state %s gives a reset calculator', (damaged) => {
  const storage = createStorage(damaged);
  const { calculator, press } = open(() => storage);
  expect(calculator.keptText).toBe(new Ti30xCalculator(7).keptText);
  press('1');
  expect(storage.setItem).not.toHaveBeenCalled();
  press('enter');
  expect(open(() => storage).calculator.keptText).toBe(calculator.keptText);
});

/** REQ-24, decided 2027-01-01: with two windows, the last change stays. */
test('the last of two windows that changes the state keeps it', () => {
  const storage = createStorage();
  const [first, second] = [open(() => storage), open(() => storage)];
  first.press('1 sto→ x enter');
  second.press('2 sto→ x enter');
  first.press('3'); // No change, so nothing is written.
  expect(open(() => storage).calculator.keptText).toBe(second.calculator.keptText);
});

/** REQ-24, own choice: a storage that refuses gives no error, and the calculator keeps its values. */
test.each([
  ['on access', () => { throw new Error('refused'); }],
  ['on reading', () => ({ ...createStorage(), getItem: () => { throw new Error('refused'); } })],
  ['on writing', () => ({ ...createStorage(), setItem: () => { throw new Error('refused'); } })],
] as const)('a storage that throws %s goes unnoticed', (_, getStorage) => {
  const { calculator, press } = open(getStorage);
  press('5 sto→ x enter');
  press('x x² enter');
  expect(readNewestPair(calculator.screen)).toBe('x²|25');
});

/** Own choice of story 6: a write that fails is tried again. */
test('the next key tries a failed write again', () => {
  const storage = createStorage();
  storage.setItem.mockImplementationOnce(() => { throw new Error('full'); });
  const { calculator, press } = open(() => storage);
  press('1 enter');
  expect(storage.getItem(stateName)).toBeNull();
  press('clear');
  expect(storage.getItem(stateName)).toBe(calculator.keptText);
});
