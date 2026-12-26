import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { KeyQueue, RefusedError } from './key-queue.js';

/** REQ-39 of the epic in Calcseum. The engine of these tests only joins the keys that it gets. */
type Request = { state: unknown; keys: string[] };

const answer = ({ state, keys }: Request) => {
  const text = `${state ?? ''}${keys.join('')}`;
  return { state: text, display: text };
};

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

function create(send: (request: Request, count: number) => Promise<ReturnType<typeof answer>>) {
  const requests: Request[] = [];
  const shown: [string | undefined, boolean][] = [];
  const queue = new KeyQueue(
    (request) => send(request, requests.push(request)),
    (display, isWaiting) => shown.push([display, isWaiting]),
  );
  const press = (keys: string) => [...keys].forEach((key) => queue.press(key));
  return { press, requests, shown };
}

const wait = (time: number) => new Promise((resolve) => setTimeout(resolve, time));

test('keys that are pressed during a request go together with the next one', async () => {
  const { press, requests, shown } = create(async (request) => {
    await wait(200);
    return answer(request);
  });
  press('12+3=');
  await vi.advanceTimersByTimeAsync(500);

  expect(requests).toEqual([{ state: null, keys: ['1'] }, { state: '1', keys: ['2', '+', '3', '='] }]);
  expect(shown.at(-1)).toEqual(['12+3=', false]);
  expect(shown).toContainEqual(['1', true]);
});

test('after a lost answer, the same keys are sent again after a second', async () => {
  const { press, requests, shown } = create((request, count) =>
    count === 2 ? Promise.reject(new TypeError('lost')) : Promise.resolve(answer(request)));
  press('1');
  await vi.advanceTimersByTimeAsync(0);
  press('2');
  await vi.advanceTimersByTimeAsync(0);
  press('3');
  await vi.advanceTimersByTimeAsync(900);
  expect(requests).toHaveLength(2);
  expect(shown.at(-1)).toEqual([undefined, true]);

  await vi.advanceTimersByTimeAsync(200);
  expect(requests.slice(1)).toEqual([{ state: '1', keys: ['2'] }, { state: '1', keys: ['2', '3'] }]);
  expect(shown.at(-1)).toEqual(['123', false]);
});

test('a request has at most 100 keys', async () => {
  const { press, requests, shown } = create((request) => Promise.resolve(answer(request)));
  press('1'.repeat(250));
  await vi.advanceTimersByTimeAsync(0);
  expect(Math.max(...requests.map(({ keys }) => keys.length))).toBe(100);
  expect(shown.at(-1)).toEqual(['1'.repeat(250), false]);
});

test('a refused request is not repeated, and the next key starts anew', async () => {
  const { press, requests, shown } = create((request, count) =>
    count === 2 ? Promise.reject(new RefusedError()) : Promise.resolve(answer(request)));
  press('1');
  await vi.advanceTimersByTimeAsync(0);
  press('2');
  await vi.advanceTimersByTimeAsync(5_000);
  expect(requests).toHaveLength(2);
  expect(shown.at(-1)).toEqual(['Error', false]);

  press('3');
  await vi.advanceTimersByTimeAsync(0);
  expect(requests.at(-1)).toEqual({ state: null, keys: ['3'] });
  expect(shown.at(-1)).toEqual(['3', false]);
});
