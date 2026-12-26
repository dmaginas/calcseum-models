/**
 * Gives the invaders of the game, 0 to 9: random ones, or those of a test. The browser tests write them into the address, for
 * example `?digits=296229`; after them come zeros.
 */
export function createDigitSource(search: string): () => number {
  const digits = new URLSearchParams(search).get('digits');
  return digits === null || !/^\d*$/.test(digits) ? () => Math.floor(Math.random() * 10) : createDigitQueue(digits);
}

/** These digits one after the other, and then zeros. */
export function createDigitQueue(digits: string): () => number {
  const queue = Array.from(digits, Number);
  return () => queue.shift() ?? 0;
}
