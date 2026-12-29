import { expect, test, vi } from 'vitest';
import { Cfx400Watch } from './cfx400-watch';
import { newKeptState, writeKeptState } from './cfx400-kept-state';
import { writeDisplay } from './display-text';
import { stateName, StateStore } from './state-store';
import { readWallClock } from './wall-clock';

/** The storage of the browser, with a substitute. The numbers of the requirements are those of epic-casio-cfx400. */

const state = { ...newKeptState, difference: 300_000, is24Hour: true, alarmMinute: 450, isAlarmOn: true };
const text = writeKeptState(state);

function createStorage(stored: string | null = null) {
  return { getItem: vi.fn((_: string) => stored), setItem: vi.fn((_: string, value: string) => void (stored = value)) };
}

/** REQ-17, decided 2026-12-29: the name of the state, and what is written comes back. */
test('a changed state is written once and comes back', () => {
  const storage = createStorage();
  const store = new StateStore(() => storage);
  expect(store.read()).toBeUndefined();
  store.write(newKeptState);
  expect(storage.setItem).not.toHaveBeenCalled();
  store.write(state);
  store.write(state);
  expect(storage.setItem.mock.calls).toEqual([['cfx-400.state', text]]);
  expect(stateName).toBe('cfx-400.state');
  expect(new StateStore(() => storage).read()).toEqual(state);
});

/** REQ-17, own choice: the state is written only after a key that changes it. */
test('a state that did not change since the last visit is not written', () => {
  const storage = createStorage(text);
  const store = new StateStore(() => storage);
  store.write(store.read()!);
  expect(storage.setItem).not.toHaveBeenCalled();
});

/** REQ-18, own choice: a damaged state is a new watch, and stays until the next change. */
test.each([
  'abc', text.replace('"is24Hour":true,', ''), text.replace('"0E0"', '"1234567890123E0"'),
])('the damaged state %s gives a new watch', (damaged) => {
  const storage = createStorage(damaged);
  const store = new StateStore(() => storage);
  expect(store.read()).toBeUndefined();
  store.write(newKeptState);
  expect(storage.setItem).not.toHaveBeenCalled();
  store.write(state);
  expect(store.read()).toEqual(state);
});

/** REQ-17, own choice: a storage that refuses gives no error, and the watch keeps its values. */
test.each([
  ['on access', () => { throw new Error('refused'); }],
  ['on reading', () => ({ ...createStorage(), getItem: () => { throw new Error('refused'); } })],
  ['on writing', () => ({ ...createStorage(), setItem: () => { throw new Error('refused'); } })],
] as const)('a storage that throws %s goes unnoticed', (_, getStorage) => {
  const store = new StateStore(getStorage);
  const watch = new Cfx400Watch(Date.UTC(2026, 5, 30, 22, 58, 50), store.read());
  watch.press('A');
  store.write(watch.kept);
  expect(writeDisplay(watch.display)).toBe('TU 6-30 22:58 50');
  expect(store.read()).toBeUndefined();
});

/** REQ-09, own choice: the local time as if it were UTC, also in summer. */
test('the wall clock is the local time without a zone', () => {
  expect(readWallClock(new Date(2026, 6, 1, 14, 5, 6, 789))).toBe(Date.UTC(2026, 6, 1, 14, 5, 6, 789));
  expect(readWallClock(new Date(2026, 0, 31, 23, 59, 59, 1))).toBe(Date.UTC(2026, 0, 31, 23, 59, 59, 1));
});
