import { expect, test } from 'vitest';
import { bar, bold, box, type Font, italic, light, pointer, regular, semibold, text, textIn, transform } from './label-part';
import { findEdges } from './test-edges';

test('transform scales and moves x and y, also of H and V', () => {
  expect(transform('M1 2 3 4H5V6Q7 8 9 10Z', 2, 100, 3, 1000)).toBe('M 102 1006 106 1012 H 110 V 1018 Q 114 1024 118 1030 Z');
  expect(() => transform('m 1 2', 1, 0, 1, 0)).toThrow(/relative/);
});

test('letters on a baseline fill their width, and the reference letter has the height', () => {
  const edges = findEdges([text('H', semibold, 100, 150, 500, 20)]);
  expect(edges.left).toBeCloseTo(100, 2);
  expect(edges.right).toBeCloseTo(150, 2);
  expect(edges.top).toBeCloseTo(480, 2);
  expect(edges.bottom).toBeCloseTo(500, 2);
});

test('letters in a box fill it', () => {
  const edges = findEdges([textIn('E', semibold, { x: 10, y: 20, width: 30, height: 40 })]);
  for (const [side, expected] of Object.entries({ left: 10, top: 20, right: 40, bottom: 60 })) {
    expect(edges[side as keyof typeof edges], side).toBeCloseTo(expected, 2);
  }
});

test('a missing letter is an error', () => {
  expect(() => text('Ж', semibold, 0, 1, 0, 1)).toThrow(/missing/);
});

test('bars, boxes, and triangles have their edges', () => {
  expect(bar(1, 5, 10, 2)).toEqual({ d: 'M 1,9 L 5,9 L 5,11 L 1,11 Z', stroke: 0, isFilled: true });
  expect(findEdges([box({ x: 10, y: 20, width: 14, height: 15 }, 3)])).toEqual({ left: 10, right: 24, top: 20, bottom: 35 });
  expect(pointer(20, 10, 50, 8).d).toBe('M 20,46 L 10,50 L 20,54 Z');
});

/** ti30x-look.md, Labels: without its own font, a label would have the right size but another shape. */
test('each weight has its own letters', () => {
  const thickness = (font: Font) => {
    const [left, , right] = font.glyphs['-']?.box ?? font.glyphs['!']?.box ?? font.glyphs['l']!.box!;
    return right! - left!;
  };
  expect(thickness(light)).toBeLessThan(thickness(regular));
  expect(semibold.glyphs['l']!.path).not.toBe(light.glyphs['l']!.path);
  expect(bold.glyphs['-']!.path).not.toBe(semibold.glyphs['-']!.path);
  expect(italic.glyphs['e']!.path).not.toBe(semibold.glyphs['e']!.path);
});
