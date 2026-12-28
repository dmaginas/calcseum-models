import { expect, test } from 'vitest';
import { KeepTimes } from './keep-times';

/** REQ-13: when the page stores the state; the times are our own choice, hp48gx-hardware.md, section 12.7. */

const frame = 20;

/** Lets frames pass and gives the times at which the state is stored. */
function follow(times: KeepTimes, from: number, to: number, isIdle: (now: number) => boolean, isKeyDown = (_: number) => false): number[] {
  const kept: number[] = [];
  for (let now = from; now < to; now += frame) {
    if (times.isDue(now, isIdle(now), isKeyDown(now))) {
      kept.push(now);
    }
  }

  return kept;
}

test('a key is stored once, half a second after it', () => {
  const times = new KeepTimes(0);
  expect(follow(times, 0, 1000, () => true)).toEqual([]);
  times.noteWork(1000);
  expect(follow(times, 1000, 10_000, () => true)).toEqual([1500]);
});

test('quick typing and a held key are stored once, at the end', () => {
  const times = new KeepTimes(0);
  const kept: number[] = [];
  for (let key = 0; key < 10; key++) {
    times.noteWork(200 * key);
    kept.push(...follow(times, 200 * key, 200 * (key + 1), () => true));
  }

  expect(kept).toEqual([]);
  expect(follow(times, 2000, 10_000, () => true, (now) => now <= 4000)).toEqual([4500]);
});

test('a calculation is stored when it ends, also one without a key', () => {
  const times = new KeepTimes(0);
  expect(follow(times, 0, 10_000, (now) => now >= 5000)).toEqual([5480]);
});

/** Otherwise a key would never count as done while the cursor blinks. */
test('short work without a key, such as the blinking cursor, neither stores nor delays', () => {
  const times = new KeepTimes(0);
  const isIdle = (now: number) => now % 500 >= 100;
  expect(follow(times, 0, 10_000, isIdle)).toEqual([]);
  times.noteWork(10_000);
  expect(follow(times, 10_000, 20_000, isIdle)).toEqual([10_600]);
});

test('without work and during a long calculation, the state is stored once a minute', () => {
  expect(follow(new KeepTimes(0), 0, 180_000, () => true)).toEqual([55_000, 110_000, 165_000]);

  const times = new KeepTimes(0);
  times.noteWork(0);
  expect(follow(times, 0, 120_000, (now) => now >= 70_000)).toEqual([55_000, 70_480]);
});
