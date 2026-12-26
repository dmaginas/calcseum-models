import { expect, test } from 'vitest';
import { bar, semibold, text, textIn, transform } from './label-part';

/** The edges of the points of a path with absolute commands; for straight lines, those of its outline. */
function findEdges(d: string) {
  const xs: number[] = [];
  const ys: number[] = [];
  let command = '';
  let index = 0;
  for (const token of d.match(/[A-Z]|-?[\d.]+/g) ?? []) {
    if (/[A-Z]/.test(token)) {
      [command, index] = [token, 0];
    } else if (command === 'H' || (command !== 'V' && index++ % 2 === 0)) {
      xs.push(Number(token));
    } else {
      ys.push(Number(token));
    }
  }

  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
}

test('transform scales and moves x and y, also of H and V', () => {
  expect(transform('M1 2 3 4H5V6Q7 8 9 10Z', 2, 100, 3, 1000)).toBe('M 102 1006 106 1012 H 110 V 1018 Q 114 1024 118 1030 Z');
  expect(() => transform('m 1 2', 1, 0, 1, 0)).toThrow(/relative/);
});

test('letters on a baseline fill their width, and the reference letter has the height', () => {
  const edges = findEdges(text('H', semibold, 100, 150, 500, 20).d);
  expect(edges.left).toBeCloseTo(100, 2);
  expect(edges.right).toBeCloseTo(150, 2);
  expect(edges.top).toBeCloseTo(480, 2);
  expect(edges.bottom).toBeCloseTo(500, 2);
});

test('letters in a box fill it', () => {
  const edges = findEdges(textIn('E', semibold, { x: 10, y: 20, width: 30, height: 40 }).d);
  for (const [side, expected] of Object.entries({ left: 10, top: 20, right: 40, bottom: 60 })) {
    expect(edges[side as keyof typeof edges], side).toBeCloseTo(expected, 2);
  }
});

test('a missing letter is an error', () => {
  expect(() => text('Ж', semibold, 0, 1, 0, 1)).toThrow(/missing/);
});

test('a bar is a filled rectangle around its middle', () => {
  expect(bar(1, 5, 10, 2)).toEqual({ d: 'M 1,9 L 5,9 L 5,11 L 1,11 Z', stroke: 0, isFilled: true });
});
