import { expect, test } from 'vitest';
import { drawSign } from './status-font';

const show = (label: string) => drawSign(label).map((row) => row.map((isDark) => (isDark ? '#' : '.')).join(''));

/** ti30x-look.md, Display: letters 5 dots high and 3 or 4 wide, one dot apart. */
test('the letters of a sign are one dot apart', () => {
  expect(show('L1')).toEqual(['#...#.', '#..##.', '#...#.', '#...#.', '##.###']);
});

test('the D of DEG is narrower', () => {
  expect(show('DEG')[0]).toBe('##..###..###');
  expect(show('RAD')[0]).toBe('###...##..###.');
});

test('an unknown letter is an error', () => {
  expect(() => drawSign('Q')).toThrow(/no sign/);
});
