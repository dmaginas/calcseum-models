import { type Box, deflate, ellipse, type Point, polygon, polyline, roundedRect } from './drawing';
import { sourceSans3Bold } from './source-sans-3-bold.glyphs';
import { sourceSans3Light } from './source-sans-3-light.glyphs';
import { sourceSans3Regular } from './source-sans-3-regular.glyphs';
import { sourceSans3Semibold } from './source-sans-3-semibold.glyphs';
import { sourceSerif4SemiboldItalic } from './source-serif-4-semibold-italic.glyphs';

/**
 * A piece of a label (ti30x-look.md, Labels): letters stretched to their measured box, or a drawn sign. All places are
 * those of the drawing, so a line has the same width at any size of the letters.
 */
export interface LabelPart {
  d: string;

  /** The width of the line along the shape; 0 for none. */
  stroke: number;

  /** False if the shape is only a line. */
  isFilled: boolean;
}

/** Parts of the same colour. */
export interface Label {
  color: string;
  parts: readonly LabelPart[];
}

interface Glyph {
  width: number;

  /** The edges of the outline: left, top, right, bottom, with y going down from the baseline. */
  box?: readonly number[];
  path: string;
}

export interface Font {
  unitsPerEm: number;
  glyphs: Partial<Record<string, Glyph>>;
}

export const light: Font = sourceSans3Light;
export const regular: Font = sourceSans3Regular;
export const semibold: Font = sourceSans3Semibold;
export const bold: Font = sourceSans3Bold;
export const italic: Font = sourceSerif4SemiboldItalic;

interface Edges {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The letters side by side on the baseline at y = 0, and the box around their outlines. */
function layOut(text: string, font: Font): { letters: { glyph: Glyph; x: number }[]; edges: Edges } {
  let x = 0;
  let edges: Edges | undefined;
  const letters = Array.from(text, (character) => {
    const glyph = font.glyphs[character];
    if (!glyph) {
      throw new Error(`The letter ${JSON.stringify(character)} is missing. Add it in extract-glyphs.py.`);
    }

    const letter = { glyph, x };
    if (glyph.box) {
      const [left, top, right, bottom] = glyph.box as [number, number, number, number];
      edges = {
        left: Math.min(edges?.left ?? Infinity, x + left),
        top: Math.min(edges?.top ?? Infinity, top),
        right: Math.max(edges?.right ?? -Infinity, x + right),
        bottom: Math.max(edges?.bottom ?? -Infinity, bottom),
      };
    }

    x += glyph.width;
    return letter;
  });
  if (!edges) {
    throw new Error(`The font has no outline for ${JSON.stringify(text)}.`);
  }

  return { letters, edges };
}

/**
 * Letters on a baseline.
 * @param height The height of the letter `reference` above the baseline.
 */
export function text(
  letters: string, font: Font, left: number, right: number, baseline: number, height: number, reference = 'H',
): LabelPart {
  const { edges } = layOut(letters, font);
  const scaleY = height / -layOut(reference, font).edges.top;
  return scale(letters, font, (right - left) / (edges.right - edges.left), scaleY, left, baseline);
}

/** Letters that fill the box. */
export function textIn(letters: string, font: Font, { x, y, width, height }: Box): LabelPart {
  const { edges } = layOut(letters, font);
  const scaleY = height / (edges.bottom - edges.top);
  return scale(letters, font, width / (edges.right - edges.left), scaleY, x, y - edges.top * scaleY);
}

function scale(letters: string, font: Font, scaleX: number, scaleY: number, left: number, baseline: number): LabelPart {
  const { letters: placed, edges } = layOut(letters, font);
  const x = left - edges.left * scaleX;
  const d = placed
    .filter(({ glyph }) => glyph.path !== '')
    .map(({ glyph, x: offset }) => transform(glyph.path, scaleX, x + offset * scaleX, scaleY, baseline))
    .join(' ');
  return { d, stroke: 0, isFilled: true };
}

/** Moves the points of a path with absolute commands, and not the drawing, because that would stretch the line too. */
export function transform(path: string, scaleX: number, moveX: number, scaleY: number, moveY: number): string {
  let command = '';
  let index = 0;
  return (path.match(/[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [])
    .map((token) => {
      if (/[A-Za-z]/.test(token)) {
        if (token !== token.toUpperCase()) {
          throw new Error(`The path has a relative command ${token}.`);
        }

        command = token;
        index = 0;
        return token;
      }

      const isX = command === 'H' || (command !== 'V' && index % 2 === 0);
      index++;
      const value = isX ? moveX + Number(token) * scaleX : moveY + Number(token) * scaleY;
      return String(Math.round(value * 1000) / 1000);
    })
    .join(' ');
}

/** A shape of its own, filled or as a line. */
export const shape = (d: string, stroke = 0, isFilled = true): LabelPart => ({ d, stroke, isFilled });

/** A horizontal bar. */
export const bar = (left: number, right: number, middle: number, thickness: number): LabelPart =>
  shape(roundedRect({ x: left, y: middle - thickness / 2, width: right - left, height: thickness }));

/** A line with the given corners. */
export const line = (thickness: number, ...points: Point[]): LabelPart => shape(polyline(...points), thickness, false);

export const dot = (x: number, y: number, diameter: number): LabelPart => shape(ellipse({ x, y }, diameter / 2, diameter / 2));

/** An arrow from one end to the other, to the left if `tip` is the smaller one. */
export function arrow(end: number, tip: number, middle: number, height: number, shaft: number): LabelPart {
  const direction = Math.sign(tip - end);
  const back = tip - direction * height * 0.95;
  const neck = back + direction * height * 0.12;
  return shape(polygon(
    { x: end, y: middle - shaft / 2 }, { x: neck, y: middle - shaft / 2 }, { x: back, y: middle - height / 2 },
    { x: tip, y: middle }, { x: back, y: middle + height / 2 }, { x: neck, y: middle + shaft / 2 },
    { x: end, y: middle + shaft / 2 },
  ));
}

/** An empty box, which stands for a field of a template. */
export const box = (outer: Box, thickness: number): LabelPart =>
  shape(roundedRect(deflate(outer, thickness / 2)), thickness, false);

/** A triangle that points to the left if `tip` is smaller than `back`. */
export const pointer = (back: number, tip: number, middle: number, height: number): LabelPart =>
  shape(polygon({ x: back, y: middle - height / 2 }, { x: tip, y: middle }, { x: back, y: middle + height / 2 }));
