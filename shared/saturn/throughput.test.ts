import { expect, test } from 'vitest';
import { createLoop, loop, measure, run } from './throughput.ts';

/** REQ-02: the loop of the measurement runs. The speed itself is measured by hand on the page in `throughput`. */

test('REQ-02: the loop of the measurement stays in the loop', () => {
  const processor = createLoop();

  run(processor, 1_000_000);

  expect(processor.time).toBeGreaterThanOrEqual(1_000_000);
  expect(processor.pc).toBeGreaterThanOrEqual(loop.first);
  expect(processor.pc).toBeLessThanOrEqual(loop.last);
});

test('REQ-02: the measurement gives units per second', () => {
  expect(measure(20, () => performance.now())).toBeGreaterThan(0);
});
