import { expect, test } from 'vitest';
import { DisplaySigns, type El531thDisplay } from './display';
import { dotCharacters, findDots } from './dot-matrix';
import { drawDisplay } from './liquid-crystal-display';

const empty: El531thDisplay = { equation: '', cursorPlace: null, cursorForm: 'Insert', number: '', exponent: '', signs: 0 };

test('each character of the upper line has 5 × 7 places', () => {
  for (const character of dotCharacters()) {
    for (const { column, row } of findDots(character)) {
      expect(column).toBeLessThan(5);
      expect(row).toBeLessThan(7);
    }
  }

  expect(findDots(' ')).toEqual([]);
  expect(findDots('-')).toEqual([1, 2, 3].map((column) => ({ column, row: 3 })));
});

test('an empty display draws nothing', () => {
  expect(drawDisplay(empty)).toEqual([]);
});

test('each lit part is drawn once', () => {
  expect(drawDisplay({ ...empty, signs: DisplaySigns.Deg | DisplaySigns.Memory })).toHaveLength(3); // DE, G, and M
  expect(drawDisplay({ ...empty, equation: '12', cursorPlace: 2 })).toHaveLength(2); // The dots and the cursor
  expect(drawDisplay({ ...empty, number: "-1'234.5" })).toHaveLength(8); // −, 5 digits, and 2 marks
  expect(drawDisplay({ ...empty, number: '1.', exponent: '-5' })).toHaveLength(5); // Digit, point, sign, digit, ×10
  expect(drawDisplay({ ...empty, signs: DisplaySigns.Binary })).toHaveLength(1);
});

test('an unknown character is an error', () => {
  expect(() => drawDisplay({ ...empty, number: 'x' })).toThrow(/cannot show/);
  expect(() => drawDisplay({ ...empty, equation: '@' })).toThrow(/cannot show/);
});
