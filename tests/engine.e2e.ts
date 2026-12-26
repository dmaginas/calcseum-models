import { type APIRequestContext, expect, test } from '@playwright/test';
import { cases } from './cases.ts';
import { modelsPort } from './ports.ts';

/** REQ-39: the PHP engine without its page. One browser is enough, because none takes part. */
test.skip(({ browserName }) => browserName !== 'chromium', 'No browser takes part');

const start = { entry: '', left: 0, operation: '', hasError: false };

const send = (request: APIRequestContext, data: unknown) =>
  request.post(`http://127.0.0.1:${modelsPort}/php-example/engine.php`, { data });

test('it calculates like the engine of the other example, with all keys at once and one by one', async ({ request }) => {
  for (const [keys, display] of cases.filter(([keys]) => keys !== '')) {
    const answer = await (await send(request, { state: null, keys: [...keys] })).json();
    expect(answer.display, keys).toBe(display);

    let single = { state: null, display: '' };
    for (const key of keys) {
      single = await (await send(request, { state: single.state, keys: [key] })).json();
    }

    expect(single.display, keys).toBe(display);
  }
});

const forged: [string, unknown][] = [
  ['no JSON', 'x'],
  ['no object', '5'],
  ['no keys', { state: start }],
  ['an empty list of keys', { state: start, keys: [] }],
  ['keys that are no list', { state: start, keys: { a: '1' } }],
  ['an unknown key', { state: start, keys: ['1', 'x'] }],
  ['two characters as key', { state: start, keys: ['12'] }],
  ['a number as key', { state: start, keys: [1] }],
  ['too many keys', { state: start, keys: Array(2_000).fill('1') }],
  ['a state of another kind', { state: 'x', keys: ['1'] }],
  ['an empty state', { state: {}, keys: ['1'] }],
  ['an additional part', { state: { ...start, more: 1 }, keys: ['1'] }],
  ['a number as entry', { state: { ...start, entry: 1 }, keys: ['1'] }],
  ['code as entry', { state: { ...start, entry: '<b>' }, keys: ['1'] }],
  ['an entry with a new line', { state: { ...start, entry: '1\n' }, keys: ['1'] }],
  ['an entry that is too long', { state: { ...start, entry: '12345678901' }, keys: ['1'] }],
  ['a text as result', { state: { ...start, left: '1' }, keys: ['1'] }],
  ['a result that is too large', { state: { ...start, left: 1e10 }, keys: ['1'] }],
  ['an unknown operation', { state: { ...start, operation: '%' }, keys: ['1'] }],
  ['a text as error', { state: { ...start, hasError: 'no' }, keys: ['1'] }],
];
for (const [name, data] of forged) {
  test(`it refuses ${name}`, async ({ request }) => {
    const answer = await send(request, data);
    expect(answer.status()).toBe(400);
    expect(await answer.text()).toBe('{"error":"The state or a key is not valid."}');
  });
}

test('it refuses a request without content', async ({ request }) => {
  const answer = await request.get(`http://127.0.0.1:${modelsPort}/php-example/engine.php`);
  expect(answer.status()).toBe(400);
});
