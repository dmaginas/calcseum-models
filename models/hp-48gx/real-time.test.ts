import { beforeEach, expect, test } from 'vitest';
import { RealTime, type TimedEngine } from './real-time';

/**
 * The rules of Hp48gxView.Advance of Calcseum (REQ-10, REQ-11), and the decision of 2026-12-27 for a hidden page. The
 * engine notes what it gets.
 */
let calls: string[];
let advanced: number;
let added: number;
let time: RealTime;

const engine: TimedEngine = {
  advance(milliseconds) {
    calls.push(`advance ${milliseconds}`);
    advanced += milliseconds;
  },
  addTime(milliseconds) {
    calls.push(`addTime ${milliseconds}`);
    added += milliseconds;
  },
};

const start = 1_800_000_000_000;

beforeEach(() => {
  calls = [];
  advanced = 0;
  added = 0;
  time = new RealTime(engine, start);
});

test('a frame passes its time to the engine', () => {
  time.pass(start + 16);
  time.pass(start + 33);
  expect(calls).toEqual(['advance 16', 'advance 17']);
});

/** REQ-10: the page falls behind by 2 s. */
test('a long step emulates at most 100 ms, and the rest moves the clock', () => {
  time.pass(start + 2000);
  expect(advanced).toBe(100);
  expect(added).toBe(1900);
});

test('a step back below 1 s is waited for', () => {
  time.pass(start + 500);
  calls = [];
  time.pass(start + 100);
  time.pass(start + 499);
  expect(calls).toEqual([]);

  time.pass(start + 516);
  expect(calls).toEqual(['advance 16']);
});

test('a larger step back moves the clock back and goes on from there', () => {
  time.pass(start + 500);
  calls = [];
  time.pass(start - 1000);
  expect(calls).toEqual(['addTime -1500', 'advance 0']);

  time.pass(start - 984);
  expect(calls.at(-1)).toBe('advance 16');
});

/** REQ-11: hidden for 1 minute. */
test('a hidden page stands still, and the clock gets the missed minute at the return', () => {
  time.pass(start + 16);
  time.hide(start + 20);
  expect(calls).toEqual(['advance 16', 'advance 4']);
  calls = [];

  for (let now = start + 20; now < start + 60_020; now += 16) {
    time.pass(now);
  }

  expect(time.isHidden).toBe(true);
  expect(calls).toEqual([]);

  time.show(start + 60_020);
  expect(calls).toEqual(['addTime 60000']);
  time.pass(start + 60_036);
  expect(calls.at(-1)).toBe('advance 16');
});

test('a second hide or show changes nothing', () => {
  time.show(start + 10);
  time.hide(start + 10);
  time.hide(start + 5000);
  time.show(start + 6000);
  time.show(start + 9000);
  expect(calls).toEqual(['advance 10', 'addTime 5990']);
});

test('a step back while hidden is waited for after the return', () => {
  time.hide(start);
  time.show(start - 300);
  time.pass(start - 100);
  expect(calls).toEqual(['advance 0']);

  time.pass(start + 16);
  expect(calls.at(-1)).toBe('advance 16');
});
