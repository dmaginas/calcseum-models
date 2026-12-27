import { describe, expect, it } from 'vitest';
import { frontLabels } from './front-labels';
import { findKeyLabels } from './key-labels';
import { keyPlaces } from './key-places';
import { centeredText, findPathEdges, parsePath, sans, serif, text, textIn } from './label-part';

/** hp48gx-look.md, Labels, as LabelPart.cs of Calcseum. */
describe('label parts', () => {
  it('reads the absolute commands of a path', () => {
    expect(parsePath('M1 2H5V7L3 4Q1 1 0 0C1 2 3 4 5 6Z')).toEqual([
      { command: 'M', points: [{ x: 1, y: 2 }] }, { command: 'L', points: [{ x: 5, y: 2 }] },
      { command: 'L', points: [{ x: 5, y: 7 }] }, { command: 'L', points: [{ x: 3, y: 4 }] },
      { command: 'Q', points: [{ x: 1, y: 1 }, { x: 0, y: 0 }] },
      { command: 'C', points: [{ x: 1, y: 2 }, { x: 3, y: 4 }, { x: 5, y: 6 }] }, { command: 'Z', points: [] },
    ]);
    expect(() => parsePath('M 1 2 l 3 4')).toThrow('relative');
  });

  it('stretches letters on a baseline to their box, with the outline inside it', () => {
    const { d, stroke } = text('MTH', { font: sans, stroke: 1.5, spacing: 0.12 }, 88, 144.5, 851, 22);
    expect(stroke).toBe(1.5);
    const edges = findPathEdges(d)!;
    expect(edges.left).toBeCloseTo(88.75, 2);
    expect(edges.right).toBeCloseTo(143.75, 2);
    expect(edges.top).toBeCloseTo(829.75, 2);
    expect(edges.bottom).toBeCloseTo(850.25, 2);
  });

  it('fills a box with letters, also slanted ones', () => {
    for (const slant of [0, 0.22, -0.29]) {
      const box = { x: 301, y: 69.5, width: 79, height: 28 };
      const edges = findPathEdges(textIn('48GX', { font: sans, stroke: 2, slant }, box).d)!;
      expect(edges.left, `${slant}`).toBeCloseTo(302, 2);
      expect(edges.right, `${slant}`).toBeCloseTo(379, 2);
      expect(edges.top, `${slant}`).toBeCloseTo(70.5, 2);
      expect(edges.bottom, `${slant}`).toBeCloseTo(96.5, 2);
    }
  });

  it('draws the 1 without a foot, as the original', () => {
    const one = findPathEdges(textIn('1', { font: sans }, { x: 0, y: 0, width: 24, height: 69 }).d)!;
    expect(one.left).toBeCloseTo(0, 9);
    expect(one.top).toBeCloseTo(0, 9);
    expect(one.right).toBeCloseTo(24, 9);
    expect(one.bottom).toBeCloseTo(69, 9);
    expect(parsePath(text('1', { font: sans }, 0, 24, 69, 69, '1').d).filter(({ command }) => command !== 'Z')).toHaveLength(8);
  });

  it('names a missing letter', () => {
    expect(() => textIn('ä', { font: sans }, { x: 0, y: 0, width: 1, height: 1 })).toThrow('extract-glyphs.py');
  });

  it('centres a line and makes it smaller if it is too wide', () => {
    const wide = findPathEdges(centeredText('ROM FILE MISSING', sans, { x: 319, y: 143.5 }, 48, 578).d)!;
    expect((wide.left + wide.right) / 2).toBeCloseTo(319, 0);
    expect(wide.right - wide.left).toBeLessThanOrEqual(578);
    expect(wide.right - wide.left).toBeGreaterThan(300);

    const narrow = findPathEdges(centeredText('ROM FILE MISSING', sans, { x: 319, y: 143.5 }, 48, 200).d)!;
    expect(narrow.right - narrow.left).toBeLessThanOrEqual(200);
  });

  it('finds each letter of the labels in the fonts', () => {
    expect(serif.glyphs['α']).toBeDefined();
    const parts = [...frontLabels, ...keyPlaces.flatMap(findKeyLabels)].flatMap(({ parts }) => parts);
    expect(parts.length).toBeGreaterThan(150);
    for (const { d } of parts.filter(({ d }) => !d.includes('A'))) { // Arcs are no letters.
      expect(findPathEdges(d)).toBeDefined();
    }
  });
});
