import { expect, it } from 'vitest';
import { sans, serif, text, textIn, turn, write } from './label-part';
import { findBox } from './test-edges';

/** cfx400-look.md, Front labels and Keys, as LabelPart.cs of Calcseum. */

it('stretches letters to their box, with the outline inside it', () => {
  const onBaseline = findBox([text('CFX-400', { font: sans, stroke: 1 }, 192, 267, 35, 9)]);
  expect(onBaseline.x).toBeCloseTo(192, 2);
  expect(onBaseline.width).toBeCloseTo(75, 2);

  const filled = findBox([textIn('M', { font: sans, stroke: 0.5 }, { x: 75, y: 69, width: 5, height: 7 })]);
  expect([filled.x, filled.y, filled.width, filled.height].map((value) => Math.round(value * 100) / 100)).toEqual([75, 69, 5, 7]);
});

it('writes in the own width of the letters, but not wider than the room', () => {
  const run = { text: 'DEG', style: { font: sans } };
  const [free, narrow] = [findBox(write(50, 20, 7, 100, run)), findBox(write(50, 20, 7, 10, run))];
  expect(free.width).toBeGreaterThan(12);
  expect(narrow.width).toBeLessThanOrEqual(10);
  expect(narrow.height).toBeCloseTo(free.height, 2);
});

it('sets raised pieces higher and smaller', () => {
  const [base, raised] = write(50, 20, 10, 100, { text: 'H', style: { font: sans } }, { text: 'H', style: { font: sans }, size: 0.5, rise: 0.5 });
  expect(findBox([base!]).height).toBeCloseTo(10, 2);
  expect(findBox([raised!]).height).toBeCloseTo(5, 2);
  expect(findBox([raised!]).y).toBeCloseTo(10, 2);
});

it('turns letters around the point 0, 0', () => {
  const part = text('H', { font: sans }, 10, 20, 5, 4); // y 1 to 5
  expect(findBox([turn(part, true)])).toEqual({ x: -5, y: 10, width: 4, height: 10 });
  expect(findBox([turn(part, false)])).toEqual({ x: 1, y: -20, width: 4, height: 10 });
});

it('names a missing letter', () => {
  expect(() => write(0, 0, 1, 1, { text: 'ä', style: { font: serif } })).toThrow('extract-glyphs.py');
});
